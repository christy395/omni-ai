import { MongoClient, type Db } from "mongodb";

const uri = process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || "omni_ai";

declare global {
  // eslint-disable-next-line no-var
  var omniMongoClientPromise: Promise<MongoClient> | undefined;
}

let indexPromise: Promise<void> | undefined;

export async function getMongoDb(): Promise<Db> {
  if (!uri) throw new Error("MongoDB is not configured. Add MONGODB_URI in Vercel.");
  const clientPromise = global.omniMongoClientPromise ?? new MongoClient(uri, {
    maxPoolSize: 10,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 10000
  }).connect();
  global.omniMongoClientPromise = clientPromise;
  const client = await clientPromise;
  const db = client.db(databaseName);

  if (!indexPromise) {
    indexPromise = Promise.all([
      db.collection("users").createIndex({ email: 1 }, { unique: true }),
      db.collection("sessions").createIndex({ tokenHash: 1 }, { unique: true }),
      db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.collection("conversations").createIndex({ userId: 1, id: 1 }, { unique: true }),
      db.collection("conversations").createIndex({ userId: 1, updatedAt: -1 }),
      db.collection("provider_credentials").createIndex({ userId: 1, provider: 1 }, { unique: true })
    ]).then(() => undefined);
  }
  await indexPromise;
  return db;
}
