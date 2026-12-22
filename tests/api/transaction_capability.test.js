'use strict';

const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '../../.env') });

async function run() {
  let session = null;
  const uri = String(process.env.TEST_DATABASE_URI || process.env.MONGODB_URI || '').trim();
  if (!uri) {
    console.error('[Test] FAILED: TEST_DATABASE_URI or MONGODB_URI is required.');
    process.exitCode = 1;
    return;
  }
  try {
    await mongoose.connect(uri);
    console.log('[Test] Connected to MongoDB at', uri);

    session = await mongoose.startSession();
    console.log('[Test] Session started successfully');

    session.startTransaction();
    console.log('[Test] Transaction started (in-memory state)');

    // Attempt a write operation within the transaction to force MongoDB to assign a transaction number
    const TestModel = mongoose.models.TestTx || mongoose.model('TestTx', new mongoose.Schema({ name: String }));
    await TestModel.create([{ name: 'Test' }], { session });
    
    await session.commitTransaction();
    console.log('[Test] SUCCESS: MongoDB transaction committed successfully.');
  } catch (err) {
    const unsupportedDeployment = /replica set|retryable writes|mongos/i.test(String(err?.message || err));
    if (unsupportedDeployment) {
      console.log('[Test] SKIP: MongoDB transaction capability requires a replica set/mongos.');
      process.exitCode = 0;
      return;
    }
    console.error('[Test] FAILED: MongoDB transaction capability test failed.');
    console.error(err);
    process.exitCode = 1;
  } finally {
    if (session) session.endSession();
    await mongoose.disconnect();
    console.log('[Test] Disconnected');
  }
}

run();
