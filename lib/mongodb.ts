import { MongoClient, type Db } from "mongodb";

// Vercel's MongoDB Atlas integration exposes the connection string under
// MONGODB_URI_MONGODB_URI. Keep MONGODB_URI as a fallback for local/manual setups.
const uri =
  process.env.MONGODB_URI_MONGODB_URI ||
  process.env.MONGODB_URI;
const databaseName = process.env.MONGODB_DB || "omni_ai";

declare global {
  // eslint-disable-next-line no-var
  var omniMongoClientPromise: Promise<MongoClient> | undefined;
}

let indexPromise: Promise<void> | undefined;

export async function getMongoDb(): Promise<Db> {
  if (!uri) {
    throw new Error(
      "MongoDB is not configured. Connect the Vercel MongoDB integration or add MONGODB_URI."
    );
  }
  let clientPromise = global.omniMongoClientPromise;
  if (!clientPromise) {
    clientPromise = new MongoClient(uri, {
      // Atlas can publish both IPv4 and IPv6 addresses. Vercel serverless
      // functions use IPv4 here to avoid an address-family TLS connection failure.
      family: 4,
      maxPoolSize: 10,
      minPoolSize: 0,
      serverSelectionTimeoutMS: 15000
    }).connect();
    global.omniMongoClientPromise = clientPromise;
    clientPromise.catch(() => {
      if (global.omniMongoClientPromise === clientPromise) global.omniMongoClientPromise = undefined;
    });
  }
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
    ]).then(() => undefined).catch((error) => {
      indexPromise = undefined;
      throw error;
    });
  }
  await indexPromise;
  return db;
}
