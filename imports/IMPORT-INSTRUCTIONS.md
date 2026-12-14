# Importing Radka's Training Data

Three files are ready to import to Radka's account:

- `radka-strength-hypertrophy-program.json` — 6-week training block
- `radka-strength-hypertrophy-log-full.json` — 36 logged sessions (Dec 6–Jan 16)
- `radka-body-log.json` — 38 body measurements (Oct–Dec)

## Option 1: Import from Node.js (recommended)

**For your own account (athlete):**
```bash
TOKEN=your_token node imports/import-radka-data.mjs
```

**For Radka's account (coach):**
```bash
TOKEN=your_token RADKA_ID=her_client_id node imports/import-radka-data.mjs
```

**How to get your token:**

1. Open [ledger.coachleonidas.com](https://ledger.coachleonidas.com) in your coach account
2. Open DevTools: `F12` or `Cmd+Option+I`
3. Go to **Application** tab → **Local Storage** → `https://ledger.coachleonidas.com`
4. Find the key `token` and copy the full value

**How to get Radka's client ID:**

1. In Ledger, go to **Coach** view
2. Open DevTools → **Network** tab
3. Click on Radka in your clients list
4. Look for any API response that shows her user ID
5. Or check **Application** → **Local Storage** → look for her ID in the data

## Option 2: Import from browser console

Paste this into the browser DevTools console:

```javascript
(async () => {
  const response = await fetch('/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      program: /* paste program JSON here */,
      sessions: /* paste sessions array here */,
      bodyLog: /* paste bodyLog array here */,
    })
  });
  const result = await response.json();
  console.log('Import result:', result);
})();
```

**Steps:**
1. Open each JSON file in a text editor
2. Copy its contents
3. Replace `/* paste ... here */` with the actual JSON
4. Run in console

## Option 3: Use the API directly with curl

```bash
curl -X POST https://ledger.coachleonidas.com/api/import \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d @import-payload.json
```

Create `import-payload.json` with:
```json
{
  "program": { ... },
  "sessions": [ ... ],
  "bodyLog": [ ... ]
}
```

## Verification

After import:
1. Open Ledger app
2. Go to **Coach** → **Radka**
3. Check **Programs** tab — should show "Strength & Hypertrophy Block"
4. Check **Log** tab — should show 36 sessions from Dec 6–Jan 16
5. Check **Body Log** — should show weight and body fat measurements

## Import Details

**What gets imported:**

- **Program**: 6-week training block with 5 sessions/week, 16 exercises
- **Sessions**: 36 complete logged sessions with actual sets, reps, weights
- **Body**: 38 entries with weight (kg) and body fat %, plus calorie notes

**Rate limit:** 50 imports per hour per coach account

**Data validation:**
- All entries must have an `id` field
- Files larger than 900KB are rejected
- Invalid JSON is skipped
- Duplicate IDs update existing entries
