// Read-only staging audit. Never create collections or indexes here.
import { readFileSync } from "node:fs";
import { MongoClient } from "mongodb";

const env = Object.fromEntries(readFileSync(new URL("../.env", import.meta.url), "utf8")
  .split(/\r?\n/).filter((line) => /^[A-Za-z_][A-Za-z0-9_]*=/.test(line))
  .map((line) => { const index = line.indexOf("="); return [line.slice(0, index), line.slice(index + 1).replace(/^['"]|['"]$/g, "")]; }));
if (env.MONGODB_DATABASE !== "stage") throw new Error("Read-only audit requires MONGODB_DATABASE=stage");
if (!env.MONGODB_URI) throw new Error("MONGODB_URI is required");

const client = new MongoClient(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
try {
  await client.connect();
  const db = client.db("stage");
  const collections = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((item) => item.name));
  const names = ["users", "employees", "otp_verifications", "refresh_tokens", "notifications"];
  for (const name of names) {
    if (!collections.has(name)) { process.stdout.write(`${name}: missing\n`); continue; }
    const indexes = await db.collection(name).listIndexes().toArray();
    process.stdout.write(`${name}: ${indexes.map((index) => index.name).join(", ")}\n`);
  }
} catch (error) {
  process.stderr.write(`Staging index audit failed: ${error instanceof Error ? error.name : "unknown error"}\n`);
  process.exitCode = 1;
} finally {
  await client.close();
}
