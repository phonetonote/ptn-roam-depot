import { test } from "node:test";
import assert from "node:assert/strict";
import { toRoamDate } from "./reduce-messages.ts";

// Local-time constructor, so these hold in any time zone.
const day = (d: number, month = 0, year = 2026) => toRoamDate(new Date(year, month, d));

test("1st, 2nd, 3rd, 4th", () => {
  assert.equal(day(1), "January 1st, 2026");
  assert.equal(day(2), "January 2nd, 2026");
  assert.equal(day(3), "January 3rd, 2026");
  assert.equal(day(4), "January 4th, 2026");
});

test("11th, 12th, 13th", () => {
  assert.equal(day(11), "January 11th, 2026");
  assert.equal(day(12), "January 12th, 2026");
  assert.equal(day(13), "January 13th, 2026");
});

test("21st, 22nd, 23rd, 31st", () => {
  assert.equal(day(21), "January 21st, 2026");
  assert.equal(day(22), "January 22nd, 2026");
  assert.equal(day(23), "January 23rd, 2026");
  assert.equal(day(31), "January 31st, 2026");
});

test("month names and leap day", () => {
  assert.equal(day(29, 1, 2024), "February 29th, 2024");
  assert.equal(day(25, 11, 2026), "December 25th, 2026");
});

test("an invalid date is empty", () => {
  assert.equal(toRoamDate(new Date("not a date")), "");
});
