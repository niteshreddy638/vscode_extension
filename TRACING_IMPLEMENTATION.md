# Tracing Implementation - Customer Pattern Reproduction

## Overview

This document explains how the customer's tracing pattern has been implemented in this VSCode extension + server setup to reproduce the issue where trace metadata appears empty in TestOps.

## The Problem

The customer reported that when they create a trace in their VSCode extension and then create a generation on their LLM Router (server), the initial trace metadata appears empty or gets dropped in TestOps. This happens because:

1. **Client-side (VSCode)** creates a trace with rich metadata
2. **Client-side** sends the `traceId` in the HTTP header to the server
3. **Server-side (LLM Router)** receives the `traceId` and creates a generation
4. **Issue**: The trace metadata appears empty because the initial trace hasn't been flushed to TestOps before the server tries to link the generation to it

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                          VSCode Extension                            │
│  (Client-Side - Where trace is created)                             │
└──────────────────────┬──────────────────────────────────────────────┘
                       │
                       │ 1. Create Trace with metadata
                       │    - name, userId, sessionId, etc.
                       │
                       │ 2. Create Span
                       │
                       │ 3. Flush to TestOps ⚠️ CRITICAL STEP
                       │
                       │ 4. HTTP POST with x-trace-id header
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────────┐
│                        Express Server                                │
│  (Server-Side - Where generation is created)                        │
└─────────────────────────────────────────────────────────────────────┘
                       │
                       │ 5. Extract traceId from header
                       │
                       │ 6. Get trace reference by ID
                       │    trace = testops.trace({ id: traceId })
                       │
                       │ 7. Create generation linked to trace
                       │
                       │ 8. Call OpenAI API
                       │
                       │ 9. End generation with output
                       │
                       │ 10. Flush to TestOps
                       │
                       ▼
                    TestOps
```

## Implementation Details

### 1. Client-Side (VSCode Extension)

**File**: `extension/src/extension.ts`

The extension implements the exact pattern the customer uses:

```typescript
// Initialize AISDK client
const testOpsClient = new AISDK({
  writeOnlyKey: "wo:v1:..."
});

async function handleChatMessage(webview: vscode.Webview, userMessage: string) {
  // STEP 1: Create trace with metadata
  const traceId = crypto.randomUUID();
  const trace = testOpsClient.trace({
    name: `User Chat Request - ${userMessage.slice(0, 100)}`,
    id: traceId,
    userId: 'user_123',
    input: userMessage,
    sessionId: taskId,
    metadata: {
      sessionId: taskId,
      group_id: 'group_456',
      timestampStart: new Date().toISOString(),
      status: "running",
    },
  });

  // STEP 2: Create span
  const span = trace.span({
    name: 'Chat Message Processing',
    input: userMessage,
    metadata: { taskId },
  });

  // STEP 3: ⚠️ CRITICAL - Flush BEFORE making HTTP request
  await testOpsClient.flush();

  // STEP 4: Call server with traceId in header
  const response = await fetch('http://localhost:3003/chat', {
    headers: {
      'x-trace-id': traceId,
    },
    body: JSON.stringify({ message: userMessage }),
  });

  // STEP 5: End span and update trace
  span.end({ output: data.message });
  trace.update({ metadata: { status: "completed" } });

  // STEP 6: Final flush
  await testOpsClient.flush();
}
```

**Key Points:**
- Creates trace with full metadata (name, userId, sessionId, etc.)
- Creates span for the operation
- **CRITICAL**: Flushes the trace to TestOps BEFORE making HTTP request
- Sends `traceId` in `x-trace-id` header
- Updates trace after receiving response
- Final flush to send all updates

### 2. Server-Side (Express + LLM Router)

**File**: `server/app.mjs`

The server implements the customer's LLM Router pattern:

```javascript
// Helper function matching customer's createTestOpsGeneration
function createTestOpsGeneration(req, model, startTime, max_tokens, stream, environment) {
  // Extract traceId from header (exactly like customer does)
  const rawTraceId = req.headers['x-trace-id'];
  const traceId = Array.isArray(rawTraceId) ? rawTraceId[0] : rawTraceId;

  if (!traceId) {
    console.warn('No traceId found in headers');
    return null;
  }

  // Get existing trace by ID (linking to client-created trace)
  const trace = testops.trace({ id: traceId });

  // Create generation linked to the existing trace
  const gen = trace.generation({
    name: `LLM Request - ${model}`,
    input: inputForGeneration,
    startTime: new Date(startTime),
    model,
    modelParameters: { max_tokens, stream },
    environment,
    metadata: {
      requestId: req.id,
      userId,
      groupId,
    },
  });

  return gen;
}

app.post("/chat", async (req, res) => {
  // STEP 1: Create generation linked to client's trace
  const generation = createTestOpsGeneration(req, 'gpt-3.5-turbo', Date.now(), undefined, false, 'production');

  // STEP 2: Call OpenAI
  const chatCompletion = await openai.chat.completions.create({...});

  // STEP 3: Update generation with output
  if (generation) {
    generation.end({
      output: assistantMessage,
      usage: { input, output, total },
    });
  }

  // STEP 4: Flush to TestOps
  await testops.flush();
});
```

**Key Points:**
- Reads `traceId` from `x-trace-id` header
- Gets reference to existing trace using `testops.trace({ id: traceId })`
- Creates generation linked to that trace
- Ends generation with output and usage data
- Flushes to send generation to TestOps

## The Critical Issue and Solution

### The Issue

If the client does NOT flush the trace before making the HTTP request:

```typescript
// ❌ WRONG - Don't do this
const trace = testOpsClient.trace({ id: traceId, ... });
await fetch('http://localhost:3003/chat', {
  headers: { 'x-trace-id': traceId }
});
// Trace hasn't been sent to TestOps yet!
```

The server will try to create a generation for a trace that doesn't exist in TestOps yet, causing:
- Empty trace metadata
- Orphaned generations
- Lost trace context

### The Solution

Flush the trace BEFORE making the HTTP request:

```typescript
// ✅ CORRECT - Do this
const trace = testOpsClient.trace({ id: traceId, ... });
await testOpsClient.flush(); // ⚠️ CRITICAL: Flush first!
await fetch('http://localhost:3003/chat', {
  headers: { 'x-trace-id': traceId }
});
```

This ensures:
1. Trace exists in TestOps with all metadata
2. Server can successfully link generation to the trace
3. Full trace hierarchy is maintained
4. All metadata is preserved

## Data Flow Sequence

```
Time  │  Client (VSCode)              │  TestOps        │  Server (LLM Router)
──────┼───────────────────────────────┼─────────────────┼──────────────────────
  1   │ Create trace object           │                 │
      │ - id: abc-123                 │                 │
      │ - name: "User query"          │                 │
      │ - metadata: {...}             │                 │
──────┼───────────────────────────────┼─────────────────┼──────────────────────
  2   │ Create span                   │                 │
──────┼───────────────────────────────┼─────────────────┼──────────────────────
  3   │ testOpsClient.flush() ────────┼─▶ Trace saved   │
      │                               │   - id: abc-123 │
      │                               │   - name: "..."  │
      │                               │   - metadata: OK │
──────┼───────────────────────────────┼─────────────────┼──────────────────────
  4   │ HTTP POST ───────────────────────────────────▶  │ Receive request
      │ Header: x-trace-id: abc-123   │                 │ - Extract traceId
      │                               │                 │ - traceId = abc-123
──────┼───────────────────────────────┼─────────────────┼──────────────────────
  5   │                               │                 │ Get trace reference
      │                               │                 │ trace = testops.trace(
      │                               │                 │   { id: abc-123 }
      │                               │                 │ )
──────┼───────────────────────────────┼─────────────────┼──────────────────────
  6   │                               │                 │ Create generation
      │                               │                 │ gen = trace.generation(...)
──────┼───────────────────────────────┼─────────────────┼──────────────────────
  7   │                               │                 │ Call OpenAI API
──────┼───────────────────────────────┼─────────────────┼──────────────────────
  8   │                               │                 │ generation.end(...)
──────┼───────────────────────────────┼─────────────────┼──────────────────────
  9   │                               │ ◀───────────────│ testops.flush()
      │                               │ Generation saved│
      │                               │ Linked to trace │
──────┼───────────────────────────────┼─────────────────┼──────────────────────
 10   │ ◀────────────────────────────────────────────── │ HTTP Response
      │ Receive response              │                 │
──────┼───────────────────────────────┼─────────────────┼──────────────────────
 11   │ span.end()                    │                 │
      │ trace.update()                │                 │
──────┼───────────────────────────────┼─────────────────┼──────────────────────
 12   │ testOpsClient.flush() ────────┼─▶ Updates saved │
```

## Testing the Implementation

### Prerequisites

1. Install dependencies:
```bash
# Extension
cd extension
npm install

# Server
cd ../server
npm install
```

2. Configure environment:
```bash
# server/.env
OPENAI_API_KEY=your_openai_api_key
```

### Running the System

1. **Start the server**:
```bash
cd server
npm run dev
# Server runs on http://localhost:3003
```

2. **Build and run the extension**:
```bash
cd extension
npm run build
# Then press F5 in VSCode to launch the extension
```

3. **Test the flow**:
   - Open Command Palette (Cmd+Shift+P)
   - Run "Open AI Chat"
   - Send a message
   - Check server logs for trace flow
   - Check TestOps UI for trace with full metadata and linked generation

### Expected Logs

**Client (VSCode Extension)**:
```
Creating trace with ID: abc-123-def-456
Trace created successfully
Span created successfully
Flushing trace to TestOps...
Trace flushed successfully
Span ended
Trace updated
Final flush completed
```

**Server**:
```
📨 NEW CHAT REQUEST [1234567890]
User message: "Hello"
TraceId from header: abc-123-def-456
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

## Common Issues and Troubleshooting

### Issue 1: Empty Trace Metadata

**Symptom**: Trace appears in TestOps but has no name/metadata

**Cause**: Client didn't flush before HTTP request

**Solution**: Ensure `await testOpsClient.flush()` is called BEFORE `fetch()`

### Issue 2: Generation Not Linked to Trace

**Symptom**: Generation appears but not linked to trace

**Cause**:
- TraceId not sent in header
- TraceId doesn't match
- Trace not flushed before generation created

**Solution**:
1. Check `x-trace-id` header is being sent
2. Verify same traceId on client and server
3. Ensure client flushes before HTTP request

### Issue 3: Trace Not Appearing at All

**Symptom**: Nothing appears in TestOps

**Cause**: Flush never called or failed silently

**Solution**:
1. Check network connectivity to TestOps
2. Verify API keys are correct
3. Add error handling around flush calls
4. Check TestOps logs/status

## Code Changes Summary

### Extension Changes
- Added `@browserstack/ai-sdk` dependency
- Imported AISDK and crypto
- Created testOpsClient instance
- Implemented trace creation with metadata
- Added span creation and management
- **Added flush before HTTP request** (critical)
- Added x-trace-id header to requests
- Added trace update and final flush

### Server Changes
- Created `createTestOpsGeneration` helper function
- Implemented trace ID extraction from headers
- Changed from creating new trace to getting existing trace by ID
- Linked generation to existing trace
- Added proper metadata handling
- Changed port from 3001 to 3003

## Key Takeaways

1. **Always flush before HTTP request** - The trace must exist in TestOps before the server creates a generation
2. **Use headers for traceId** - The `x-trace-id` header pattern is standard and works well
3. **Get trace by ID on server** - Use `testops.trace({ id: traceId })` to reference existing trace, not create new one
4. **Flush at both ends** - Client flushes trace, server flushes generation
5. **Metadata preservation** - All metadata set on client-side trace is preserved when generation is linked

## Next Steps

To reproduce the customer's issue:

1. **Remove the flush before HTTP request** in `extension/src/extension.ts`:
   ```typescript
   // Comment out this line:
   // await testOpsClient.flush();
   ```

2. Run the system and observe:
   - Trace appears with empty metadata
   - Generation may fail to link properly
   - This reproduces the customer's issue

3. **Re-enable the flush** to see the fix:
   ```typescript
   // Uncomment:
   await testOpsClient.flush();
   ```

4. Observe:
   - Trace has full metadata
   - Generation correctly linked
   - Complete trace hierarchy

This demonstrates both the problem and the solution clearly.
