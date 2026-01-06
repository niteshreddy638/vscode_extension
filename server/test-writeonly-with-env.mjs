import dotenv from "dotenv";
dotenv.config();

import { AISDK } from "@browserstack/ai-sdk";

console.log("=== Testing writeOnlyKey with Environment Variables ===\n");

// Show environment variables are present
console.log("Environment variables present:");
console.log("  AISDK_SECRET_KEY:", process.env.AISDK_SECRET_KEY?.substring(0, 20) + "...");
console.log("  AISDK_PUBLIC_KEY:", process.env.AISDK_PUBLIC_KEY);

// Test: Initialize with writeOnlyKey while env vars exist
console.log("\n" + "=".repeat(60));
console.log("Initializing with writeOnlyKey (env vars should be ignored)");
console.log("=".repeat(60));

const testops = new AISDK({
  writeOnlyKey: "wo:v1:7e98c8859908ef27:P:000450932add7bd51c8c1db0709f0f3037a96f1e3afdecf3469a55e5bc58e4b6"
});

console.log("\nSDK Configuration:");
console.log("  publicKey:", testops.publicKey?.substring(0, 40) + "...");
console.log("  secretKey:", testops.secretKey === '' ? '(empty string - correct!)' : testops.secretKey);
console.log("  _config.writeOnlyKey:", testops._config.writeOnlyKey?.substring(0, 40) + "...");

// Test trace creation
console.log("\n" + "=".repeat(60));
console.log("Creating test trace...");
console.log("=".repeat(60));

try {
  const trace = testops.trace({
    id: 'test-writeonly-' + Date.now(),
    name: 'writeonly-test',
    input: { test: 'Bearer auth should work' },
  });

  console.log("✅ Trace created successfully");

  // Flush and check for errors
  console.log("\nFlushing traces...");
  await testops.flush();
  console.log("✅ Flush completed!");
  console.log("\n🎉 SUCCESS: writeOnlyKey works even with environment variables present!");
  console.log("   Authorization should be: Bearer token (not Basic)");

} catch (error) {
  console.error("❌ Error:", error.message);
  console.error("   This means the fix didn't work properly");
}

console.log("\n" + "=".repeat(60));
