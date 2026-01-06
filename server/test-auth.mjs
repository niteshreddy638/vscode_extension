import { AISDK } from "@browserstack/ai-sdk";

console.log("=== Testing AISDK Authentication ===\n");

// Test 1: Initialize with writeOnlyKey (your current setup)
console.log("Test 1: Initialize with writeOnlyKey");
console.log("-".repeat(50));

const testops = new AISDK({
  writeOnlyKey: "wo:v1:7e98c8859908ef27:P:000450932add7bd51c8c1db0709f0f3037a96f1e3afdecf3469a55e5bc58e4b6"
});

console.log("Config details:");
console.log("  publicKey:", testops.publicKey);
console.log("  secretKey:", testops.secretKey);
console.log("  enabled:", testops.enabled);
console.log("  baseUrl:", testops.baseUrl);

// Show what authorization header is generated
const emptyString = '';
const testPublicKey = testops.publicKey || '';
const testSecretKey = testops.secretKey || '';

console.log("\nAuthorization header will be generated with:");
console.log("  publicKey param:", testPublicKey.substring(0, 30) + "...");
console.log("  secretKey param:", testSecretKey === '' ? '(empty string)' : testSecretKey);

// Simulate what constructAuthorizationHeader does
if (testSecretKey === undefined) {
  console.log("\nAuth type: Bearer token");
  console.log("  Header: Authorization: Bearer " + testPublicKey.substring(0, 30) + "...");
} else {
  console.log("\nAuth type: Basic authentication");
  const credentials = testPublicKey + ":" + testSecretKey;
  const encodedCredentials = Buffer.from(credentials).toString("base64");
  console.log("  Credentials format: publicKey:secretKey");
  console.log("  Base64 encoded:", encodedCredentials.substring(0, 50) + "...");
  console.log("  Header: Authorization: Basic " + encodedCredentials.substring(0, 50) + "...");
}

// Test 2: Try to create a trace
console.log("\n" + "=".repeat(50));
console.log("\nTest 2: Creating a test trace");
console.log("-".repeat(50));

try {
  const trace = testops.trace({
    id: 'test-trace-' + Date.now(),
    name: 'auth-test',
    input: { test: 'checking authentication' },
  });

  console.log("✅ Trace created successfully");
  console.log("  Trace ID:", trace.id);

  // Try to flush
  console.log("\nAttempting to flush traces...");
  await testops.flush();
  console.log("✅ Flush completed - Authentication appears to be working!");

} catch (error) {
  console.error("❌ Error creating trace or flushing:");
  console.error("  Error message:", error.message);
  console.error("  This suggests authentication may not be working correctly");
}

console.log("\n" + "=".repeat(50));
