import mongoose from 'mongoose';
import env from './env.js';

const RETRY_DELAY_MS = 5000;

const connectDB = async () => {
  if (!env.mongoUri) {
    console.error(
      '\n[db] MONGODB_URI is not set. Add your MongoDB connection string to backend/.env (see README.md).\n'
    );
    process.exit(1);
  }

  mongoose.connection.on('disconnected', () => console.warn('[db] MongoDB disconnected — driver will retry automatically'));
  mongoose.connection.on('reconnected', () => console.log('[db] MongoDB reconnected'));

  for (let attempt = 1; ; attempt++) {
    try {
      const conn = await mongoose.connect(env.mongoUri, {
        serverSelectionTimeoutMS: 10000,
        maxPoolSize: 20,
        retryWrites: true,
      });
      console.log(`[db] MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
      return conn;
    } catch (error) {
      console.error(`[db] Connection attempt ${attempt} failed: ${error.message}`);
      if (/auth|bad auth|Authentication/i.test(error.message)) {
        console.error('[db] Check the username/password in MONGODB_URI.');
      }
      if (/whitelist|IP|ENOTFOUND|querySrv/i.test(error.message)) {
        console.error('[db] Check the cluster host and that your IP is allowed in Atlas → Network Access.');
      }
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    }
  }
};

export default connectDB;
