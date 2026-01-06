# Quick Test Guide - Race Condition Should Now Be Reproducible

## Current Configuration Status

✅ **SDK Auto-Flush DISABLED**
- Location: `extension/node_modules/@browserstack/ai-sdk/dist/index.mjs:1809-1810`
- `flushAt = 999999` (effectively disabled)
- `flushInterval = 999999999` (effectively disabled)

✅ **Manual Flush DISABLED**
- Location: `extension/src/extension.ts:227`
- `ENABLE_FLUSH_BEFORE_REQUEST = false`

✅ **Both Projects Built**
- Extension: ✓
- Server: ✓

## How to Test (2 Methods)

### Method 1: Automated Test (Recommended)

1. **Start the server**:
   ```bash
   cd server
   npm start
   ```

2. **Launch extension** (in VSCode):
   - Press `F5` to start debugging
   - New VSCode window opens

3. **Run the automated test**:
   - Press `Cmd+Shift+P` (Mac) or `Ctrl+Shift+P` (Windows/Linux)
   - Type: "Test Race Condition"
   - Select: "Test Race Condition (Send 20 Rapid Requests)"
   - Click "Yes" to confirm

4. **Check the Debug Console**:
   - Look for trace IDs printed at the end
   - Example output:
     ```
     📊 TRACE IDs FOR TESTOPS VERIFICATION:
        1. abc-123-def-456
        2. ghi-789-jkl-012
        ...
     ```

5. **Verify in TestOps**:
   - Go to: https://observability.browserstack.com/traces
   - Search for each trace ID
   - **EXPECTED**: Most/all traces should have **EMPTY metadata** ❌
   - This proves the race condition!

### Method 2: Manual Single Message Test

1. **Start the server** (same as above)

2. **Launch extension** (same as above)

3. **Open AI Chat**:
   - Press `Cmd+Shift+P`
   - Type: "Open AI Chat"
   - Chat panel opens

4. **Send a single message**:
   - Type anything (e.g., "Hello")
   - Press Enter or click Send

5. **Check Debug Console**:
   - Look for warnings:
     ```
     ⚠️  SKIPPING FLUSH - Reproducing race condition issue!
     ⚠️  Trace is NOT in TestOps yet - server will likely fail to link generation
     ```
   - Note the trace ID in the output

6. **Verify in TestOps**:
   - Search for the trace ID
   - **EXPECTED**: Trace should have **EMPTY metadata** ❌

## What You Should See (Race Condition Reproduced)

### In TestOps UI - BEFORE Fix:

❌ **Empty Trace** (Race condition reproduced):
```
Trace ID: abc-123-def-456
Name: (empty)
Metadata: {}
Input: (empty)
User ID: (empty)
```

### Debug Console Output:
```
⚠️  SKIPPING FLUSH - Reproducing race condition issue!
🌐 Sending HTTP request to server...
✅ HTTP request completed in 45ms
```

## What Happens Behind the Scenes

```
Timeline of Events (Race Condition):
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

T=0ms      Client creates trace with full metadata
           └─ Trace stored in memory (NOT in TestOps yet)
           └─ NO flush (ENABLE_FLUSH_BEFORE_REQUEST = false)
           └─ NO auto-flush (flushAt/flushInterval disabled)

T=1ms      Client sends HTTP request to server
           └─ Header: x-trace-id = "abc-123"

T=50ms     Server receives request
           └─ Extracts traceId from header
           └─ Calls: testops.trace({ id: "abc-123" })
           └─ SDK checks TestOps: Does trace exist?
           └─ NO! ❌ (Client's trace still in memory)
           └─ SDK creates EMPTY placeholder trace
           └─ Server adds generation to empty trace
           └─ Server flushes: await testops.flush()
           └─ TestOps receives: EMPTY trace ❌

T=300ms    Client finishes processing
           └─ Updates trace with completion metadata
           └─ Final flush: await testOpsClient.flush()
           └─ TestOps receives: Full trace updates
           └─ BUT... it's too late! Server already created empty version
```

## Verifying the Fix Works

Once you confirm the race condition is reproducible, test the fix:

1. **Enable the fix**:
   ```typescript
   // In extension/src/extension.ts:227
   const ENABLE_FLUSH_BEFORE_REQUEST = true; // Changed from false
   ```

2. **Rebuild**:
   ```bash
   cd extension
   npm run build
   ```

3. **Run the test again** (Method 1 or 2)

4. **Expected result**:
   - All traces should have **FULL metadata** ✓
   - Proves the fix works!

## Troubleshooting

### Issue: Traces still have full metadata even with ENABLE_FLUSH_BEFORE_REQUEST = false

**Possible Causes**:
1. SDK auto-flush not actually disabled
   - Verify: `extension/node_modules/@browserstack/ai-sdk/dist/index.mjs:1809-1810`
   - Should see: `this.flushAt = 999999;`

2. Extension not rebuilt after SDK changes
   - Solution: `cd extension && npm run build`

3. Using old extension instance
   - Solution: Stop debugging (red square), press F5 again

### Issue: Server connection error

**Solution**:
- Ensure server is running: `cd server && npm start`
- Check port 3003 is not in use
- Check console for "Server running on http://localhost:3003"

## Next Steps

1. ✅ Run the automated test (Method 1)
2. ✅ Verify empty traces in TestOps
3. ✅ Enable the fix (ENABLE_FLUSH_BEFORE_REQUEST = true)
4. ✅ Verify full traces in TestOps
5. ✅ Document findings for customer

The race condition should now be **100% reproducible** because:
- SDK auto-flush is disabled (hardcoded)
- Manual flush before request is disabled
- No safety nets remaining!
