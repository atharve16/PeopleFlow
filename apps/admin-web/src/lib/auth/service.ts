import { createHash, createHmac, randomInt, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { Db, MongoClient, ObjectId } from "mongodb";

export const COOKIE_NAME = "__Host-hrms_admin";
export const OTP_SECONDS = 300;
export const COOLDOWN_SECONDS = 60;
const SESSION_SECONDS = 30 * 24 * 60 * 60;
const HASH_VERSION = "pf1:";
const REFRESH_REPLAY_GRACE_MS = 30_000;

type UserDocument = { _id: ObjectId | string; email: string; normalizedEmail: string; role: string; status: string; employeeId?: ObjectId | string | null };
type OtpDocument = { _id: ObjectId; normalizedEmail: string; otpHash: string; expiresAt: Date; attempts: number; active: boolean; consumedAt: Date | null; createdAt: Date; resendAllowedAt: Date };
type SessionDocument = { _id: ObjectId; userId: string; tokenHash: string; tokenFamilyId: string; expiresAt: Date; sessionExpiresAt: Date; revokedAt: Date | null; createdAt: Date; replacedByTokenId: string | null };

export type ApplicationType = "admin" | "employee";
export type SafeUser = { id: string; email: string; role: "ADMIN" | "EMPLOYEE"; status: "ACTIVE"; employeeId: string | null; applicationType: ApplicationType };
export type SessionResult = { user: SafeUser; token: string; sessionId: string; expiresInSeconds: number };
export class AuthFailure extends Error { constructor(public status: number, public code: string, message: string) { super(message); } }

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  // Match Java String.strip() (Character.isWhitespace), rather than JS trim()'s broader set.
  const javaWhitespace = "[\\u0009-\\u000D\\u001C-\\u0020\\u1680\\u2000-\\u2006\\u2008-\\u200A\\u2028\\u2029\\u205F\\u3000]";
  const email = value.replace(new RegExp(`^${javaWhitespace}+|${javaWhitespace}+$`, "g"), "").toLowerCase();
  return email.length > 0 && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}
export function isAdminApplication(value: unknown): value is "admin" { return value === "admin"; }
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const safeUser = (user: UserDocument, applicationType: ApplicationType): SafeUser => ({ id: String(user._id), email: user.email, role: applicationType === "admin" ? "ADMIN" : "EMPLOYEE", status: "ACTIVE", employeeId: user.employeeId ? String(user.employeeId) : null, applicationType });

export class AdminAuthService {
  constructor(private db: Db, private client: MongoClient, private secret: string, private sendOtp: (email: string, otp: string) => Promise<void>, private now: () => Date = () => new Date(), private applicationType: ApplicationType = "admin") {
    if (secret.length < 32) throw new Error("OTP_HASH_SECRET must contain at least 32 characters");
  }
  private users() { return this.db.collection<UserDocument>("users"); }
  private otps() { return this.db.collection<OtpDocument>("otp_verifications"); }
  private sessions() { return this.db.collection<SessionDocument>("refresh_tokens"); }
  private tokenPrefix() { return `hrms1.${this.applicationType}.`; }
  private otpHash(id: ObjectId, email: string, otp: string) { return HASH_VERSION + createHmac("sha256", this.secret).update(`pf1:${id.toHexString()}:${email}:${this.applicationType}:${otp}`).digest("hex"); }
  private async isEligible(user: UserDocument | null): Promise<boolean> {
    if (!user || user.role !== (this.applicationType === "admin" ? "ADMIN" : "EMPLOYEE") || user.status !== "ACTIVE") return false;
    if (this.applicationType === "admin") return true;
    if (!user.employeeId) return false;
    const employee = await this.db.collection<{ _id: ObjectId | string; userId: string; email: string; employmentStatus: string }>("employees").findOne({ userId: String(user._id) });
    return Boolean(employee && String(employee._id) === String(user.employeeId) && employee.userId === String(user._id)
      && employee.employmentStatus === "ACTIVE" && normalizeEmail(employee.email) === user.normalizedEmail);
  }
  private async eligibleByEmail(email: string) { const user = await this.users().findOne({ normalizedEmail: email }); return user && await this.isEligible(user) ? user : null; }

  // Fail closed when a deployment lacks the legacy indexes. Never create indexes in application startup.
  async verifyIndexes(): Promise<void> {
    const [userIndexes, otpIndexes, sessionIndexes] = await Promise.all([this.users().listIndexes().toArray(), this.otps().listIndexes().toArray(), this.sessions().listIndexes().toArray()]);
    const hasUnique = (indexes: { key: Record<string, number>; unique?: boolean; partialFilterExpression?: Record<string, unknown> }[], key: string, partial = false) => indexes.some((index) => index.unique && index.key[key] === 1 && (!partial || index.partialFilterExpression?.active === true));
    const hasTtl = (indexes: { key: Record<string, number>; expireAfterSeconds?: number }[]) => indexes.some((index) => index.key.expiresAt === 1 && index.expireAfterSeconds === 0);
    const hasCompound = (indexes: { key: Record<string, number> }[], first: string, second: string, direction: number) => indexes.some((index) => index.key[first] === 1 && index.key[second] === direction);
    if (!hasUnique(userIndexes, "normalizedEmail") || !hasUnique(userIndexes, "email") || !hasUnique(otpIndexes, "normalizedEmail", true) || !hasTtl(otpIndexes) || !hasCompound(otpIndexes, "normalizedEmail", "createdAt", -1) || !hasUnique(sessionIndexes, "tokenHash") || !hasTtl(sessionIndexes) || !hasCompound(sessionIndexes, "tokenFamilyId", "revokedAt", 1)) throw new Error("Required legacy authentication indexes are unavailable");
    if (this.applicationType === "employee") {
      const employeeIndexes = await this.db.collection("employees").listIndexes().toArray();
      if (!hasUnique(employeeIndexes, "userId") || !hasUnique(userIndexes, "employeeId")) throw new Error("Required employee identity indexes are unavailable");
    }
  }

  async requestOtp(email: string): Promise<void> {
    const user = await this.eligibleByEmail(email);
    if (!user) return;
    const now = this.now();
    const active = await this.otps().findOne({ normalizedEmail: email, active: true });
    // A Java challenge is never modified by the new application while Java auth remains active.
    if (active && !active.otpHash.startsWith(HASH_VERSION)) return;
    const recent = await this.otps().find({ normalizedEmail: email, createdAt: { $gt: new Date(now.getTime() - OTP_SECONDS * 1000) } }).sort({ createdAt: -1 }).limit(5).toArray();
    if (recent.some((item) => item.resendAllowedAt > now) || recent.length >= 5) return;
    const { ObjectId } = await import("mongodb");
    const id = new ObjectId();
    const otp = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const challenge: OtpDocument = { _id: id, normalizedEmail: email, otpHash: this.otpHash(id, email, otp), expiresAt: new Date(now.getTime() + OTP_SECONDS * 1000), attempts: 0, active: false, consumedAt: now, createdAt: now, resendAllowedAt: new Date(now.getTime() + COOLDOWN_SECONDS * 1000) };
    await this.otps().insertOne(challenge);
    try { await this.sendOtp(user.email, otp); }
    catch { await this.otps().updateOne({ _id: id }, { $set: { active: false, consumedAt: this.now(), expiresAt: this.now(), resendAllowedAt: this.now() } }); return; }
    // If Java created an active challenge during SMTP delivery, leave this challenge inactive.
    const current = await this.otps().findOne({ normalizedEmail: email, active: true });
    if (current && !current.otpHash.startsWith(HASH_VERSION)) {
      await this.otps().updateOne({ _id: id }, { $set: { expiresAt: this.now(), resendAllowedAt: this.now() } });
      return;
    }
    if (current) await this.otps().updateOne({ _id: current._id, active: true, otpHash: { $regex: "^pf1:" } }, { $set: { active: false, consumedAt: this.now() } });
    try { await this.otps().updateOne({ _id: id, active: false, expiresAt: { $gt: this.now() } }, { $set: { active: true, consumedAt: null } }); }
    catch {
      // The unique active index protects concurrent Java and Next issuance.
      await this.otps().updateOne({ _id: id, active: false }, { $set: { expiresAt: this.now(), resendAllowedAt: this.now() } });
    }
  }

  async verifyOtp(email: string, otp: string): Promise<SessionResult> {
    const now = this.now();
    const user = await this.eligibleByEmail(email);
    if (!user) throw new AuthFailure(401, "INVALID_OTP", "Invalid or expired verification code");
    const challenge = await this.otps().findOne({ normalizedEmail: email, active: true, otpHash: { $regex: "^pf1:" } });
    if (!challenge || challenge.expiresAt <= now) throw new AuthFailure(401, "INVALID_OTP", "Invalid or expired verification code");
    if (challenge.attempts >= 5) throw new AuthFailure(429, "OTP_EXHAUSTED", "Too many verification attempts");
    const expected = Buffer.from(challenge.otpHash);
    const actual = Buffer.from(this.otpHash(challenge._id, email, otp));
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      const updated = await this.otps().findOneAndUpdate({ _id: challenge._id, active: true, expiresAt: { $gt: now }, attempts: { $lt: 5 }, otpHash: challenge.otpHash }, { $inc: { attempts: 1 } }, { returnDocument: "after" });
      if (updated && updated.attempts >= 5) await this.otps().updateOne({ _id: challenge._id, attempts: { $gte: 5 } }, { $set: { active: false, consumedAt: now } });
      throw new AuthFailure(updated && updated.attempts >= 5 ? 429 : 401, updated && updated.attempts >= 5 ? "OTP_EXHAUSTED" : "INVALID_OTP", "Invalid or expired verification code");
    }
    const consumed = await this.otps().updateOne({ _id: challenge._id, active: true, attempts: { $lt: 5 }, expiresAt: { $gt: now }, otpHash: challenge.otpHash }, { $set: { active: false, consumedAt: now } });
    if (!consumed.modifiedCount) throw new AuthFailure(401, "INVALID_OTP", "Invalid or expired verification code");
    const token = this.tokenPrefix() + randomBytes(32).toString("base64url");
    const expiresAt = new Date(now.getTime() + SESSION_SECONDS * 1000);
    const { ObjectId } = await import("mongodb");
    const sessionId = new ObjectId();
    await this.sessions().insertOne({ _id: sessionId, userId: String(user._id), tokenHash: sha256(token), tokenFamilyId: randomUUID(), expiresAt, sessionExpiresAt: expiresAt, revokedAt: null, createdAt: now, replacedByTokenId: null });
    await this.users().updateOne({ _id: user._id }, { $set: { lastLoginAt: now } });
    return { user: safeUser(user, this.applicationType), token, sessionId: String(sessionId), expiresInSeconds: SESSION_SECONDS };
  }

  async validate(token: string | undefined): Promise<{ user: SafeUser; session: SessionDocument } | null> {
    if (!token?.startsWith(this.tokenPrefix()) || token.length > 200) return null;
    const now = this.now();
    const session = await this.sessions().findOne({ tokenHash: sha256(token), revokedAt: null, replacedByTokenId: null, expiresAt: { $gt: now }, sessionExpiresAt: { $gt: now } });
    if (!session) return null;
    const { ObjectId } = await import("mongodb");
    const ids = ObjectId.isValid(session.userId) ? [new ObjectId(session.userId), session.userId] : [session.userId];
    const user = await this.users().findOne({ _id: { $in: ids } });
    return user && await this.isEligible(user) ? { user: safeUser(user, this.applicationType), session } : null;
  }

  async validateSessionId(sessionId: string): Promise<{ user: SafeUser; session: SessionDocument } | null> {
    if (this.applicationType !== "employee") return null;
    const { ObjectId } = await import("mongodb");
    if (!/^[a-f0-9]{24}$/.test(sessionId)) return null;
    const now = this.now();
    const session = await this.sessions().findOne({ _id: new ObjectId(sessionId), revokedAt: null, replacedByTokenId: null, expiresAt: { $gt: now }, sessionExpiresAt: { $gt: now } });
    if (!session) return null;
    const ids = ObjectId.isValid(session.userId) ? [new ObjectId(session.userId), session.userId] : [session.userId];
    const user = await this.users().findOne({ _id: { $in: ids } });
    return user && await this.isEligible(user) ? { user: safeUser(user, "employee"), session } : null;
  }

  async refresh(token: string | undefined): Promise<SessionResult> {
    const current = await this.validate(token);
    if (!current) {
      if (token?.startsWith(this.tokenPrefix()) && token.length <= 200) {
        const old = await this.sessions().findOne({ tokenHash: sha256(token), replacedByTokenId: { $ne: null } });
        // A second browser tab can submit a stale token just after rotation.
        // Reject it, but revoke the family only for reuse beyond Java's 30s grace.
        if (old?.revokedAt && this.now().getTime() - old.revokedAt.getTime() > REFRESH_REPLAY_GRACE_MS) await this.sessions().updateMany({ tokenFamilyId: old.tokenFamilyId, userId: old.userId, revokedAt: null }, { $set: { revokedAt: this.now() } });
      }
      throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
    }
    const now = this.now();
    const replacement = this.tokenPrefix() + randomBytes(32).toString("base64url");
    const { ObjectId } = await import("mongodb");
    const replacementId = new ObjectId();
    const remaining = Math.floor((current.session.sessionExpiresAt.getTime() - now.getTime()) / 1000);
    if (remaining <= 0) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
    const transaction = this.client.startSession();
    try {
      await transaction.withTransaction(async () => {
        const result = await this.sessions().updateOne({ _id: current.session._id, revokedAt: null, replacedByTokenId: null, expiresAt: { $gt: now } }, { $set: { revokedAt: now, replacedByTokenId: String(replacementId) } }, { session: transaction });
        if (!result.modifiedCount) throw new AuthFailure(401, "UNAUTHORIZED", "Authentication required");
        await this.sessions().insertOne({ _id: replacementId, userId: current.session.userId, tokenHash: sha256(replacement), tokenFamilyId: current.session.tokenFamilyId, expiresAt: current.session.sessionExpiresAt, sessionExpiresAt: current.session.sessionExpiresAt, revokedAt: null, createdAt: now, replacedByTokenId: null }, { session: transaction });
      });
    } finally { await transaction.endSession(); }
    return { user: current.user, token: replacement, sessionId: String(replacementId), expiresInSeconds: remaining };
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token?.startsWith(this.tokenPrefix()) || token.length > 200) return;
    const session = await this.sessions().findOne({ tokenHash: sha256(token) });
    if (session) await this.sessions().updateMany({ tokenFamilyId: session.tokenFamilyId, userId: session.userId, revokedAt: null }, { $set: { revokedAt: this.now() } });
  }
}
