import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { AdminAuthService, AuthFailure, normalizeEmail } from "./service";

let repl: MongoMemoryReplSet;
let client: MongoClient;
let db: Db;
let service: AdminAuthService;
let now: Date;
let sent: { email: string; otp: string }[];
const adminId = new ObjectId();
const email = "admin@example.com";
const secret = "a-long-test-only-secret-with-32-characters";

beforeAll(async () => {
  repl = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  client = new MongoClient(repl.getUri());
  await client.connect();
  db = client.db("admin_auth_test");
  await db.collection("users").createIndex({ normalizedEmail: 1 }, { unique: true });
  await db.collection("otp_verifications").createIndex({ normalizedEmail: 1 }, { unique: true, partialFilterExpression: { active: true } });
  await db.collection("refresh_tokens").createIndex({ tokenHash: 1 }, { unique: true });
});
afterAll(async () => { await client?.close(); await repl?.stop(); });
beforeEach(async () => {
  await Promise.all([db.collection("users").deleteMany({}), db.collection("otp_verifications").deleteMany({}), db.collection("refresh_tokens").deleteMany({})]);
  now = new Date("2026-01-01T00:00:00.000Z"); sent = [];
  service = new AdminAuthService(db, client, secret, async (recipient, otp) => { sent.push({ email: recipient, otp }); }, () => now);
});
async function user(role = "ADMIN", status = "ACTIVE") { await db.collection("users").insertOne({ _id: adminId, email, normalizedEmail: email, role, status }); }
async function login() { await user(); await service.requestOtp(email); return service.verifyOtp(email, sent[0].otp); }

describe("admin OTP", () => {
  it("validates the legacy indexes and creates a hashed six-digit challenge", async () => {
    await service.verifyIndexes(); await user(); await service.requestOtp(email);
    expect(sent[0]).toEqual({ email, otp: expect.stringMatching(/^\d{6}$/) });
    const challenge = await db.collection("otp_verifications").findOne({ normalizedEmail: email });
    expect(challenge?.otpHash).toMatch(/^pf1:[a-f0-9]{64}$/);
    expect(JSON.stringify(challenge)).not.toContain(sent[0].otp);
    expect(challenge?.expiresAt).toEqual(new Date(now.getTime() + 300_000));
  });
  it("returns the same no-delivery result for unknown, employee, and inactive accounts", async () => {
    await service.requestOtp(email); expect(sent).toHaveLength(0);
    await user("EMPLOYEE"); await service.requestOtp(email); expect(sent).toHaveLength(0);
    await db.collection("users").updateOne({ _id: adminId }, { $set: { role: "ADMIN", status: "INACTIVE" } });
    await service.requestOtp(email); expect(sent).toHaveLength(0);
  });
  it("validates normalized email and length", () => {
    expect(normalizeEmail("  ADMIN@EXAMPLE.COM  ")).toBe(email);
    expect(normalizeEmail("bad-email")).toBeNull();
    expect(normalizeEmail("a".repeat(250) + "@x.com")).toBeNull();
  });
  it("enforces resend cooldown and a durable five-minute request cap", async () => {
    await user(); await service.requestOtp(email); await service.requestOtp(email); expect(sent).toHaveLength(1);
    now = new Date(now.getTime() + 61_000); await service.requestOtp(email); expect(sent).toHaveLength(2);
    await db.collection("otp_verifications").insertMany([1, 2, 3].map((n) => ({ normalizedEmail: email, otpHash: `history-${n}`, active: false, expiresAt: now, attempts: 0, createdAt: new Date(now.getTime() - n * 1000), resendAllowedAt: now })));
    now = new Date(now.getTime() + 61_000); await service.requestOtp(email); expect(sent).toHaveLength(2);
  });
  it("does not disturb an active Java OTP", async () => {
    await user(); await db.collection("otp_verifications").insertOne({ normalizedEmail: email, otpHash: "legacy-java-hash", active: true, expiresAt: new Date(now.getTime() + 300_000), attempts: 0, createdAt: now, resendAllowedAt: now });
    await service.requestOtp(email); expect(sent).toHaveLength(0);
    expect((await db.collection("otp_verifications").findOne({ active: true }))?.otpHash).toBe("legacy-java-hash");
  });
  it("invalidates a challenge after SMTP fails", async () => {
    await user(); service = new AdminAuthService(db, client, secret, async () => { throw new Error("SMTP down"); }, () => now);
    await service.requestOtp(email);
    expect(await db.collection("otp_verifications").countDocuments({ active: true })).toBe(0);
  });
  it("rejects bad codes, expires challenges, and exhausts five attempts", async () => {
    await user(); await service.requestOtp(email);
    for (let i = 0; i < 4; i++) await expect(service.verifyOtp(email, "999999")).rejects.toMatchObject({ status: 401 });
    await expect(service.verifyOtp(email, "999999")).rejects.toMatchObject({ status: 429 });
    await expect(service.verifyOtp(email, sent[0].otp)).rejects.toBeInstanceOf(AuthFailure);
    now = new Date(now.getTime() + 301_000); await service.requestOtp(email);
    expect(sent).toHaveLength(2);
    now = new Date(now.getTime() + 301_000); await expect(service.verifyOtp(email, sent.at(-1)!.otp)).rejects.toMatchObject({ status: 401 });
  });
  it("allows only one concurrent successful verification", async () => {
    await user(); await service.requestOtp(email);
    const outcomes = await Promise.allSettled([service.verifyOtp(email, sent[0].otp), service.verifyOtp(email, sent[0].otp)]);
    expect(outcomes.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await db.collection("refresh_tokens").countDocuments()).toBe(1);
  });
});

describe("admin sessions", () => {
  it("creates a hashed opaque session, validates eligibility, and never exposes hashes as user data", async () => {
    const loggedIn = await login();
    expect(loggedIn.token).toMatch(/^hrms1\.admin\./);
    expect(JSON.stringify(loggedIn.user)).not.toContain(loggedIn.token);
    expect(JSON.stringify(await db.collection("refresh_tokens").findOne({}))).not.toContain(loggedIn.token);
    expect((await service.validate(loggedIn.token))?.user.role).toBe("ADMIN");
    await db.collection("users").updateOne({ _id: adminId }, { $set: { status: "INACTIVE" } });
    expect(await service.validate(loggedIn.token)).toBeNull();
  });
  it("rejects invalid, old Java, and expired sessions", async () => {
    expect(await service.validate("invalid")).toBeNull();
    expect(await service.validate("java-refresh-token")).toBeNull();
    const loggedIn = await login(); now = new Date(now.getTime() + 31 * 24 * 60 * 60_000);
    expect(await service.validate(loggedIn.token)).toBeNull();
  });
  it("rotates sessions and rejects reuse of the old token", async () => {
    const loggedIn = await login(); const renewed = await service.refresh(loggedIn.token);
    expect(renewed.token).not.toBe(loggedIn.token);
    expect(await service.validate(loggedIn.token)).toBeNull();
    expect(await service.validate(renewed.token)).not.toBeNull();
    await expect(service.refresh(loggedIn.token)).rejects.toMatchObject({ status: 401 });
    expect(await service.validate(renewed.token)).toBeNull();
  });
  it("revokes the session family on logout", async () => {
    const loggedIn = await login(); const renewed = await service.refresh(loggedIn.token);
    await service.logout(renewed.token);
    expect(await service.validate(renewed.token)).toBeNull();
  });
  it("allows only one concurrent refresh", async () => {
    const loggedIn = await login();
    const outcomes = await Promise.allSettled([service.refresh(loggedIn.token), service.refresh(loggedIn.token)]);
    expect(outcomes.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  });
});
