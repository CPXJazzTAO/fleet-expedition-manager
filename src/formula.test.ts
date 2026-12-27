import { it, expect } from "vitest";
import { compileFormula, normalizeExpression, presets } from "./formula";
import {
  blank,
  init,
  newMember,
  newPeriod,
  pref,
  recalc,
  validate,
} from "./core";

function sample() {
  const s = init(),
    p = s.periods[0],
    g = p.groups[0];
  g.stock = g.plan = 600;
  for (const [i, a] of [1600, 900, 400].entries()) {
    const m = newMember("测试" + i);
    s.members.push(m);
    p.readings[m.id] = {
      ...blank(),
      mode: "zero",
      d: String(a * 10000),
      n: "1",
    };
    g.people[m.id] = { ...pref(), join: true, k: i === 2 ? 0.5 : 1 };
  }
  return recalc(s);
}
it("预设在不改变均伤的情况下切换计分方式", () => {
  const s = sample(),
    p = s.periods[0];
  for (const [i, expected] of [
    40,
    1600,
    Math.cbrt(1600),
    Math.log10(1601),
  ].entries()) {
    p.formula = presets[i];
    recalc(s);
    expect(p.stats[0]).toMatchObject({ avg: 1600, score: expected });
  }
});
it("按数学优先级解释括号、乘除、幂和一元符号", () => {
  expect(compileFormula("A + 2^3^2 - 4 / 2 * 3")(1)).toBe(507);
  expect(compileFormula("-A^2 + 20")(3)).toBe(11);
  expect(compileFormula("A^-2")(2)).toBe(0.25);
  expect(compileFormula("max(0, sqrt(A) - 10)")(49)).toBe(0);
  expect(compileFormula("min(60,pow(A, .5) * 1.25)")(1600)).toBe(50);
  expect(
    compileFormula(normalizeExpression("S = √（平均伤害）× 2 ÷ 4"))(1600),
  ).toBe(20);
});
it.each([
  "A; alert(1)",
  "window.A",
  "constructor(A)",
  "Math.sqrt(A)",
  "A * K",
  "A*N",
  "A ++ )",
  "1",
  "sqrt(A,1)",
  "min(A)",
  "(A",
  "A 3",
  "A".repeat(161),
])("拒绝无效语法 %s", (source) => {
  expect(() => compileFormula(source)).toThrow();
});
it.each(["A/0", "sqrt(-A)", "ln(A-A)", "A-2000", "A^1000", "min(1, A/0)"])(
  "无效结果不计分且阻止结算 %s",
  (expression) => {
    const s = sample(),
      p = s.periods[0];
    p.formula = { name: "测试", expression };
    recalc(s);
    expect(p.stats[0]).toMatchObject({ score: null, block: true, error: true });
    expect(p.results[0].remaining).toBe(600);
  },
);
it("自定义积分参与最大余数分配，合并后只乘一次系数", () => {
  const s = sample(),
    p = s.periods[0],
    g = p.groups[0];
  p.formula = { name: "限额", expression: "min(30,sqrt(A))" };
  recalc(s);
  expect(p.results[0].rows.map((a) => a.final)).toEqual([257, 257, 86]);
  g.people[s.members[1].id].merge = s.members[2].id;
  recalc(s);
  expect(p.results[0].rows.map((a) => a.w)).toEqual([30, 25]);
  expect(p.results[0].rows.map((a) => a.final)).toEqual([327, 273]);
});
it("换期后如有成员超出公式定义域，不会把他的份额分给其他成员", () => {
  const s = sample(),
    p = s.periods[0];
  p.formula = { name: "门槛", expression: "sqrt(A - 500)" };
  recalc(s);
  expect(p.stats[0].score).toBeGreaterThan(0);
  expect(p.stats[2].block).toBe(true);
  expect(p.results[0].remaining).toBe(600);
  expect(p.results[0].rows).toHaveLength(0);
});
it("旧版以平方根迁移，冻结的分配和统计保持原样", () => {
  const s = sample(),
    p = s.periods[0];
  p.locked = "2026-01-01";
  const legacy = JSON.parse(JSON.stringify(s));
  legacy.version = 1;
  delete legacy.formulas;
  delete legacy.periods[0].formula;
  expect(validate(legacy)).toEqual(s);
  expect(() => validate({ ...legacy, version: 2 })).toThrow();
});
it("JSON 往返后同名公式更新与删除不影响历史，公式篡改被拦截", () => {
  const s = sample(),
    p = s.periods[0];
  const f = { name: "自定义", expression: "sqrt(A) + 1" };
  p.formula = { ...f };
  s.formulas = [{ ...f }];
  recalc(s);
  p.locked = "2026-01-01";
  const next = newPeriod("下期");
  s.periods.push(next);
  next.formula = { ...f, expression: "sqrt(A) + 2" };
  s.formulas[0] = { ...next.formula };
  const copy = validate(JSON.parse(JSON.stringify(s)));
  expect(copy.formulas).toEqual([next.formula]);
  copy.formulas = [];
  recalc(copy);
  expect(copy.periods[0]).toEqual(p);
  expect(copy.periods[0].stats[0].score).toBe(41);
  copy.periods[0].formula.expression = "A";
  expect(() => validate(copy)).toThrow("快照");
});
