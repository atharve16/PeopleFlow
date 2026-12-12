// Run with: mongosh --nodb --quiet apps/admin-web/scripts/diagnose-auth-mongo.js
// Set MONGODB_URI and MONGODB_DATABASE in the environment. No URI appears in command arguments.
const uri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DATABASE;
if (!uri || !databaseName) throw new Error("Set MONGODB_URI and MONGODB_DATABASE before running this script");

let connection;
try { connection = connect(uri); }
catch (error) {
  print(JSON.stringify({ operation: "connect", ok: false, error: { code: error.code ?? null, codeName: error.codeName ?? null, name: error.name ?? null } }));
  quit(1);
}
const target = connection.getSiblingDB(databaseName);
const safeError = (error) => ({ code: error.code ?? null, codeName: error.codeName ?? null, name: error.name ?? null });
const show = (value) => print(JSON.stringify(value));

try {
  target.runCommand({ ping: 1 });
  show({ operation: "ping", database: databaseName, ok: true });
} catch (error) {
  show({ operation: "ping", database: databaseName, ok: false, error: safeError(error) });
  quit(1);
}

const expected = {
  users: [
    { key: { email: 1 }, unique: true },
    { key: { normalizedEmail: 1 }, unique: true },
    { key: { employeeId: 1 }, unique: true, sparse: true },
  ],
  otp_verifications: [
    { key: { normalizedEmail: 1 }, unique: true, partialFilterExpression: { active: true } },
    { key: { normalizedEmail: 1, createdAt: -1 } },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ],
  refresh_tokens: [
    { key: { tokenHash: 1 }, unique: true },
    { key: { tokenFamilyId: 1, revokedAt: 1 } },
    { key: { expiresAt: 1 }, expireAfterSeconds: 0 },
  ],
  employees: [{ key: { userId: 1 }, unique: true }],
};

for (const collection of ["users", "otp_verifications", "refresh_tokens", "employees"]) {
  try {
    const indexes = target.getCollection(collection).getIndexes();
    show({ operation: "listIndexes", collection, ok: true,
      actual: indexes.map((index) => ({ name: index.name, key: index.key, unique: index.unique ?? false,
        sparse: index.sparse ?? false, partialFilterExpression: index.partialFilterExpression ?? null,
        expireAfterSeconds: index.expireAfterSeconds ?? null })), expected: expected[collection] });
  } catch (error) {
    show({ operation: "listIndexes", collection, ok: false, error: safeError(error), expected: expected[collection] });
  }
}
