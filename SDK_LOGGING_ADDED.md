# SDK Internal Logging - Complete Flow Visibility

## What I've Done

I've added **extensive debug logging** directly into the BrowserStack AI SDK source code to trace exactly what's happening internally. The logs will show you the complete journey of a trace from creation to TestOps.

## Logging Added to These SDK Functions:

### 1. **traceStateless()** - Trace Creation
Location: `extension/node_modules/@browserstack/ai-sdk/dist/index.mjs:1886-1902`

Logs when a trace is created:
```
🔍 [SDK INTERNAL] traceStateless() called
   - Trace ID: abc-123-def-456
   - ID was provided? YES/NO
   - Trace name: "User Chat Request - Hello"
   - Has metadata? YES
   - Metadata keys: ['sessionId', 'group_id', ...]
   - Has input? YES
   - Enqueueing to memory queue...
   ✅ Trace enqueued in memory (NOT sent to TestOps yet)
```

### 2. **processEnqueueEvent()** - Queue Management
Location: `extension/node_modules/@browserstack/ai-sdk/dist/index.mjs:2227-2263`

Logs when items are added to queue and checks for auto-flush:
```
   📦 [SDK QUEUE] Adding event to queue
      - Event type: trace-create
      - Queue size before: 0
      - Queue size after: 1
      - flushAt threshold: 999999
      - flushInterval: 999999999ms
      ✅ No auto-flush yet (queue: 1 < flushAt: 999999)
      ⏱️  Starting flush interval timer (will auto-flush in 999999999 ms)
```

**If auto-flush triggers** (shouldn't happen with our settings):
```
      ⚡ AUTO-FLUSH TRIGGERED! Queue size (15) >= flushAt (15)
      🚨 [RACE CONDITION!] This auto-flush may send trace before client wants!
```

OR for time-based:
```
      ⚡ TIME-BASED AUTO-FLUSH TRIGGERED! (flushInterval reached)
      🚨 [RACE CONDITION!] This auto-flush may send trace before client wants!
```

### 3. **flush()** - Sending to TestOps
Location: `extension/node_modules/@browserstack/ai-sdk/dist/index.mjs:2565-2614`

Logs when traces are actually sent to TestOps:
```
🚀 [SDK FLUSH] flush() called
   - Checking queue...
   - Queue size: 3
   📤 Flushing 3 items to TestOps...
   - Item types: trace-create, span-create, generation-create
   - Trace IDs being flushed: abc-123, def-456, ghi-789
   - Processed items: 3
   - Remaining in queue: 0
   ✅ Flush SUCCESS - Items sent to TestOps
   🏁 Flush complete
```

**If queue is empty**:
```
   ⚠️  Queue is EMPTY - nothing to flush
   ✅ Flush complete (no-op)
```

## How to Test Now

### Step 1: Start the Server
```bash
cd server
npm start
```

### Step 2: Launch Extension (Press F5 in VSCode)

### Step 3: Open AI Chat
- Press `Cmd+Shift+P`
- Type: "Open AI Chat"
- Send a message: "test"

### Step 4: Check Debug Console

You should see output like this:

```
=== CLIENT SIDE (Extension) ===

🔵 [TIMING] Creating trace with ID: abc-123-def-456
🔵 [TIMING] Task ID: xyz-789

🔍 [SDK INTERNAL] traceStateless() called
   - Trace ID: abc-123-def-456
   - ID was provided? YES (reusing existing)
   - Trace name: User Chat Request - test
   - Has metadata? YES
   - Metadata keys: ['sessionId', 'group_id', 'timestampStart', 'status', 'feedbackType']
   - Has input? YES
   - Enqueueing to memory queue...

   📦 [SDK QUEUE] Adding event to queue
      - Event type: trace-create
      - Queue size before: 0
      - Queue size after: 1
      - flushAt threshold: 999999
      - flushInterval: 999999999ms
      ✅ No auto-flush yet (queue: 1 < flushAt: 999999)

   ✅ Trace enqueued in memory (NOT sent to TestOps yet)

⚠️  SKIPPING FLUSH - Reproducing race condition issue!
⚠️  Trace is NOT in TestOps yet - server will likely fail to link generation

🌐 Sending HTTP request to server...

=== SERVER SIDE ===

📨 NEW CHAT REQUEST
TraceId from header: abc-123-def-456

🔍 [SDK INTERNAL] traceStateless() called
   - Trace ID: abc-123-def-456
   - ID was provided? YES (reusing existing)  ← Server tries to get existing trace
   - Trace name: (no name)  ← Empty because trace doesn't exist in TestOps yet!
   - Has metadata? NO  ← No metadata!
   - Has input? NO  ← No input!
   ✅ Trace enqueued in memory (NOT sent to TestOps yet)

...server creates generation and flushes...

🚀 [SDK FLUSH] flush() called
   - Queue size: 2
   📤 Flushing 2 items to TestOps...
   - Item types: trace-create, generation-create
   - Trace IDs being flushed: abc-123-def-456
   ✅ Flush SUCCESS - Items sent to TestOps

=== BACK TO CLIENT ===

✅ HTTP request completed in 850ms

🚀 [SDK FLUSH] flush() called  ← Client flushes AFTER server (too late!)
   - Queue size: 3
   📤 Flushing 3 items to TestOps...
   - Item types: trace-create, span-create, span-update
   - Trace IDs being flushed: abc-123-def-456
   ✅ Flush SUCCESS - Items sent to TestOps
```

## What to Look For

### Evidence of Race Condition:

1. **Client creates trace** with full metadata
2. **Client does NOT flush** (see warning message)
3. **Server receives request** and tries to get trace by ID
4. **Server's trace creation** shows:
   - `Trace name: (no name)` or generic name
   - `Has metadata? NO`
   - `Has input? NO`
5. **Server flushes FIRST** (empty trace sent to TestOps)
6. **Client flushes SECOND** (full trace sent, but too late - server already created empty version)

### Evidence Auto-Flush is Disabled:

- You should see: `flushAt threshold: 999999`
- You should see: `flushInterval: 999999999ms`
- You should see: `✅ No auto-flush yet`
- You should NEVER see: `⚡ AUTO-FLUSH TRIGGERED!`

## Next Step

Please run this test and **copy the ENTIRE debug console output** and share it with me. This will show us:

1. Whether auto-flush is truly disabled
2. The exact timing of events
3. What trace data the server sees
4. Proof of the race condition

This detailed logging will definitively show whether the race condition is happening and where exactly the issue occurs!
