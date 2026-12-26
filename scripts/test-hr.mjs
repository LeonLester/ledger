import { parseHeartRate, summarize } from "../src/lib/hr.ts";
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("FAIL", m); } else console.log("ok  ", m); };
const u8 = (a) => Uint8Array.from(a);
ok(parseHeartRate(u8([0x00, 72]))?.bpm === 72, "8 bit bpm");
ok(parseHeartRate(u8([0x01, 0x2c, 0x01]))?.bpm === 300, "16 bit bpm");
ok(parseHeartRate(u8([0x06, 80]))?.contact === true, "contact detected");
ok(parseHeartRate(u8([0x04, 80]))?.contact === false, "contact lost");
ok(parseHeartRate(u8([0x00, 80]))?.contact === null, "contact not reported");
const rr = parseHeartRate(u8([0x10, 60, 0x00, 0x04]));
ok(rr?.rr.length === 1 && rr.rr[0] === 1000, "RR interval 1024/1024 s = 1000 ms");
ok(parseHeartRate(u8([0x18, 60, 5, 0, 0x00, 0x04]))?.rr[0] === 1000, "energy field skipped before RR");
ok(parseHeartRate(u8([0x01, 10])) === null && parseHeartRate(u8([0])) === null, "short frames rejected");
const s = summarize([0, 100, 120, 140, 250]);
ok(s && s.avg === 120 && s.max === 140, "summary ignores dropouts and impossible values");
ok(summarize([0, 0]) === null, "no valid samples");
if (fails) { console.log(fails, "failed"); process.exit(1); }
