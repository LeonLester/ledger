#!/usr/bin/env node
/**
 * Import Radka's training data using the /api/import endpoint.
 * Usage:
 *   TOKEN=your_token RADKA_ID=her_id node imports/import-radka-data.mjs
 */

import fs from "fs";

const TOKEN = process.env.TOKEN;
const RADKA_ID = process.env.RADKA_ID;

if (!TOKEN) {
  console.error("❌ Error: TOKEN environment variable not set");
  console.error("");
  console.error("Get your token:");
  console.error("  1. Open ledger.coachleonidas.com in your coach account");
  console.error("  2. DevTools → Application → Local Storage → token");
  console.error("");
  console.error("Get Radka's client ID:");
  console.error("  1. Open ledger.coachleonidas.com → Coach view");
  console.error("  2. Click on Radka's name in clients list");
  console.error("  3. Check DevTools → Network tab → any request → see user_id in response");
  console.error("  Or check localStorage → 'users' key for her ID");
  console.error("");
  console.error("Then run:");
  console.error("  TOKEN=your_token RADKA_ID=her_id node imports/import-radka-data.mjs");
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
if (RADKA_ID) {
  console.log(`  📌 Importing to client: ${RADKA_ID}\n`);
}

try {
  const payload = {
    program,
    sessions: logFile.sessions || [],
    bodyLog: bodyLogFile.entries || [],
  };
  if (RADKA_ID) {
    payload.clientId = RADKA_ID;
  }

  const response = await fetch(`${BASE_URL}/api/import`, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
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
