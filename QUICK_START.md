# Quick Start Guide - Customer Tracing Pattern

## What Was Implemented

Your code now matches your customer's exact tracing pattern:

1. **VSCode Extension (Client)**: Creates trace with metadata → flushes → sends traceId in header
2. **Server (LLM Router)**: Receives traceId → creates generation linked to that trace

## The Critical Issue Being Reproduced

**Problem**: Trace metadata appears empty in TestOps

**Root Cause**: The client-side trace wasn't flushed to TestOps before the server tried to create a generation

**Solution**: Added `await testOpsClient.flush()` before making the HTTP request

## File Changes

### 1. Extension (`extension/src/extension.ts`)

**Added**:
```typescript
import { AISDK } from '@browserstack/ai-sdk';
import * as crypto from 'crypto';

const testOpsClient = new AISDK({
  writeOnlyKey: "wo:v1:..."
});
```

**Modified** `handleChatMessage`:
```typescript
// Create trace
const trace = testOpsClient.trace({
  name: `User Chat Request - ${userMessage.slice(0, 100)}`,
  id: traceId,
  userId: 'user_123',
  sessionId: taskId,
  metadata: { ... }
});

// Create span
const span = trace.span({ name: 'Chat Message Processing', ... });

// ⚠️ CRITICAL: Flush before HTTP request
await testOpsClient.flush();

// Send request with traceId in header
await fetch('http://localhost:3003/chat', {
  headers: { 'x-trace-id': traceId }
});
```

### 2. Server (`server/app.mjs`)

**Added**:
```javascript
function createTestOpsGeneration(req, model, startTime, ...) {
  // Extract traceId from header
  const traceId = req.headers['x-trace-id'];

  // Get existing trace by ID (not creating new!)
  const trace = testops.trace({ id: traceId });

  // Create generation linked to existing trace
  const gen = trace.generation({
    name: `LLM Request - ${model}`,
    input: inputForGeneration,
    model,
    environment,
    metadata: { ... }
  });

  return gen;
}
```

**Changed**: Port from 3001 → 3003

## How to Run

### 1. Install Dependencies

```bash
# Extension
cd extension
npm install

# Server
cd server
npm install
```

### 2. Start Server

```bash
cd server
npm run dev
```

Expected output:
```
============================================================
🚀 Server is running on http://localhost:3003
✅ Ready to receive chat requests
============================================================
```

### 3. Build Extension

```bash
cd extension
npm run build
```

### 4. Run Extension in VSCode

1. Open the project in VSCode
2. Press `F5` to launch the extension development host
3. In the new VSCode window, open Command Palette (`Cmd+Shift+P`)
4. Run: **"Open AI Chat"**
5. Type a message and send

## What You'll See

### Client Logs (VSCode Debug Console)

```
Creating trace with ID: abc-123-def-456
Trace created successfully
Span created successfully
Flushing trace to TestOps...        ← CRITICAL STEP
Trace flushed successfully
[HTTP request is made]
Span ended
Trace updated
Final flush completed
```

### Server Logs (Terminal)

```
============================================================
📨 NEW CHAT REQUEST [1234567890]
User message: "Hello"
TraceId from header: abc-123-def-456  ← Received from client
============================================================

📊 Creating TestOps generation for trace: abc-123-def-456
Creating generation for trace abc-123-def-456
✅ TestOps generation created with ID: gen-xyz-789

🤖 Calling OpenAI API...
✅ OpenAI response received in 1234ms

📊 Updating generation with response...
✅ Generation updated successfully

📨 Flushing traces to BrowserStack...
✅ Traces flushed successfully
```

### In TestOps UI

You should see:
- **Trace** with full metadata (name, userId, sessionId, etc.)
- **Generation** properly linked to the trace
- Complete trace hierarchy

## Reproducing the Customer's Issue

### To See the Problem:

1. Edit `extension/src/extension.ts`
2. Comment out the flush:
```typescript
// STEP 3: CRITICAL - Flush the trace BEFORE making HTTP request
console.log('Flushing trace to TestOps...');
// await testOpsClient.flush();  ← Comment this out
console.log('Trace flushed successfully');
```

3. Run the system
4. Observe: Trace has empty metadata in TestOps

### To See the Fix:

1. Uncomment the flush:
```typescript
await testOpsClient.flush();  ← Uncomment
```

2. Run the system
3. Observe: Trace has full metadata, generation properly linked

## Key Pattern Elements

### Client-Side Pattern

```typescript
// 1. Create trace with metadata
const trace = testOpsClient.trace({
  name: "...",
  id: traceId,
  userId: "...",
  sessionId: "...",
  metadata: { ... }
});

// 2. Create span
const span = trace.span({ ... });

// 3. Flush BEFORE HTTP request (CRITICAL!)
await testOpsClient.flush();

// 4. Make HTTP request with traceId in header
await fetch(url, {
  headers: { 'x-trace-id': traceId }
});

// 5. Update and flush after response
span.end({ ... });
trace.update({ ... });
await testOpsClient.flush();
```

### Server-Side Pattern

```javascript
// 1. Extract traceId from header
const traceId = req.headers['x-trace-id'];

// 2. Get existing trace (not create new!)
const trace = testops.trace({ id: traceId });

// 3. Create generation linked to trace
const generation = trace.generation({
  name: `LLM Request - ${model}`,
  input: inputForGeneration,
  model,
  environment,
  metadata: { ... }
});

// 4. Call LLM API
const response = await openai.chat.completions.create({ ... });

// 5. End generation with output
generation.end({
  output: response,
  usage: { ... }
});

// 6. Flush to TestOps
await testops.flush();
```

## The Flow Diagram

```
Client (VSCode Extension)          TestOps            Server (LLM Router)
─────────────────────────          ───────            ───────────────────

1. Create trace
   trace = testOpsClient.trace({
     id: "abc-123",
     name: "User query",
     metadata: { ... }
   })

2. Create span
   span = trace.span({ ... })

3. Flush to TestOps  ─────────────▶ Trace saved
                                    id: "abc-123"
                                    name: "User query"
                                    metadata: ✓

4. HTTP POST ──────────────────────────────────────▶ Receive request
   Header: x-trace-id: abc-123                      Extract traceId

5.                                                   Get trace reference
                                                     trace = testops.trace({
                                                       id: "abc-123"
                                                     })

6.                                                   Create generation
                                                     gen = trace.generation({
                                                       model: "gpt-3.5-turbo"
                                                     })

7.                                                   Call OpenAI
                                                     response = await openai...

8.                                                   End generation
                                                     gen.end({ output, usage })

9.                                 ◀──────────────  Flush to TestOps
                                   Generation saved
                                   Linked to trace

10. ◀────────────────────────────────────────────── HTTP Response

11. span.end()
    trace.update()

12. Flush updates  ────────────────▶ Updates saved
```

## Testing Checklist

- [ ] Server starts on port 3003
- [ ] Extension builds without errors
- [ ] Extension creates trace when sending message
- [ ] Trace is flushed before HTTP request
- [ ] Server receives x-trace-id header
- [ ] Server creates generation linked to trace
- [ ] Trace appears in TestOps with full metadata
- [ ] Generation appears linked to trace
- [ ] Complete trace hierarchy visible

## Troubleshooting

### Port already in use
```bash
# Kill process on port 3003
lsof -ti:3003 | xargs kill -9
```

### Extension not loading
```bash
cd extension
npm run build
# Then reload VSCode window (Cmd+R)
```

### No logs appearing
- Check VSCode Debug Console for extension logs
- Check terminal for server logs
- Ensure both are running

### Trace not in TestOps
- Check network connectivity
- Verify writeOnlyKey is correct
- Check flush() is being called
- Look for errors in logs

## Summary

You now have a working reproduction of your customer's setup:

1. ✅ Client creates trace with metadata
2. ✅ Client creates span
3. ✅ Client flushes before HTTP request (critical fix)
4. ✅ Client sends traceId in header
5. ✅ Server extracts traceId from header
6. ✅ Server gets existing trace by ID
7. ✅ Server creates generation linked to trace
8. ✅ Full metadata preserved
9. ✅ Complete trace hierarchy maintained

The key insight: **Flush the trace on the client BEFORE making the HTTP request** to ensure it exists in TestOps when the server tries to link the generation to it.
