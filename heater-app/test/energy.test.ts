import { describe, expect, it } from "vitest";
import { addHeatingSample, pruneOld, summarize, type EnergyData } from "../src/energy";

const TZ = "Europe/Warsaw";
const NOW = Date.UTC(2026, 11, 8, 10, 30); // 2026-12-08 11:30 Warsaw (CET)

describe("addHeatingSample", () => {
  it("adds minutes to the right date and hour without mutating the input", () => {
    const a: EnergyData = {};
    const b = addHeatingSample(a, "2026-12-08", 7, 5);
    expect(a).toEqual({});
    expect(b["2026-12-08"][7]).toBe(5);
    expect(b["2026-12-08"]).toHaveLength(24);
    expect(addHeatingSample(b, "2026-12-08", 7, 5)["2026-12-08"][7]).toBe(10);
  });
});

describe("pruneOld", () => {
  it("drops days older than the keep window", () => {
    const d: EnergyData = { "2026-01-01": Array(24).fill(1), "2026-12-07": Array(24).fill(1) };
    expect(Object.keys(pruneOld(d, NOW, TZ, 120))).toEqual(["2026-12-07"]);
  });
});

describe("summarize", () => {
  const day = (h: number[]) => { const a = Array(24).fill(0); for (const x of h) a[x] = 60; return a; };
  const data: EnergyData = {
    "2026-12-08": day([6, 7]),        // today: 120 min
    "2026-12-07": day([20]),          // yesterday: 60 min
    "2026-12-01": day([5, 6, 7, 8]),  // earlier this month: 240 min
    "2026-11-30": day([1]),           // previous month: must not count in month
  };
  it("computes today, month, 7 days and per-hour rate from minutes, watts and tariff", () => {
    const s = summarize(data, NOW, TZ, 600, 1.2);
    expect(s.perHour).toBeCloseTo(0.72, 5);          // 0.6 kW * 1.2
    expect(s.today.minutes).toBe(120);
    expect(s.today.kwh).toBeCloseTo(1.2, 5);          // 2 h * 0.6 kW
    expect(s.today.cost).toBeCloseTo(1.44, 5);
    expect(s.month.minutes).toBe(120 + 60 + 240);
    expect(s.month.kwh).toBeCloseTo(4.2, 5);
    expect(s.month.cost).toBeCloseTo(5.04, 5);
    expect(s.days).toHaveLength(7);
    expect(s.days[0].date).toBe("2026-12-08");        // newest first
    expect(s.days[1]).toMatchObject({ date: "2026-12-07", minutes: 60 });
    expect(s.days[6].date).toBe("2026-12-02");
    expect(s.days[2].minutes).toBe(0);                // missing day = zeros
  });
  it("tariff null -> costs null, kWh still computed", () => {
    const s = summarize(data, NOW, TZ, 600, null);
    expect(s.perHour).toBeNull();
    expect(s.today.cost).toBeNull();
    expect(s.month.cost).toBeNull();
    expect(s.today.kwh).toBeCloseTo(1.2, 5);
  });
  it("uses Warsaw local date, not UTC (23:30 UTC on Dec 7 is already Dec 8 locally)", () => {
    const late = Date.UTC(2026, 11, 7, 23, 30);
    expect(summarize({ "2026-12-08": day([0]) }, late, TZ, 600, 1).today.minutes).toBe(60);
  });
  it("empty data gives zeros", () => {
    const s = summarize({}, NOW, TZ, 600, 1);
    expect(s.today.minutes).toBe(0);
    expect(s.month.cost).toBe(0);
    expect(s.days.every((d) => d.minutes === 0)).toBe(true);
  });
});
