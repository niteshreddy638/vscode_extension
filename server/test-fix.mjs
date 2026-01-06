import dotenv from "dotenv";
dotenv.config();

import { AISDK } from "@browserstack/ai-sdk";

console.log("=== Testing Fixed Authentication ===\n");

// Test with matched publicKey + secretKey from environment
console.log("Using publicKey + secretKey from environment:");
console.log("  AISDK_PUBLIC_KEY:", process.env.AISDK_PUBLIC_KEY);
console.log("  AISDK_SECRET_KEY:", process.env.AISDK_SECRET_KEY?.substring(0, 20) + "...");

const testops = new AISDK({
  publicKey: process.env.AISDK_PUBLIC_KEY,
  secretKey: process.env.AISDK_SECRET_KEY,
});

console.log("\nSDK Configuration:");
console.log("  publicKey:", testops.publicKey);
console.log("  secretKey:", testops.secretKey?.substring(0, 20) + "...");
console.log("  enabled:", testops.enabled);
console.log("  baseUrl:", testops.baseUrl);

// Create a test trace
console.log("\n" + "=".repeat(50));
console.log("Creating test trace...");

try {
  const trace = testops.trace({
    id: 'test-trace-' + Date.now(),
    name: 'auth-fix-test',
    input: { test: 'verifying matched credentials' },
  });

  console.log("✅ Trace created");

  // Add a generation
  const generation = trace.generation({
    name: 'test-generation',
    model: 'test-model',
    input: { prompt: 'test' },
    output: { response: 'test response' },
  });

  console.log("✅ Generation added");

  // Flush and check for errors
  console.log("\nFlushing traces...");
  await testops.flush();
  console.log("✅ Flush completed successfully!");
  console.log("\n🎉 Authentication is working correctly!");

} catch (error) {
  console.error("❌ Error:", error.message);
}

console.log("=".repeat(50));
