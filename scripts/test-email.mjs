import { emailKey } from "../worker/email.ts";
const eq = (a, b) => { if (a !== b) { console.error(`FAIL: ${a} !== ${b}`); process.exit(1); } };
eq(emailKey("Ab@Gmail.com"), "ab@gmail.com");
eq(emailKey("a.b@gmail.com"), "ab@gmail.com");
eq(emailKey("a.b+gym@googlemail.com"), "ab@gmail.com");
eq(emailKey("  A.B+x@GMAIL.com "), "ab@gmail.com");
eq(emailKey("a.b@example.com"), "a.b@example.com"); // other providers keep their dots
eq(emailKey("a+x@example.com"), "a+x@example.com");
eq(emailKey("a.b@gmail.com.evil.io"), "a.b@gmail.com.evil.io");
eq(emailKey("nobody"), "nobody");
console.log("email key tests passed");
