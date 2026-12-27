import { it, expect } from "vitest";
import {
  allocate,
  blank,
  calculate,
  init,
  match,
  newGroup,
  newMember,
  newPeriod,
  pref,
  recalc,
  rename,
  summary,
  total,
  transfer,
  validate,
} from "./core";
const ms = ["A", "B", "C"].map(newMember);
const read = (d: number, n: number) => ({
  ...blank(),
  d: String(d),
  n: String(n),
});
const stats = [1600, 900, 400].map((a, i) =>
  calculate(ms[i], read(a * 10000 + 11, 3), read(11, 2)),
);
function sample(plan = 600) {
  const g = { ...newGroup("测试"), stock: plan, plan };
  ms.forEach((m) => (g.people[m.id] = { ...pref(), join: true }));
  g.people[ms[2].id].k = 0.5;
  return g;
}
it("累计差值", () => expect(stats[0]).toMatchObject({ dd: 16000000, dn: 1 }));
it("万/次与加权平均", () => {
  expect(stats[0].avg).toBe(1600);
  expect(
    summary([stats[0], calculate(ms[1], read(20000, 2), read(0, 0))]).avg,
  ).toBe(1602 / 3);
});
it("平方根", () => expect(stats.map((r) => r.score)).toEqual([40, 30, 20]));
it("零次数", () =>
  expect(calculate(ms[0], read(10, 1), read(10, 1))).toMatchObject({
    avg: null,
    score: null,
    error: false,
  }));
it("有伤害无次数须人工确认", () => {
  for (const checked of [false, true])
    expect(
      calculate(ms[0], { ...read(10, 1), checked }, read(0, 1)),
    ).toMatchObject({ score: null, error: true, block: !checked });
});
it("负伤害或负次数", () => {
  for (const r of [read(1, 3), read(10, 1)])
    expect(calculate(ms[0], r, read(5, 2))).toMatchObject({
      error: true,
      score: null,
    });
});
it("新成员须指定处理", () => {
  const r = read(30000, 3),
    m = ms[0];
  expect(calculate(m, r).block).toBe(true);
  expect(calculate(m, { ...r, mode: "zero" }).avg).toBe(1);
  expect(calculate(m, { ...r, mode: "manual", pd: "20000", pn: "1" }).avg).toBe(
    0.5,
  );
  expect(calculate(m, { ...r, mode: "base" }).score).toBeNull();
});
it("先开方后减半，600件", () => {
  const { rows } = allocate(sample(), stats, ms);
  expect(rows.map((r) => r.w)).toEqual([40, 30, 10]);
  expect(rows.map((r) => r.final)).toEqual([300, 225, 75]);
});
it("多账号不重复", () => {
  const g = sample();
  g.people[ms[1].id].merge = ms[2].id;
  expect(allocate(g, stats, ms).rows.map((r) => r.w)).toEqual([40, 25]);
});
it("扣除固定数量", () => {
  const g = sample(504);
  g.people[ms[0].id].fixed = 15;
  const { rows } = allocate(g, stats, ms);
  expect(rows[0].final).toBe(15);
  expect(total(rows.slice(1), (r) => r.final)).toBe(489);
  g.people[ms[0].id].fixed = 505;
  expect(allocate(g, stats, ms).issue).toBeTruthy();
});
it("最大余数与积分优先", () => {
  expect(allocate(sample(3), stats, ms).rows.map((r) => r.final)).toEqual([
    2, 1, 0,
  ]);
  expect(allocate(sample(2), stats, ms).rows.map((r) => r.final)).toEqual([
    1, 1, 0,
  ]);
});
it("完全同分按ID，输入乱序不影响", () => {
  const g = sample(1);
  g.people[ms[2].id].join = false;
  expect(
    allocate(
      g,
      stats.map((r) => ({ ...r, score: 1 })),
      [...ms].reverse(),
    ).rows.find((r) => r.final)?.id,
  ).toBe(
    ms
      .slice(0, 2)
      .map((m) => m.id)
      .sort()[0],
  );
});
it("无有效成员保留库存", () =>
  expect(allocate(sample(), [], ms).remaining).toBe(600));
it("转移守恒且拒绝超额", () => {
  const { rows } = allocate(sample(), stats, ms);
  const move = { from: rows[0].id, to: rows[1].id, qty: 200, reason: "转让" };
  expect(transfer(rows, move)).toBe(true);
  expect(transfer(rows, move)).toBe(false);
  expect(rows.map((r) => r.final)).toEqual([100, 425, 75]);
});
it("不同计划数量均守恒", () => {
  for (let i = 1; i < 1000; i++)
    expect(total(allocate(sample(i), stats, ms).rows, (r) => r.final)).toBe(i);
});
it("改名、历史别名、冻结、备份恢复", () => {
  const s = init(),
    m = newMember("旧名");
  s.members.push(m);
  const p = s.periods[0];
  p.readings[m.id] = { ...read(10000, 1), mode: "zero" };
  recalc(s);
  p.locked = "done";
  rename(m, "新名");
  expect(match(s.members, "旧名")?.id).toBe(m.id);
  expect(validate(s).periods[0].stats[0]).toMatchObject({
    name: "旧名",
    id: m.id,
    score: 1,
  });
  expect(match(s.members, "新明")).toBeUndefined();
});
it("跨组均分且支持覆盖", () => {
  const a = sample(),
    b = sample();
  expect(allocate(a, stats, ms, [a, b], true).rows[0].w).toBe(20);
  b.people[ms[0].id].k = 0.2;
  expect(allocate(b, stats, ms, [a, b], true).rows[0].w).toBe(8);
});
it("不同整数部分但余数相同时优先高分", () => {
  const g = sample(10);
  g.people[ms[2].id].k = 1;
  const values = stats.map((r, i) => ({ ...r, score: [7, 27, 66][i] }));
  expect(allocate(g, values, ms).rows.map((a) => a.final)).toEqual([1, 3, 6]);
  const equal = stats.map((r, i) => ({ ...r, score: [3, 13, 34][i] }));
  expect(
    allocate({ ...g, plan: 5 }, equal, ms).rows.map((a) => a.final),
  ).toEqual([0, 1, 4]);
});
it("跨组互不改变原始系数，超过库存拒绝发放", () => {
  const g = sample();
  g.stock = 10;
  expect(allocate(g, stats, ms).issue).toContain("库存");
  expect(allocate(sample(), stats, ms).rows[2].final).toEqual(75);
});
it("备份重复成员及错误总数不可恢复", () => {
  const s = init();
  s.members = [...ms, ms[0]];
  expect(() => validate(s)).toThrow();
  s.members = ms;
  recalc(s);
  s.periods[0].locked = "test";
  s.periods[0].groups[0].plan = 10;
  expect(() => validate(s)).toThrow();
});
it("成员编号、旧名和别称共用一个 UUID，重算保留当期昵称", () => {
  const s = init(),
    m = {
      ...newMember("新昵称"),
      code: "TEST-A",
      aliases: ["旧昵称"],
      nicknames: ["简称"],
    };
  s.members.push(m);
  s.periods.push(newPeriod("下一期"));
  s.periods[0].readings[m.id] = {
    ...read(15000000001, 200),
    mode: "base",
    recordedName: "旧昵称",
  };
  s.periods[1].readings[m.id] = {
    ...read(15000050001, 202),
    recordedName: "新昵称",
  };
  const copy = validate(JSON.parse(JSON.stringify(recalc(s))));
  for (const key of ["旧昵称", "新昵称", "简称", "TEST-A"])
    expect(match(copy.members, key)?.id).toBe(m.id);
  expect(copy.periods[0].stats[0]).toMatchObject({
    name: "旧昵称",
    avg: null,
    d: 15000000001,
  });
  expect(copy.periods[1].stats[0]).toMatchObject({
    name: "新昵称",
    dd: 50000,
    dn: 2,
    avg: 2.5,
  });
  copy.members.push({ ...newMember("另一位"), code: "TEST-A" });
  expect(() => validate(copy)).toThrow();
});
it("缺失、零值、在队情况未确认和旧备份兼容", () => {
  const s = init(),
    m = newMember("未确认");
  m.active = null;
  s.members.push(m);
  s.periods.push(newPeriod("下期"));
  s.periods[0].readings[m.id] = { ...read(0, 0), mode: "base" };
  const copy = validate({ ...s, version: 2 });
  expect(copy.members[0].active).toBeNull();
  expect(copy.periods[0].stats[0]).toMatchObject({ d: 0, n: 0, score: null });
  expect(copy.periods[1].stats).toEqual([]);
  expect(copy.periods[1].readings).toEqual({});
});
