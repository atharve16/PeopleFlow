import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { MongoClient, ObjectId, type Db } from "mongodb";
import { randomUUID } from "node:crypto";
import { AdminAuthService, AuthFailure, normalizeEmail } from "./service";
import { employeeSessionIdFromAccessToken, issueEmployeeAccessToken } from "./employee-token";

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
  const localUri = process.env.PEOPLEFLOW_TEST_MONGO_URI;
  if (localUri) {
    const url = new URL(localUri);
    if (url.protocol !== "mongodb:" || url.hostname !== "127.0.0.1" || url.port !== "27119" || url.username || url.password) throw new Error("PEOPLEFLOW_TEST_MONGO_URI must point to the dedicated loopback test server on port 27119");
    client = new MongoClient(localUri);
  } else {
    if (!process.env.MONGOMS_SYSTEM_BINARY) throw new Error("Set PEOPLEFLOW_TEST_MONGO_URI to a dedicated loopback replica set on port 27119, or set MONGOMS_SYSTEM_BINARY to an installed local mongod; automatic binary downloads are disabled");
    repl = await MongoMemoryReplSet.create({ binary: { systemBinary: process.env.MONGOMS_SYSTEM_BINARY }, replSet: { count: 1, storageEngine: "wiredTiger" } });
    client = new MongoClient(repl.getUri());
  }
  await client.connect();
  if (localUri) {
    const admin = client.db("admin");
    const hello = await admin.command({ hello: 1 });
    if (!hello.setName) await admin.command({ replSetInitiate: { _id: "peopleflow-test", members: [{ _id: 0, host: "127.0.0.1:27119" }] } });
    for (let attempt = 0; attempt < 30; attempt++) {
      if ((await admin.command({ hello: 1 })).isWritablePrimary) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    if (!(await admin.command({ hello: 1 })).isWritablePrimary) throw new Error("Local MongoDB test replica set did not elect a primary");
  }
  db = client.db(`peopleflow_auth_test_${randomUUID().replaceAll("-", "")}`);
  await db.collection("users").createIndex({ email: 1 }, { unique: true });
  await db.collection("users").createIndex({ normalizedEmail: 1 }, { unique: true });
  await db.collection("users").createIndex({ employeeId: 1 }, { unique: true, sparse: true });
  await db.collection("employees").createIndex({ userId: 1 }, { unique: true });
  await db.collection("otp_verifications").createIndex({ normalizedEmail: 1, createdAt: -1 });
  await db.collection("otp_verifications").createIndex({ normalizedEmail: 1 }, { unique: true, partialFilterExpression: { active: true } });
  await db.collection("otp_verifications").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection("refresh_tokens").createIndex({ tokenHash: 1 }, { unique: true });
  await db.collection("refresh_tokens").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection("refresh_tokens").createIndex({ tokenFamilyId: 1, revokedAt: 1 });
});
afterAll(async () => { await client?.close(); await repl?.stop(); });
beforeEach(async () => {
  await Promise.all([db.collection("users").deleteMany({}), db.collection("employees").deleteMany({}), db.collection("otp_verifications").deleteMany({}), db.collection("refresh_tokens").deleteMany({})]);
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
    expect((await db.collection("otp_verifications").findOne({ normalizedEmail: email }))?.resendAllowedAt).toEqual(now);
  });
  it("rejects bad codes, expires challenges, and exhausts five attempts", async () => {
    await user(); await service.requestOtp(email);
    const wrong = sent[0].otp === "999999" ? "888888" : "999999";
    for (let i = 0; i < 4; i++) await expect(service.verifyOtp(email, wrong)).rejects.toMatchObject({ status: 401 });
    await expect(service.verifyOtp(email, wrong)).rejects.toMatchObject({ status: 429 });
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
  it("rejects an admin session after a role change", async () => {
    const loggedIn = await login();
    await db.collection("users").updateOne({ _id: adminId }, { $set: { role: "EMPLOYEE" } });
    expect(await service.validate(loggedIn.token)).toBeNull();
    await expect(service.refresh(loggedIn.token)).rejects.toMatchObject({ status: 401 });
  });
  it("rejects invalid, old Java, and expired sessions", async () => {
    expect(await service.validate("invalid")).toBeNull();
    expect(await service.validate("java-refresh-token")).toBeNull();
    const loggedIn = await login(); now = new Date(now.getTime() + 31 * 24 * 60 * 60_000);
    expect(await service.validate(loggedIn.token)).toBeNull();
  });
  it("rotates sessions, rejects a stale token, and revokes on later reuse", async () => {
    const loggedIn = await login(); const renewed = await service.refresh(loggedIn.token);
    expect(renewed.token).not.toBe(loggedIn.token);
    expect(await service.validate(loggedIn.token)).toBeNull();
    expect(await service.validate(renewed.token)).not.toBeNull();
    await expect(service.refresh(loggedIn.token)).rejects.toMatchObject({ status: 401 });
    expect(await service.validate(renewed.token)).not.toBeNull();
    now = new Date(now.getTime() + 31_000);
    await expect(service.refresh(loggedIn.token)).rejects.toMatchObject({ status: 401 });
    expect(await service.validate(renewed.token)).toBeNull();
  });
  it("revokes the session family on logout", async () => {
    const loggedIn = await login(); const renewed = await service.refresh(loggedIn.token);
    await service.logout(renewed.token);
    expect(await service.validate(renewed.token)).toBeNull();
  });
  it("does not leave an active session after concurrent logout and refresh", async () => {
    const loggedIn = await login();
    const [renewed] = await Promise.allSettled([service.refresh(loggedIn.token), service.logout(loggedIn.token)]);
    expect(await service.validate(loggedIn.token)).toBeNull();
    if (renewed.status === "fulfilled") expect(await service.validate(renewed.value.token)).toBeNull();
  });
  it("allows only one concurrent refresh", async () => {
    const loggedIn = await login();
    const outcomes = await Promise.allSettled([service.refresh(loggedIn.token), service.refresh(loggedIn.token)]);
    expect(outcomes.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const winner = outcomes.find((result) => result.status === "fulfilled");
    if (winner?.status === "fulfilled") expect(await service.validate(winner.value.token)).not.toBeNull();
  });
});

describe("employee sessions", () => {
  it("requires reciprocal active employee identity and scopes access tokens", async () => {
    const employeeId = new ObjectId();
    const employeeService = new AdminAuthService(db, client, secret, async (recipient, otp) => { sent.push({ email: recipient, otp }); }, () => now, "employee");
    await employeeService.verifyIndexes();
    await db.collection("users").insertOne({ _id: adminId, email, normalizedEmail: email, role: "EMPLOYEE", status: "ACTIVE", employeeId });
    await db.collection("employees").insertOne({ _id: employeeId, userId: String(adminId), email, employmentStatus: "ACTIVE" });
    await service.requestOtp(email);
    expect(sent).toHaveLength(0);
    await employeeService.requestOtp(email);
    const issued = await employeeService.verifyOtp(email, sent[0].otp);
    expect(issued.user).toMatchObject({ role: "EMPLOYEE", applicationType: "employee", employeeId: String(employeeId) });
    expect(issued.token).toMatch(/^hrms1\.employee\./);
    expect(await service.validate(issued.token)).toBeNull();
    process.env.EXPO_ACCESS_TOKEN_SECRET = "employee-test-secret-at-least-32-characters";
    const access = issueEmployeeAccessToken(issued.sessionId);
    expect(employeeSessionIdFromAccessToken(access.accessToken)).toBe(issued.sessionId);
    expect(await employeeService.validateSessionId(issued.sessionId)).not.toBeNull();
    await db.collection("employees").updateOne({ _id: employeeId }, { $set: { employmentStatus: "INACTIVE" } });
    expect(await employeeService.validateSessionId(issued.sessionId)).toBeNull();
    delete process.env.EXPO_ACCESS_TOKEN_SECRET;
  });
});
