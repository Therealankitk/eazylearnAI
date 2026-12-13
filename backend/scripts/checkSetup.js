// Verifies backend/.env: MongoDB connectivity, Gemini key, chat model, embedding model and R2 file storage.
import env from '../config/env.js';
import mongoose from 'mongoose';
import { GoogleGenAI } from '@google/genai';
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { isStorageConfigured, getStorageClient } from '../utils/storage.js';
import { isMailConfigured, getTransporter, usesResend, mailProvider, brevoSender } from '../utils/mailer.js';

const ok = (msg) => console.log(`  \x1b[32m✔\x1b[0m ${msg}`);
const fail = (msg) => console.log(`  \x1b[31m✘\x1b[0m ${msg}`);
let failures = 0;

console.log('\nEazyLearn AI — setup check\n');

if (!env.mongoUri) {
  fail('MONGODB_URI is not set in backend/.env');
  failures++;
} else {
  try {
    const conn = await mongoose.connect(env.mongoUri, { serverSelectionTimeoutMS: 10000 });
    await conn.connection.db.admin().ping();
    ok(`MongoDB reachable (database "${conn.connection.name}")`);
    if (conn.connection.name === 'test') {
      console.log('    tip: add a database name to the URI, e.g. ...mongodb.net/eazylearn?retryWrites=true&w=majority');
    }
    await mongoose.disconnect();
  } catch (err) {
    fail(`MongoDB connection failed: ${err.message}`);
    failures++;
  }
}

if (!env.geminiApiKey) {
  fail('GEMINI_API_KEY is not set in backend/.env');
  failures++;
} else {
  const ai = new GoogleGenAI({ apiKey: env.geminiApiKey });
  try {
    const res = await ai.models.generateContent({ model: env.geminiModel, contents: 'Reply with the single word: ready' });
    ok(`Gemini model "${env.geminiModel}" responded: ${res.text?.trim().slice(0, 40)}`);
  } catch (err) {
    fail(`Gemini model "${env.geminiModel}" failed: ${err.message?.slice(0, 300)}`);
    failures++;
  }
  const extraModels = [...new Set([env.geminiVisionModel, ...env.geminiFallbackModels])].filter((m) => m !== env.geminiModel);
  for (const model of extraModels) {
    try {
      const res = await ai.models.generateContent({
        model,
        contents: 'Reply with JSON {"status":"ready"}',
        config: {
          responseMimeType: 'application/json',
          responseJsonSchema: { type: 'object', properties: { status: { type: 'string' } }, required: ['status'] },
        },
      });
      JSON.parse(res.text);
      const role = model === env.geminiVisionModel ? 'vision' : 'fallback';
      ok(`Gemini ${role} model "${model}" responded with structured output`);
    } catch (err) {
      fail(`Gemini model "${model}" (from GEMINI_VISION_MODEL / GEMINI_FALLBACK_MODELS) failed: ${err.message?.slice(0, 300)}`);
      failures++;
    }
  }
  try {
    const res = await ai.models.embedContent({
      model: env.embeddingModel,
      contents: ['hello world'],
      config: { taskType: 'RETRIEVAL_QUERY', outputDimensionality: env.embeddingDimensions },
    });
    ok(`Embedding model "${env.embeddingModel}" works (${res.embeddings?.[0]?.values?.length} dimensions)`);
  } catch (err) {
    fail(`Embedding model "${env.embeddingModel}" failed: ${err.message?.slice(0, 300)}`);
    failures++;
  }
}

if (!isStorageConfigured()) {
  fail('R2 file storage is not configured: set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET in backend/.env');
  failures++;
} else {
  const s3 = getStorageClient();
  const Key = `_setup-check/${Date.now()}.txt`;
  try {
    await s3.send(new PutObjectCommand({ Bucket: env.r2Bucket, Key, Body: 'ok', ContentType: 'text/plain' }));
    const res = await s3.send(new GetObjectCommand({ Bucket: env.r2Bucket, Key }));
    const body = await res.Body.transformToString();
    await s3.send(new DeleteObjectCommand({ Bucket: env.r2Bucket, Key }));
    if (body !== 'ok') throw new Error('read back unexpected content');
    ok(`R2 bucket "${env.r2Bucket}" reachable (upload, read and delete work)`);
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode;
    fail(`R2 bucket "${env.r2Bucket}" check failed: ${err.name || ''} ${status ? `(HTTP ${status}) ` : ''}${err.message?.slice(0, 300) || ''}`);
    if (status === 403 || /AccessDenied|InvalidAccessKeyId|SignatureDoesNotMatch/i.test(`${err.name} ${err.message}`)) {
      console.log('    tip: check R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY and that the token has "Object Read & Write" on this bucket.');
    } else if (status === 404 || /NoSuchBucket/i.test(err.name || '')) {
      console.log('    tip: check R2_BUCKET (exact name) and R2_ACCOUNT_ID.');
    }
    failures++;
  }
}

if (!isMailConfigured()) {
  console.log('  \x1b[33m!\x1b[0m Email not set up: the profile page "Reach out to us" form needs SMTP_USER and SMTP_PASS (or BREVO_API_KEY / RESEND_API_KEY) in backend/.env');
  console.log('    Password reset emails need it too.');
} else if (mailProvider() === 'brevo') {
  try {
    const headers = { 'api-key': env.brevoApiKey, Accept: 'application/json' };
    const acc = await fetch('https://api.brevo.com/v3/account', { headers, signal: AbortSignal.timeout(15000) });
    const accBody = await acc.json().catch(() => ({}));
    if (!acc.ok) throw new Error(`key rejected (${acc.status}${accBody.message ? `: ${accBody.message}` : ''})`);
    const sender = brevoSender();
    const list = await fetch('https://api.brevo.com/v3/senders', { headers, signal: AbortSignal.timeout(15000) }).then((r) => r.json()).catch(() => ({}));
    const match = (list.senders || []).find((s) => String(s.email).toLowerCase() === sender.email.toLowerCase());
    if (!match) throw new Error(`sender ${sender.email} is not in your Brevo account (Brevo → Senders, domains & IPs → Senders → Add a sender)`);
    if (match.active === false) throw new Error(`sender ${sender.email} is added but not verified yet (check that inbox for Brevo's code)`);
    ok(`Email (Brevo) key accepted; sending as ${sender.email}; contact messages go to ${env.contactTo}`);
  } catch (err) {
    fail(`Email (Brevo) check failed: ${err.message?.slice(0, 300)}`);
    failures++;
  }
} else if (usesResend()) {
  try {
    // An empty send is rejected with 422 when the key is valid and 401/403 when it is not; nothing is delivered.
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.resendApiKey}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(15000),
    });
    if (res.status === 401 || res.status === 403) throw new Error(`key rejected (${res.status})`);
    ok(`Email (Resend) key accepted; contact messages go to ${env.contactTo} from ${env.mailFrom || 'onboarding@resend.dev'}`);
    if (!env.mailFrom) console.log(`    note: without a verified domain Resend only delivers to the address you signed up to Resend with, so sign up as ${env.contactTo}. Password reset emails to users need BREVO_API_KEY or a verified domain.`);
  } catch (err) {
    fail(`Email (Resend) check failed: ${err.message?.slice(0, 300)}`);
    failures++;
  }
} else {
  try {
    await getTransporter().verify();
    ok(`Email (SMTP ${env.smtpHost}) signs in as ${env.smtpUser}; contact messages go to ${env.contactTo}`);
  } catch (err) {
    fail(`Email (SMTP) sign-in failed: ${err.message?.slice(0, 300)}`);
    if (/535|Username and Password not accepted|BadCredentials/i.test(err.message || '')) {
      console.log('    tip: for Gmail use a 16-character App Password (Google Account → Security → 2-Step Verification → App passwords), not your normal password.');
    }
    failures++;
  }
}

console.log(failures ? `\n${failures} problem(s) found — fix them in backend/.env and run again.\n` : '\nAll good! Start the app with "npm run dev" from the project root.\n');
process.exit(failures ? 1 : 0);
