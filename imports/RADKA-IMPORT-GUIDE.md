# Radka's Training Data Import Guide

Your historical training data is ready to import to Ledger. This includes:

✅ **Strength & Hypertrophy Block** (6 weeks)
- Program: 5 sessions/week, 16 exercises
- 36 logged sessions with actual sets, reps, weights
- Dates: Dec 6, 2026 → Jan 16, 2027

✅ **Body Measurements** (38 entries)
- Weight (kg) and body fat %
- Calorie tracking notes
- Oct 9 → Dec 14, 2026

---

## Import Steps

### Step 1: Get Your Auth Token

1. Open [ledger.coachleonidas.com](https://ledger.coachleonidas.com) (logged in as your coach account)
2. Open DevTools: `F12` or `Cmd+Option+I`
3. Go to **Application** tab → **Local Storage** → `https://ledger.coachleonidas.com`
4. Find the key `token` 
5. Copy the full value (long string starting with `eyJ...`)

### Step 2: Import the Data

**Using Node.js (easiest):**

```bash
TOKEN=your_token_here node import-radka-data.mjs
```

Replace `your_token_here` with the token you copied.

**Using curl:**

```bash
curl -X POST https://ledger.coachleonidas.com/api/import \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "program": {...},
    "sessions": [...],
    "bodyLog": [...]
  }'
```

**From browser console:**

Paste this into DevTools console:

```javascript
(async () => {
  const response = await fetch('/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      program: { /* program JSON */ },
      sessions: [ /* sessions array */ ],
      bodyLog: [ /* body entries */ ]
    })
  });
  console.log(await response.json());
})();
```

---

## Verify Import

After importing, check Ledger:

1. **Programs** tab → should see "Strength & Hypertrophy Block"
2. **Log** tab → should show 36 sessions from Dec 6–Jan 16
3. **Body Progress** tab → should show weight/body fat measurements

---

## Files Included

- `radka-strength-hypertrophy-program.json` — Your 6-week training plan
- `radka-strength-hypertrophy-log-full.json` — All 36 logged sessions
- `radka-body-log.json` — 38 body measurements
- `import-radka-data.mjs` — Import script
- `IMPORT-INSTRUCTIONS.md` — Detailed import docs

---

## Questions?

If the import fails:
- Check your token is correct (copy-paste from Local Storage)
- Make sure you're on the coach account that owns Ledger
- Verify the JSON files are intact (check file sizes above)
- Try the curl command to see the exact error

---

**Ready? Run:**
```bash
TOKEN=your_token node import-radka-data.mjs
```
