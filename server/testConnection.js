import dotenv from 'dotenv';
import { MongoClient } from 'mongodb';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Missing MONGODB_URI in server/.env or environment variables.');
  process.exit(1);
}

async function testConnection() {
  const client = new MongoClient(uri);
  try {
    console.log('Connecting to MongoDB Atlas...');
    await client.connect();
    console.log('Successfully connected to MongoDB Atlas!');
    const dbs = await client.db().admin().listDatabases();
    console.log('Databases available:', dbs.databases.map(d => d.name));
  } catch (err) {
    console.error('Error connecting to MongoDB:', err.message);
  } finally {
    await client.close();
  }
}

testConnection();
