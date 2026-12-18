import { MongoClient } from "mongodb";
import nodemailer from "nodemailer";
import { AdminAuthService } from "./service";

let client: MongoClient | undefined;
let connection: Promise<MongoClient> | undefined;
let checked: Promise<void> | undefined;
let checkedEmployee: Promise<void> | undefined;

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

async function connectedClient(): Promise<MongoClient> {
  if (!connection) {
    const uri = required("MONGODB_URI");
    client = new MongoClient(uri, {
      minPoolSize: Number(process.env.MONGODB_MIN_POOL_SIZE ?? 0),
      maxPoolSize: Number(process.env.MONGODB_MAX_POOL_SIZE ?? 20),
      waitQueueTimeoutMS: Number(process.env.MONGODB_MAX_WAIT_MS ?? 5000),
      serverSelectionTimeoutMS: Number(process.env.MONGODB_SERVER_SELECTION_TIMEOUT_MS ?? 5000),
      socketTimeoutMS: Number(process.env.MONGODB_SOCKET_TIMEOUT_MS ?? 20000),
    });
    connection = client.connect().catch((error) => {
      connection = undefined;
      client = undefined;
      throw error;
    });
  }
  return connection;
}

export async function authService(): Promise<AdminAuthService> {
  const database = required("MONGODB_DATABASE");
  const secret = required("OTP_HASH_SECRET");
  const client = await connectedClient();
  const service = new AdminAuthService(client.db(database), client, secret, async (email, otp) => {
    const port = Number(required("SMTP_PORT"));
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid SMTP_PORT");
    const secure = required("SMTP_SECURE");
    if (secure !== "true" && secure !== "false") throw new Error("Invalid SMTP_SECURE");
    const transport = nodemailer.createTransport({ host: required("SMTP_HOST"), port, secure: secure === "true", auth: { user: required("SMTP_USER"), pass: required("SMTP_PASSWORD") }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 10_000 });
    try { await transport.sendMail({ from: required("SMTP_FROM"), to: email, subject: "PeopleFlow admin verification code", text: `Your PeopleFlow admin verification code is ${otp}. It expires in 5 minutes.`, html: `<p>Your PeopleFlow admin verification code is <strong>${otp}</strong>.</p><p>It expires in 5 minutes.</p>` }); }
    finally { transport.close(); }
  });
  checked ??= service.verifyIndexes().catch((error) => { checked = undefined; throw error; });
  await checked;
  return service;
}

export async function employeeAuthService(): Promise<AdminAuthService> {
  const database = required("MONGODB_DATABASE");
  const secret = required("OTP_HASH_SECRET");
  const client = await connectedClient();
  const service = new AdminAuthService(client.db(database), client, secret, async (email, otp) => {
    const port = Number(required("SMTP_PORT"));
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid SMTP_PORT");
    const secure = required("SMTP_SECURE");
    if (secure !== "true" && secure !== "false") throw new Error("Invalid SMTP_SECURE");
    const transport = nodemailer.createTransport({ host: required("SMTP_HOST"), port, secure: secure === "true", auth: { user: required("SMTP_USER"), pass: required("SMTP_PASSWORD") }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 10_000 });
    try { await transport.sendMail({ from: required("SMTP_FROM"), to: email, subject: "PeopleFlow employee verification code", text: `Your PeopleFlow employee verification code is ${otp}. It expires in 5 minutes.`, html: `<p>Your PeopleFlow employee verification code is <strong>${otp}</strong>.</p><p>It expires in 5 minutes.</p>` }); }
    finally { transport.close(); }
  }, undefined, "employee");
  checkedEmployee ??= service.verifyIndexes().catch((error) => { checkedEmployee = undefined; throw error; });
  await checkedEmployee;
  return service;
}
