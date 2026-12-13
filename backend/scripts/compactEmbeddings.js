// Converts search embeddings stored in the old format (arrays of numbers) to
// the compact int8 format, so each chunk takes about 4x less database space.
//
//   npm run migrate:embeddings            dry run: counts what would change
//   npm run migrate:embeddings -- --apply converts them
//
// Safe to run more than once; the app reads both formats, so nothing breaks before or after.
import env from '../config/env.js';
import mongoose from 'mongoose';
import Chunk from '../models/chunk.js';
import { packEmbedding } from '../utils/vectors.js';

const apply = process.argv.includes('--apply');
const BATCH = 200;

if (!env.mongoUri) {
  console.error('MONGODB_URI is not set in backend/.env');
  process.exit(1);
}

await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 15000 });
const chunks = Chunk.collection;
const filter = { embedding: { $type: 'array' } };

const total = await chunks.countDocuments(filter);
console.log(`\nEazyLearn AI — compact search data (${apply ? 'APPLY' : 'dry run'})\n`);
console.log(`  ${total} chunk(s) still use the old format.`);

if (!apply || !total) {
  if (total) console.log('\nNothing was changed. Run "npm run migrate:embeddings -- --apply" to convert them.');
  console.log('');
  await mongoose.disconnect();
  process.exit(0);
}

let converted = 0;
let bytesBefore = 0;
let bytesAfter = 0;
for (;;) {
  const batch = await chunks.find(filter, { projection: { embedding: 1 } }).limit(BATCH).toArray();
  if (!batch.length) break;
  const ops = batch.map(({ _id, embedding }) => {
    const packed = packEmbedding(embedding);
    bytesBefore += mongoose.mongo.BSON.calculateObjectSize({ embedding });
    bytesAfter += mongoose.mongo.BSON.calculateObjectSize(packed);
    return { updateOne: { filter: { _id, embedding: { $type: 'array' } }, update: { $set: packed } } };
  });
  const res = await chunks.bulkWrite(ops, { ordered: false });
  converted += res.modifiedCount;
  process.stdout.write(`\r  converted ${converted}/${total}`);
}

const mb = (b) => (b / 1024 / 1024).toFixed(1);
console.log(`\n\n  Done. Search data went from ~${mb(bytesBefore)} MB to ~${mb(bytesAfter)} MB.`);
console.log('  Atlas may take a little while to show the freed space.\n');
await mongoose.disconnect();
process.exit(0);
