import { it, expect } from "vitest";
import {
  init,
  blank,
  newPeriod,
  newMember,
  pref,
  recalc,
  periodDays,
  validate,
  total,
  frequencyLabel,
} from "./core";

function setup() {
  const s = init();
  const first = s.periods[0];
  const p = newPeriod("次期");
  s.periods.push(p);
  first.date = "2024-01-01";
  p.date = "2024-02-10";
  const g = p.groups[0];
  g.stock = g.plan = 600;
  s.members = ["A", "B", "C"].map(newMember);
  s.members.forEach(({ id }, i) => {
    const trips = [41, 20, 0][i];
    first.readings[id] = { ...blank(), d: "100", n: "10", mode: "base" };
    p.readings[id] = {
      ...blank(),
      d: String(100 + trips * 10000 * 400),
      n: String(10 + trips),
    };
    g.people[id] = { ...pref(), join: true };
  });
  return { s, p, first, g };
}
it("按相邻记录的日历差计算，跨年和闰日不重复计首日", () => {
  expect(periodDays("2023-12-31", "2024-01-01")).toBe(1);
  expect(periodDays("2024-02-28", "2024-03-01")).toBe(2);
  expect(periodDays("2025-03-01", "2025-04-01")).toBe(31);
  for (const date of ["", "2025-02-29", "2025-03-01", "2025-04-01"])
    expect(periodDays(date, "2025-03-01")).toBeNull();
});
it("默认关闭，开启后使用新增次数且允许超过一，关闭还原", () => {
  const { s, p } = setup();
  recalc(s);
  expect(p.results[0].rows.map((r) => r.k)).toEqual([1, 1, 1]);
  p.frequency = { days: null };
  recalc(s);
  expect(p.results[0].rows.map((r) => r.k)).toEqual([41 / 40, 0.5, 0]);
  expect(p.results[0].rows.map((r) => r.final)).toEqual([403, 197, 0]);
  delete p.frequency;
  recalc(s);
  expect(p.results[0].rows.map((r) => r.final)).toEqual([300, 300, 0]);
});
it("手填包含零值优先，清空恢复自动，均分只作用于自动系数", () => {
  const { s, p, g } = setup(),
    id = s.members[0].id;
  p.frequency = { days: null };
  p.split = true;
  p.groups[1].people[id] = { ...pref(), join: true };
  for (const k of [0, 0.25, null]) {
    g.people[id].k = k;
    recalc(s);
    expect(p.results[0].rows[0].k).toBe(k ?? 41 / 40 / 2);
    expect(p.results[1].rows[0].k).toBe(41 / 40 / 2);
  }
});
it("缺少天数阻止分配，可补正天数并回到自动日期差", () => {
  const { s, p, first } = setup();
  first.date = "";
  p.frequency = { days: null };
  recalc(s);
  expect(p.results[0].issue).toContain("天数");
  expect(p.results[0].remaining).toBe(600);
  p.frequency.override = 31;
  recalc(s);
  expect(p.results[0].rows[0].k).toBe(41 / 31);
  expect(frequencyLabel(p)).toContain("31 天");
  first.date = "2024-01-02";
  delete p.frequency.override;
  recalc(s);
  expect(p.results[0].rows[0].k).toBe(41 / 39);
});
it("合并只累加有效次数，排除异常、基准和无记录", () => {
  const { s, p, g } = setup(),
    [a, b, c] = s.members;
  p.frequency = { days: null };
  g.people[b.id].merge = a.id;
  g.people[c.id].merge = a.id;
  recalc(s);
  expect(p.results[0].rows[0]).toMatchObject({
    trips: 61,
    k: 61 / 40,
    w: 40 * (61 / 40),
    final: 600,
  });
  p.readings[b.id].d = "1";
  recalc(s);
  expect(p.results[0].rows[0]).toMatchObject({
    trips: 41,
    k: 41 / 40,
    w: 20 * (41 / 40),
  });
  delete s.periods[0].readings[b.id];
  p.readings[b.id].mode = "base";
  delete p.readings[c.id];
  recalc(s);
  expect(p.results[0].rows[0].trips).toBe(41);
});
it("自动系数不改变固定分配、调整及总量守恒", () => {
  const { s, p, g } = setup(),
    [a, b, c] = s.members;
  p.frequency = { days: null };
  g.people[c.id].fixed = 12;
  g.moves.push({ from: a.id, to: b.id, qty: 20, reason: "测试" });
  recalc(s);
  const rows = p.results[0].rows;
  expect(rows[2].final).toBe(12);
  expect(rows[0].minus).toBe(20);
  expect(total(rows, (r) => r.final)).toBe(600);
});
it("旧备份保持关闭，新备份保留天数与锁定系数，上期日期改动标记复核", () => {
  const { s, p, first } = setup();
  expect(validate({ ...s, version: 3 }).periods[1].frequency).toBeUndefined();
  p.frequency = { days: null };
  recalc(s);
  p.locked = "done";
  const snapshot = structuredClone(p.results);
  first.date = "2024-01-03";
  const restored = validate(JSON.parse(JSON.stringify(s))).periods[1];
  expect(restored.frequency?.days).toBe(40);
  expect(restored.stale).toBe(true);
  expect(restored.results).toEqual(snapshot);
});
