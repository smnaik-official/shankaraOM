import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { MongoClient } from 'mongodb';
import { initialSeedData } from './seedData.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const PORT = process.env.PORT || 5000;
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || 'shankara_admin_db';

// Middleware
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

let dbClient = null;
let db = null;
let connectPromise = null;
let hasSeeded = false;

const clusterHost =
  MONGODB_URI && MONGODB_URI.includes('@')
    ? MONGODB_URI.split('@')[1].split('/')[0]
    : 'not-configured';

let connectionStatus = {
  connected: false,
  cluster: clusterHost,
  database: DB_NAME,
  connectedAt: null,
  error: null,
};

// Seed only essential configuration (billing_profiles) if missing; never re-seed dummy business data
async function seedCollections(database) {
  try {
    const profileCol = database.collection('billing_profiles');
    const profileCount = await profileCol.countDocuments();
    if (profileCount === 0 && initialSeedData.billing_profiles) {
      await profileCol.insertOne(initialSeedData.billing_profiles);
      console.log(`[Seed] Seeded initial config into 'billing_profiles'`);
    }
    hasSeeded = true;
  } catch (seedErr) {
    console.error('[Seed Error] Failed to seed initial config:', seedErr.message);
  }
}

// Connect to MongoDB Atlas
async function initMongo() {
  if (!MONGODB_URI) {
    connectionStatus.connected = false;
    connectionStatus.error = 'MONGODB_URI environment variable is not configured';
    console.error('[MongoDB] Missing required MONGODB_URI environment variable.');
    return;
  }

  let client = null;
  try {
    console.log(`[MongoDB] Connecting to Atlas (${clusterHost})...`);
    client = new MongoClient(MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
    });
    await client.connect();

    client.on('close', () => {
      dbClient = null;
      db = null;
      connectionStatus.connected = false;
    });

    dbClient = client;
    db = dbClient.db(DB_NAME);

    connectionStatus.connected = true;
    connectionStatus.connectedAt = new Date().toISOString();
    connectionStatus.error = null;
    console.log(`[MongoDB] Successfully connected to database: ${DB_NAME}`);

    if (!hasSeeded) {
      await seedCollections(db);
    }
  } catch (err) {
    if (client) {
      await client.close().catch(() => {});
    }
    dbClient = null;
    db = null;
    connectionStatus.connected = false;
    connectionStatus.error = err.message;
    console.error('[MongoDB] Connection error:', err.message);
  }
}

// Lazily establish and reuse a single MongoDB connection across requests (serverless-safe)
async function ensureMongoConnected() {
  if (db && connectionStatus.connected) {
    return;
  }
  if (!connectPromise) {
    connectPromise = initMongo().finally(() => {
      connectPromise = null;
    });
  }
  await connectPromise;
}

// Ensure API requests wait for initial MongoDB connection attempt (crucial on Vercel serverless)
app.use('/api', async (req, res, next) => {
  await ensureMongoConnected();
  next();
});

// Ensure database connection middleware
const requireDb = (req, res, next) => {
  if (!db || !connectionStatus.connected) {
    return res.status(503).json({
      error: 'MongoDB Atlas is currently unavailable',
      details: connectionStatus.error,
    });
  }
  next();
};

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: connectionStatus.connected ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    database: connectionStatus,
  });
});

// Database Status & Diagnostics
app.get('/api/status', requireDb, async (req, res) => {
  try {
    const collections = await db.listCollections().toArray();
    const stats = {};
    for (const col of collections) {
      stats[col.name] = await db.collection(col.name).countDocuments();
    }

    res.json({
      connected: true,
      cluster: connectionStatus.cluster,
      database: DB_NAME,
      collections: stats,
      connectedAt: connectionStatus.connectedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Unified Sync: Get all collections
app.get('/api/sync/all', requireDb, async (req, res) => {
  try {
    const result = {};
    const collectionNames = [
      'invoices',
      'recurring_templates',
      'credit_notes',
      'misc_income',
      'misc_income_categories',
      'clients',
      'expenses',
      'recurring_expense_templates',
      'expense_categories',
      'subscriptions',
      'subscription_categories',
      'compliances',
      'billing_profiles',
      'employees',
      'ad_ledger',
      'proposals',
      'quotations',
    ];

    for (const name of collectionNames) {
      const docs = await db.collection(name).find({}).toArray();
      // Remove Mongo _id or map cleanly
      result[name] = docs.map(({ _id, ...rest }) => rest);
    }

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generic Collection: GET all records
app.get('/api/:collection', requireDb, async (req, res) => {
  try {
    const { collection } = req.params;
    const items = await db.collection(collection).find({}).toArray();
    const cleanItems = items.map(({ _id, ...rest }) => rest);

    // If billing_profiles, return single config object
    if (collection === 'billing_profiles' && cleanItems.length > 0) {
      return res.json(cleanItems[0]);
    }

    res.json(cleanItems);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generic Collection: GET single item by id
app.get('/api/:collection/:id', requireDb, async (req, res) => {
  try {
    const { collection, id } = req.params;
    const item = await db.collection(collection).findOne({ id });
    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }
    const { _id, ...clean } = item;
    res.json(clean);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generic Collection: POST create or upsert single record
app.post('/api/:collection', requireDb, async (req, res) => {
  try {
    const { collection } = req.params;
    const payload = req.body;

    if (!payload) {
      return res.status(400).json({ error: 'Empty payload' });
    }

    const filter = payload.id ? { id: payload.id } : { _id: payload._id };
    await db.collection(collection).updateOne(
      filter,
      { $set: payload },
      { upsert: true }
    );

    res.status(201).json({ success: true, item: payload });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generic Collection: PUT update record by id
app.put('/api/:collection/:id', requireDb, async (req, res) => {
  try {
    const { collection, id } = req.params;
    const payload = req.body;

    await db.collection(collection).updateOne(
      { id },
      { $set: payload },
      { upsert: true }
    );

    res.json({ success: true, id, updated: payload });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Generic Collection: DELETE record by id
app.delete('/api/:collection/:id', requireDb, async (req, res) => {
  try {
    const { collection, id } = req.params;
    const result = await db.collection(collection).deleteOne({ id });
    res.json({ success: true, deletedCount: result.deletedCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serialize batch writes per collection to prevent concurrent deleteMany/insertMany races
const batchLocks = new Map();

function withCollectionLock(collection, fn) {
  const previous = batchLocks.get(collection) || Promise.resolve();
  const next = previous.catch(() => {}).then(fn);
  batchLocks.set(collection, next);
  next.finally(() => {
    if (batchLocks.get(collection) === next) {
      batchLocks.delete(collection);
    }
  });
  return next;
}

function dedupeCollectionItems(collection, items) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const rawId = item.id !== undefined && item.id !== null ? String(item.id) : null;
    if (!rawId) {
      result.push(item);
      continue;
    }
    const key = collection === 'invoices' ? `${item.type || 'COMPANY'}:${rawId}` : rawId;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

// Generic Collection: POST batch replace/sync
app.post('/api/:collection/batch', requireDb, async (req, res) => {
  try {
    const { collection } = req.params;
    const { items } = req.body;

    if (!Array.isArray(items)) {
      return res.status(400).json({ error: 'Expected an array of items' });
    }

    const dedupedItems = dedupeCollectionItems(collection, items);
    await withCollectionLock(collection, async () => {
      const col = db.collection(collection);
      await col.deleteMany({});
      if (dedupedItems.length > 0) {
        await col.insertMany(dedupedItems);
      }
    });

    res.json({ success: true, count: dedupedItems.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Serve static client build if present (for single-server production deployment)
const clientDistPath = path.join(__dirname, '../client/dist');
app.use(express.static(clientDistPath));

app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    const indexPath = path.join(clientDistPath, 'index.html');
    return res.sendFile(indexPath, (err) => {
      if (err) next();
    });
  }
  next();
});

// Start Express server for local / non-serverless environments
if (!process.env.VERCEL) {
  app.listen(PORT, async () => {
    console.log(`[Express] Backend API running at http://localhost:${PORT}`);
    await ensureMongoConnected();
  });
}

export default app;
