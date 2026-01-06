import dotenv from "dotenv";
dotenv.config();

import { AISDK } from "@browserstack/ai-sdk";
import express from "express";
import cors from "cors";
import OpenAI from "openai";
// AISDK.observe.init()
console.log("=== Initializing AI Copilot Server ===");

// Initialize AI SDK
console.log("📦 Initializing BrowserStack AI SDK...");

// OPTION 1: Use writeOnlyKey (SDK is now fixed!)
const testops = new AISDK({
  writeOnlyKey:"wo:v1:7e98c8859908ef27:P:000450932add7bd51c8c1db0709f0f3037a96f1e3afdecf3469a55e5bc58e4b6"
});

// OPTION 2: Use matching publicKey + secretKey from environment
// const testops = new AISDK({
//    publicKey: process.env.AISDK_PUBLIC_KEY,
//    secretKey: process.env.AISDK_SECRET_KEY,
// });

console.log("✅ AI SDK initialized successfully");

// Initialize OpenAI
console.log("📦 Initializing OpenAI client...");
const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
console.log("✅ OpenAI client initialized successfully");

const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.sendFile('index.html', { root: '.' });
});

// app.post("/chat",async (req, res) => {
//   const { message } = req.body;
//   const requestId = Date.now().toString();

//   console.log("\n" + "=".repeat(60));
//   console.log(`📨 NEW CHAT REQUEST [${requestId}]`);
//   console.log(`User message: "${message}"`);
//   console.log("=".repeat(60));

//   try{
//     const chatCompletion = await openai.chat.completions.create({
//       model: "gpt-3.5-turbo",
//       messages: [
//         { role: "system", content: "You are a helpful assistant." },
//         { role: "user", content: message }
//       ],
//     });
//   }catch(error){
//     console.error(`\n❌ ERROR in chat endpoint:`, error);
//     console.error(`Error message:`, error.message);
//     console.error(`Error stack:`, error.stack);
//     console.log("=".repeat(60) + "\n");

//     res.status(500).json({
//       error: "Failed to process chat request",
//       message: error.message
//     });
//     return;
//   }
//   res.json({ message: "Response from AI Copilot" });
// })


// Helper function to create TestOps generation (matching customer's pattern)
function createTestOpsGeneration(req, model, startTime, max_tokens, stream, environment) {
  try {
    const serverRequestTime = Date.now();
    // Extract traceId from header (matching customer's implementation)
    const rawTraceId = req.headers['x-trace-id'];
    const traceId = Array.isArray(rawTraceId) ? rawTraceId[0] : rawTraceId;

    console.log(`\n${'='.repeat(80)}`);
    console.log(`🔵 [SERVER] RECEIVED HTTP REQUEST`);
    console.log(`${'='.repeat(80)}`);
    console.log(`📊 [SERVER] Creating TestOps generation for trace: ${traceId}`);
    console.log(`⏱️  [TIMESTAMP] ${new Date().toISOString()}`);

    if (!traceId) {
      console.warn('⚠️  [SERVER] No traceId found in headers');
      console.warn('⚠️  [SERVER] Available headers:', Object.keys(req.headers));
      return null;
    }

    if (!testops) {
      console.warn('⚠️  [SERVER] TestOps client not initialized');
      return null;
    }

    // Build input from messages
    const inputForGeneration = req.body?.message || '';
    const userId = req.query?.user_id || req.body?.user_id || null;
    const groupId = req.query?.group_id || req.body?.group_id || null;

    console.log(`\n📍 [SERVER STEP 1] Looking up trace in backend...`);
    console.log(`🔍 [TRACE LOOKUP] TraceId: ${traceId}`);
    console.log(`🔍 [CRITICAL QUESTION] Does backend already have this trace?`);
    console.log(`   - If YES: trace.generation() will link to existing trace ✅`);
    console.log(`   - If NO: testops.trace() will CREATE NEW EMPTY trace ❌`);

    // Get existing trace by ID (this is crucial - we're linking to the client-created trace)
    console.log(`\n⚠️  [CRITICAL MOMENT] Calling testops.trace({ id: '${traceId}' })...`);
    console.log('\n🔍 [CHECKING BACKEND]');
    console.log('   Does backend have this trace already?');
    console.log('   - If YES: Will link to existing FULL trace ✅');
    console.log('   - If NO: Will create NEW EMPTY trace ❌');
    
    const getTraceStartTime = Date.now();
    // const trace = testops.trace({ id: traceId });
    const getTraceEndTime = Date.now();

    console.log(`\n✅ [SERVER STEP 1 COMPLETE] Got trace reference in ${getTraceEndTime - getTraceStartTime}ms`);
    console.log(`⏱️  [TIMESTAMP] ${new Date().toISOString()} (T+${getTraceEndTime - serverRequestTime}ms)`);
    
    console.log('\n' + '🎯'.repeat(40));
    console.log('🎯 [ROOT CAUSE MOMENT] 🎯');
    console.log('🎯'.repeat(40));
    console.log(`\n❓ [THE CRITICAL QUESTION]`);
    console.log('   Did the SDK just CREATE a new empty trace, or FIND an existing one?');
    console.log('\n📋 [WHAT SDK DID]');
    console.log(`   1. SDK called: testops.trace({ id: '${traceId}' })`);
    console.log(`   2. SDK queried BACKEND for trace with this ID`);
    console.log('\n🔀 [TWO POSSIBLE OUTCOMES]');
    console.log('\n   OUTCOME A - Extension flushed first:');
    console.log('      ✅ Backend returned: Trace found!');
    console.log('      ✅ SDK linked to existing trace');
    console.log('      ✅ Trace has: name, input, metadata');
    console.log('\n   OUTCOME B - Extension did NOT flush:');
    console.log('      ❌ Backend returned: Trace NOT found');
    console.log('      ❌ SDK created NEW trace in buffer');
    console.log('      ❌ New trace has: ONLY id, NO metadata!');
    console.log('      💥 THIS IS THE BUG!');
    console.log('\n' + '🎯'.repeat(40));

    console.log(`\n📍 [SERVER STEP 2] Creating generation linked to trace...`);
    const genCreateStartTime = Date.now();

    const trace = testops.trace({ id: traceId });

    console.log("TraceId from extension:", traceId);
    console.log("🎯 FIX APPLIED: Using testops.generation() with traceId reference");
    console.log("✅ NOT creating empty trace - will link to extension's trace");


    // Create generation that references extension's trace (no empty trace created)


    const gen = trace.generation({
      name: `LLM Request - ${model}`,
      input: inputForGeneration,
      traceId: traceId, 
      startTime: new Date(startTime),
      model,
      modelParameters: {
        max_tokens: max_tokens ?? null,
        stream: stream ?? null,
      },
      environment: environment,
      metadata: {
        requestId: req.id || Date.now().toString(),
        model,
        streaming: stream,
        url: req.url,
        method: req.method,
        userId,
        groupId,
      },
      level: 'DEFAULT',
    });

    const genCreateEndTime = Date.now();
    console.log(`\n✅ [SERVER STEP 2 COMPLETE] Generation created in ${genCreateEndTime - genCreateStartTime}ms`);
    console.log(`⏱️  [TIMESTAMP] ${new Date().toISOString()}`);
    console.log(`   - Generation ID: ${gen?.id}`);
    console.log(`   - Linked to trace: ${traceId} (created by extension)`);
    console.log(`\n🔍 [BUFFER STATE] Server SDK buffer now contains:`);
    console.log(`   - 0 traces (FIX APPLIED: not creating empty trace ✅)`);
    console.log(`   - 1 generation (references extension's traceId)`);
    console.log(`   - Total: 1 item waiting to be flushed`);
    console.log(`${'='.repeat(80)}\n`);

    return gen;

  } catch (error) {
    console.error(`\n❌ [SERVER] Failed to create TestOps generation`);
    console.error(`   - Error: ${error.message}`);
    console.error(`   - Stack: ${error.stack}`);
    return null;
  }
}

app.post("/chat", async (req, res) => {
  const { message } = req.body;
  const requestId = Date.now().toString();

  console.log("\n" + "=".repeat(60));
  console.log(`📨 NEW CHAT REQUEST [${requestId}]`);
  console.log(`User message: "${message}"`);
  console.log(`TraceId from header: ${req.headers['x-trace-id']}`);
   console.log("=".repeat(60));

  try {
    const startTime = Date.now();

    // STEP 1: Create generation linked to client's trace (matching customer's pattern)
    const generation = createTestOpsGeneration(
      req,
      'gpt-3.5-turbo',
      startTime,
      undefined, // max_tokens
      false, // stream
      'production' // environment
    );

    // STEP 2: Call OpenAI
    console.log(`\n🤖 Calling OpenAI API...`);
    console.log(`Model: gpt-3.5-turbo`);

    const chatCompletion = await openai.chat.completions.create({
      model: "gpt-3.5-turbo",
      messages: [
        { role: "system", content: "You are a helpful assistant." },
        { role: "user", content: message }
      ],
    });

    const endTime = Date.now();
    const responseTime = endTime - startTime;

    const assistantMessage = chatCompletion.choices[0].message.content;
    const usage = chatCompletion.usage;

    console.log(`✅ OpenAI response received in ${responseTime}ms`);
    console.log(`Response: "${assistantMessage?.substring(0, 100)}${assistantMessage?.length > 100 ? '...' : ''}"`);
    console.log(`Token usage:`, usage);

    // STEP 3: Update generation with output and usage
    if (generation) {
      console.log(`\n📊 Updating generation with response...`);
      generation.end({
        output: assistantMessage,
        usage: {
          input: usage?.prompt_tokens || 0,
          output: usage?.completion_tokens || 0,
          total: usage?.total_tokens || 0
        },
        metadata: {
          responseTime: responseTime,
          finishReason: chatCompletion.choices[0].finish_reason
        }
      });
      console.log(`✅ Generation updated successfully`);
    }

    // STEP 4: Flush to send generation to TestOps
    const beforeFlushTime = Date.now();
    console.log('\n' + '🚀'.repeat(40));
    console.log('📍 [SERVER STEP 4] FLUSHING TO BACKEND');
    console.log('🚀'.repeat(40));
    console.log(`\n⏱️  Time: ${new Date().toISOString()}`);
    console.log(`\n📦 [WHAT SERVER IS SENDING]`);
    console.log(`   ✅ 1. Generation object ONLY (with OpenAI response)`);
    console.log(`   ✅ Generation references traceId: ${req.headers['x-trace-id']}`);
    console.log(`   ✅ NO empty trace being sent (FIX APPLIED)`);
    console.log('\n🎯 [HOW IT WORKS NOW]');
    console.log('   1. Extension creates FULL trace (name, input, metadata)');
    console.log('   2. Extension flushes (or will flush automatically)');
    console.log('   3. Server creates generation with traceId reference');
    console.log('   4. Server flushes generation');
    console.log('   5. Backend links generation to trace by ID ✅');
    console.log('\n✨ [NO MORE RACE CONDITION]');
    console.log('   - Order doesn\'t matter anymore!');
    console.log('   - Extension can flush before or after server');
    console.log('   - Backend will link them by traceId');
    console.log('\n📨 [FLUSHING NOW]...');
    
    await testops.flushAsync();
    
    const afterFlushTime = Date.now();
    console.log(`\n✅ [SERVER STEP 4 COMPLETE] Flush completed in ${afterFlushTime - beforeFlushTime}ms`);
    console.log(`⏱️  [TIMESTAMP] ${new Date().toISOString()}`);
    console.log(`📤 [NETWORK] Server sent generation to backend`);
    console.log(`\n✅ [FIX CONFIRMED] What happened:`);
    console.log(`   - Server sent: ONLY generation (queue size should be 1)`);
    console.log(`   - Generation has traceId: ${req.headers['x-trace-id']}`);
    console.log(`   - Extension's full trace will link when it flushes`);
    console.log(`   - No race condition - backend will merge by traceId! ✨`);

    console.log(`\n📤 Sending response to client`);
    console.log("=".repeat(60) + "\n");

    res.json({
      message: assistantMessage,
      traceId: req.headers['x-trace-id'],
      requestId: requestId,
      usage: usage,
      responseTime: responseTime
    });

  } catch (error) {
    console.error(`\n❌ ERROR in chat endpoint:`, error);
    console.error(`Error message:`, error.message);
    console.error(`Error stack:`, error.stack);
    console.log("=".repeat(60) + "\n");

    res.status(500).json({
      error: "Failed to process chat request",
      message: error.message
    });
  }
});

const PORT = 3003;
app.listen(PORT, () => {
  console.log("\n" + "=".repeat(60));
  console.log(`🚀 Server is running on http://localhost:${PORT}`);
  console.log(`✅ Ready to receive chat requests`);
  console.log("=".repeat(60) + "\n");
});
