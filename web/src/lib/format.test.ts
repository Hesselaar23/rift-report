import { test } from "node:test";
import assert from "node:assert/strict";

test("fmtDate shows the calendar date from the data, even west of UTC (review #3)", async () => {
  process.env.TZ = "America/Los_Angeles";
  const { fmtDate } = await import("./format.ts");
  const s = fmtDate("2026-06-04");
  assert.match(s, /\b4\b/, s);
  assert.doesNotMatch(s, /\b3\b/, s);
  assert.equal(fmtDate(null), "Date unknown");
});

test("fmtDateRange: one month, two months, two years, one day", async () => {
  const { fmtDateRange } = await import("./format.ts");
  assert.match(fmtDateRange("2027-02-12", "2027-02-14"), /12.*14.*2027/);
  assert.doesNotMatch(fmtDateRange("2027-02-12", "2027-02-14"), /11|13/);
  const two = fmtDateRange("2027-02-26", "2027-03-01");
  assert.match(two, /26.*–.*1, 2027$/, two);
  assert.equal((fmtDateRange("2027-12-30", "2028-01-01").match(/202\d/g) ?? []).length, 2);
  assert.doesNotMatch(fmtDateRange("2027-03-05", "2027-03-05"), /–/);
});

test("countdown: days, then weeks, then months", async () => {
  const { countdown } = await import("./format.ts");
  assert.equal(countdown("2027-02-05", "2027-02-05"), "Today");
  assert.equal(countdown("2027-02-06", "2027-02-05"), "Tomorrow");
  assert.equal(countdown("2027-02-10", "2027-02-05"), "In 5 days");
  assert.equal(countdown("2027-02-05", "2026-12-17"), "In 7 weeks");
  assert.equal(countdown("2027-06-11", "2026-12-17"), "In 6 months");
});
