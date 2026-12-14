#!/usr/bin/env node
/**
 * Import Radka's training data to her account using the /api/import endpoint.
 * Usage: TOKEN=your_token node imports/import-radka-data.mjs
 */

import fs from "fs";

const TOKEN = process.env.TOKEN;
if (!TOKEN) {
  console.error("❌ Error: TOKEN environment variable not set");
  console.error("");
  console.error("Get your token:");
  console.error("  1. Open ledger.coachleonidas.com in your coach account");
  console.error("  2. DevTools → Application → Local Storage → token");
  console.error("");
  console.error("Then run:");
  console.error("  TOKEN=your_token node imports/import-radka-data.mjs");
  process.exit(1);
}

const BASE_URL = "https://ledger.coachleonidas.com";

// Load the files
const program = JSON.parse(fs.readFileSync("imports/radka-strength-hypertrophy-program.json", "utf8"));
const logFile = JSON.parse(fs.readFileSync("imports/radka-strength-hypertrophy-log-full.json", "utf8"));
const bodyLogFile = JSON.parse(fs.readFileSync("imports/radka-body-log.json", "utf8"));

console.log("📦 Importing Radka's training data...\n");
console.log("Files:");
console.log(`  ✓ Program: 1 block`);
console.log(`  ✓ Sessions: ${logFile.sessions?.length || 0} sessions`);
console.log(`  ✓ Body entries: ${bodyLogFile.entries?.length || 0} measurements\n`);

try {
  const response = await fetch(`${BASE_URL}/api/import`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      program,
      sessions: logFile.sessions || [],
      bodyLog: bodyLogFile.entries || [],
    }),
  });

  const result = await response.json();

  if (!response.ok) {
    console.error("❌ Import failed:", result.error || "Unknown error");
    process.exit(1);
  }

  console.log("✅ Import successful!\n");
  console.log("Summary:");
  console.log(`  Program: ${result.summary.program}`);
  console.log(`  Sessions: ${result.summary.sessions}`);
  console.log(`  Body entries: ${result.summary.bodyEntries}`);
  console.log(`  Total items: ${result.imported}\n`);
  console.log("Check the Ledger app to see the imported data!");
} catch (error) {
  console.error("❌ Request failed:", error.message);
  process.exit(1);
}
