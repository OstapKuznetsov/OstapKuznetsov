import { describe, it, expect } from "vitest";
import { localParts, dueActions, validateEntry, type Entry } from "../src/schedule";

const TZ = "Europe/Warsaw";
const entry = (o: Partial<Entry> = {}): Entry => ({
  id: "e1", days: [0, 1, 2, 3, 4, 5, 6], time: "07:30",
  action: { on: true, temp: 22 }, enabled: true, ...o,
});
const range = { min: 5, max: 30 };

describe("localParts", () => {
  it("winter UTC+1", () => {
    const p = localParts(Date.UTC(2026, 11, 8, 6, 30), TZ);
    expect(p).toEqual({ day: 2, time: "07:30", key: "2026-12-08 07:30" });
  });
  it("summer UTC+2", () => {
    const p = localParts(Date.UTC(2026, 6, 1, 5, 30), TZ);
    expect(p).toEqual({ day: 3, time: "07:30", key: "2026-07-01 07:30" });
  });
  it("DST change 2026-03-29 CET->CEST", () => {
    expect(localParts(Date.UTC(2026, 2, 29, 0, 59), TZ).time).toBe("01:59");
    expect(localParts(Date.UTC(2026, 2, 29, 1, 0), TZ).time).toBe("03:00");
    expect(localParts(Date.UTC(2026, 2, 29, 1, 30), TZ).time).toBe("03:30");
  });
  it("midnight is 00, not 24", () => {
    const p = localParts(Date.UTC(2026, 11, 7, 23, 0), TZ);
    expect(p.time).toBe("00:00");
    expect(p.key).toBe("2026-12-08 00:00");
    expect(p.day).toBe(2);
  });
});

describe("dueActions", () => {
  const at = Date.UTC(2026, 11, 8, 6, 30); // Tue 07:30 Warsaw
  it("fires at its minute on listed weekday", () => {
    const r = dueActions(at, TZ, [entry({ days: [2] })], null, {});
    expect(r.actions).toEqual([{ id: "e1", on: true, temp: 22 }]);
    expect(r.timerFired).toBe(false);
  });
  it("does not fire on other weekday or other minute", () => {
    expect(dueActions(at, TZ, [entry({ days: [1, 3] })], null, {}).actions).toEqual([]);
    expect(dueActions(at + 60000, TZ, [entry()], null, {}).actions).toEqual([]);
  });
  it("not twice with same lastRun key", () => {
    const r = dueActions(at, TZ, [entry()], null, { e1: "2026-12-08 07:30" });
    expect(r.actions).toEqual([]);
  });
  it("disabled never fires", () => {
    expect(dueActions(at, TZ, [entry({ enabled: false })], null, {}).actions).toEqual([]);
  });
  it("omits temp when absent", () => {
    const r = dueActions(at, TZ, [entry({ action: { on: false } })], null, {});
    expect(r.actions).toEqual([{ id: "e1", on: false }]);
  });
  it("summer local time", () => {
    const s = Date.UTC(2026, 6, 1, 5, 30);
    expect(dueActions(s, TZ, [entry()], null, {}).actions).toHaveLength(1);
    expect(dueActions(Date.UTC(2026, 6, 1, 6, 30), TZ, [entry()], null, {}).actions).toHaveLength(0);
  });
  it("across DST change day", () => {
    const e = entry({ time: "03:30" });
    expect(dueActions(Date.UTC(2026, 2, 29, 1, 30), TZ, [e], null, {}).actions).toHaveLength(1);
    expect(dueActions(Date.UTC(2026, 2, 29, 2, 30), TZ, [e], null, {}).actions).toHaveLength(0);
  });
  it("timer fires when overdue, not before", () => {
    const timer = { at, action: { on: false } };
    expect(dueActions(at - 1, TZ, [], timer, {}).timerFired).toBe(false);
    expect(dueActions(at, TZ, [], timer, {}).timerFired).toBe(true);
    expect(dueActions(at + 5000, TZ, [], timer, {}).timerFired).toBe(true);
    expect(dueActions(at, TZ, [], null, {}).timerFired).toBe(false);
  });
});

describe("validateEntry", () => {
  const good = { id: "a", days: [1, 2], time: "06:05", action: { on: true, temp: 20 }, enabled: true };
  it("accepts and normalizes", () => {
    expect(validateEntry(good, range)).toEqual(good);
    const noTemp = validateEntry({ ...good, action: { on: false } }, range);
    expect(noTemp.action).toEqual({ on: false });
  });
  it("rejects bad time", () => {
    expect(() => validateEntry({ ...good, time: "25:00" }, range)).toThrow();
    expect(() => validateEntry({ ...good, time: "7:30" }, range)).toThrow();
  });
  it("rejects bad days", () => {
    expect(() => validateEntry({ ...good, days: [] }, range)).toThrow();
    expect(() => validateEntry({ ...good, days: [7] }, range)).toThrow();
    expect(() => validateEntry({ ...good, days: [1.5] }, range)).toThrow();
  });
  it("rejects bad temp", () => {
    expect(() => validateEntry({ ...good, action: { on: true, temp: "abc" } }, range)).toThrow();
    expect(() => validateEntry({ ...good, action: { on: true, temp: "20" } }, range)).toThrow();
    expect(() => validateEntry({ ...good, action: { on: true, temp: 99 } }, range)).toThrow();
    expect(() => validateEntry({ ...good, action: { on: true, temp: NaN } }, range)).toThrow();
  });
  it("rejects bad id/enabled/action/non-object", () => {
    expect(() => validateEntry({ ...good, id: "" }, range)).toThrow();
    expect(() => validateEntry({ ...good, enabled: "yes" }, range)).toThrow();
    expect(() => validateEntry({ ...good, action: { on: "1" } }, range)).toThrow();
    expect(() => validateEntry(null, range)).toThrow();
  });
});
