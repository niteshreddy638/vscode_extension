# Quick Evidence Checklist - Root Cause Validation

## 🎯 The Claim
**Root Cause**: Server calling `testops.trace({ id: traceId })` creates an EMPTY trace in its buffer when the extension's trace hasn't been flushed yet.

**Result**: Backend receives 2 traces with same ID → data corruption/loss

---

## 🔍 Evidence to Look For

### 1️⃣ Extension Logs - Trace Created But NOT Flushed
```
❌ [REPRODUCING BUG] SKIPPING FLUSH!
❌ [CRITICAL] Trace is ONLY in local buffer, NOT in backend!
❌ [RACE CONDITION] Server will NOT find this trace!
```
**✅ Proves**: Extension's trace exists locally but backend doesn't have it yet

---

### 2️⃣ Server Logs - Empty Trace Creation
```
🔍 [ROOT CAUSE ANALYSIS] What just happened?
   1. SDK called trace({ id: 'xyz-789-abc' })
   2. SDK checked if trace exists in BACKEND
   3. If NOT found → SDK created NEW trace in LOCAL BUFFER
   4. This NEW trace has ONLY id='xyz-789-abc', NO metadata!

❌ [HYPOTHESIS] If extension hasn't flushed yet, we just created EMPTY trace!
```
**✅ Proves**: Server created a NEW trace (not found in backend)

---

### 3️⃣ SDK Debug Logs - Queue Size Changes
```
[ai-sdk][DEBUG] setPersistedProperty: queue { type: 'Array', size: 1 }  ← Empty trace
[ai-sdk][DEBUG] setPersistedProperty: queue { type: 'Array', size: 2 }  ← + Generation
```
**✅ Proves**: Server buffer has 2 items (trace + generation)

---

### 4️⃣ Server Buffer State Log
```
🔍 [BUFFER STATE] Server SDK buffer now contains:
   - 1 trace (possibly EMPTY if extension didn't flush)
   - 1 generation
   - Total: 2 items waiting to be flushed
```
**✅ Proves**: Server is about to send 2 items (empty trace + generation)

---

### 5️⃣ Two Separate Network Requests
```
Server flush:
[ai-sdk][DEBUG] fetch: POST https://evals-ingestion.browserstack.com/api/public/ingestion (body: ~1000)
📤 [NETWORK] Server sent its traces to backend

[10 seconds later]

Extension flush:
[ai-sdk][DEBUG] fetch: POST https://evals-ingestion.browserstack.com/api/public/ingestion (body: ~1200)
📤 [NETWORK] Extension's trace sent to backend
```
**✅ Proves**: Same trace ID sent twice at different times with different sizes

---

### 6️⃣ Timing Analysis
```
🔍 [TIMING ANALYSIS] Trace created 10500ms ago
🔍 [TIMING ANALYSIS] Server received HTTP request 10400ms ago
❌ [CRITICAL] If server already flushed, backend has 2 traces with same ID!
```
**✅ Proves**: Race condition - server flushed before extension

---

## 📸 Platform Evidence

### What to Check in TestOps Platform
1. Find the trace by ID (shown in logs)
2. Check these fields:

#### If Bug is Present (Empty Trace Wins):
- ❌ Input: `null` or missing
- ❌ Output: `null` or missing  
- ❌ Metadata: `{}` or missing sessionId/group_id
- ❌ User ID: `null`

#### Or Partial Data:
- ✅ Metadata exists
- ❌ Generation/output missing
- ❌ No token usage

---

## ✅ Validation Checklist

To **prove** the root cause, you need to see **ALL** of these:

- [ ] Extension log shows: "SKIPPING FLUSH"
- [ ] Server log shows: "SDK created NEW trace in LOCAL BUFFER"
- [ ] SDK debug shows: queue size 0 → 1 → 2
- [ ] Server log shows: "buffer now contains: 2 items"
- [ ] Two separate POST requests (different sizes, ~10s apart)
- [ ] Platform shows trace with missing/corrupted data

**If all checkboxes are checked → Root cause is CONFIRMED ✅**

---

## 🚫 Counter-Evidence (Would DISPROVE the claim)

If you see ANY of these, the root cause is WRONG:

- ❌ Server queue stays at size 1 (only generation, no trace)
- ❌ Only ONE POST request to backend
- ❌ Platform shows complete trace with all data
- ❌ Extension flush happens BEFORE server receives request
- ❌ Server log shows "trace already exists in backend"

---

## 🎯 The Smoking Gun

**The single most important log line:**

```
[ai-sdk][DEBUG] setPersistedProperty: queue { type: 'Array', size: 2 }
```

Followed by:

```
[ai-sdk][DEBUG] fetch: POST .../ingestion (body: ~1000)  ← Server flush
[10 seconds later]
[ai-sdk][DEBUG] fetch: POST .../ingestion (body: ~1200)  ← Extension flush
```

**This proves**: Server sent 2 items (empty trace + generation) BEFORE extension sent its full trace.

---

## 📋 Quick Test Results Form

After running the test, fill this out:

```
Test Run: [Date/Time]
Trace ID: [from logs]

Extension Logs:
- [ ] Shows "SKIPPING FLUSH"
- [ ] Shows trace created at: [timestamp]
- [ ] Shows HTTP sent at: [timestamp]
- [ ] Shows final flush at: [timestamp]

Server Logs:
- [ ] Shows "SDK created NEW trace"
- [ ] Shows queue size = 2
- [ ] Shows flush at: [timestamp]

SDK Debug Logs:
- [ ] First POST: [size] bytes at [timestamp]
- [ ] Second POST: [size] bytes at [timestamp]
- [ ] Time difference: [X] seconds

Platform:
- Input: [present/missing/null]
- Output: [present/missing/null]
- Metadata: [complete/partial/missing]
- Screenshot: [attached/link]

Root Cause VALIDATED: YES / NO / PARTIAL
Notes: [any observations]
```

---

## 🔧 Next Action Based on Results

### If VALIDATED (all evidence matches):
1. ✅ Root cause is confirmed
2. Apply fix: Either flush before HTTP OR use generation({ traceId })
3. Retest and verify platform shows complete data

### If NOT VALIDATED (evidence doesn't match):
1. ❌ Root cause is wrong
2. Analyze what's different in the logs
3. Form new hypothesis
4. Add more targeted logging

---

**Now run the test and compare your results against this checklist!**
