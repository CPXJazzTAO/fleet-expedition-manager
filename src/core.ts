import { z } from "zod";
import {
  compileFormula,
  defaultFormula,
  formulaSchema,
  presets,
  type Scorer,
} from "./formula";
const id = z.uuid(),
  text = z.string(),
  flag = z.boolean(),
  num = z.number(),
  nat = z.int().nonnegative(),
  strMap = <T extends z.ZodType>(schema: T) => z.record(id, schema);
const member = z.object({
  id,
  code: text.trim().min(1).optional(),
  name: text.min(1),
  aliases: z.array(text),
  nicknames: z.array(text.trim().min(1)).optional(),
  joined: text,
  note: text,
  active: flag.nullable(),
  participate: flag,
  owner: text,
});
const reading = z.object({
  recordedName: text.min(1).optional(),
  d: text,
  n: text,
  note: text,
  mode: z.enum(["", "zero", "manual", "base"]),
  pd: text,
  pn: text,
  checked: flag,
});
const preference = z.object({
  join: flag,
  k: num.nonnegative().nullable(),
  fixed: nat,
  merge: text,
});
const movement = z.object({
  from: id,
  to: id,
  qty: z.int().positive(),
  reason: text.trim().min(1),
});
const group = z.object({
  id,
  name: text,
  stock: nat,
  plan: nat,
  people: strMap(preference),
  moves: z.array(movement),
});
export type Member = z.infer<typeof member>;
export type Reading = z.infer<typeof reading>;
export type Pref = z.infer<typeof preference>;
export type Group = z.infer<typeof group>;
export type Move = z.infer<typeof movement>;
export const uid = () => crypto.randomUUID();
export function today() {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export function newMember(name: string): Member {
  return {
    id: uid(),
    name,
    aliases: [],
    joined: today(),
    note: "",
    owner: "",
    active: true,
    participate: true,
  };
}
export function identifiers(m: Member) {
  return [
    m.name,
    ...m.aliases,
    ...(m.nicknames ?? []),
    ...(m.code ? [m.code] : []),
  ];
}
export function match(ms: Member[], name: string) {
  return ms.find((m) => identifiers(m).includes(name));
}
export function rename(m: Member, name: string) {
  if (m.name !== name) {
    m.aliases = [...new Set([...m.aliases, m.name])].filter((n) => n !== name);
    m.name = name;
    if (m.nicknames) m.nicknames = m.nicknames.filter((n) => n !== name);
  }
}
export function blank(): Reading {
  return { d: "", n: "", pd: "", pn: "", mode: "", note: "", checked: false };
}
export function newGroup(name: string): Group {
  return { id: uid(), name, plan: 0, stock: 0, people: {}, moves: [] };
}
export function pref(): Pref {
  return { join: false, k: null, fixed: 0, merge: "" };
}
export const integer = (s: string) =>
  /^\d+$/.test(s) && Number.isSafeInteger(+s);
export const total = <T>(rows: T[], fn: (r: T) => number) =>
  rows.reduce((s, r) => s + fn(r), 0);
export const fmt = (v: number | null | undefined, dec = 2) =>
  v == null
    ? "—"
    : v.toLocaleString("zh-CN", {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      });
const nullable = num.nullable();
const stat = z.object({
  id,
  name: text,
  d: nullable,
  n: nullable,
  pd: nullable,
  pn: nullable,
  dd: nullable,
  dn: nullable,
  avg: nullable,
  score: nullable,
  last: nullable,
  change: nullable,
  status: text,
  error: flag,
  block: flag,
});
export type Stat = z.infer<typeof stat>;
export function calculate(
  m: Member,
  r: Reading,
  prev?: Reading,
  last: number | null = null,
  scorer: Scorer = Math.sqrt,
): Stat {
  const row: Stat = {
    id: m.id,
    name: r.recordedName ?? m.name,
    d: integer(r.d) ? +r.d : null,
    n: integer(r.n) ? +r.n : null,
    pd: null,
    pn: null,
    dd: null,
    dn: null,
    avg: null,
    score: null,
    last,
    change: null,
    status: "正常",
    error: false,
    block: false,
  };
  const stop = (status: string, error = false, block = false) => ({
    ...row,
    status,
    error,
    block,
  });
  if (row.d === null || row.n === null)
    return stop("请填写非负安全整数", true, true);
  if (!prev) {
    if (!r.mode) return stop("请选择上期基准", true, true);
    if (r.mode === "base") return stop("仅基准");
    prev =
      r.mode === "zero"
        ? { ...blank(), d: "0", n: "0" }
        : { ...blank(), d: r.pd, n: r.pn };
  }
  if (!integer(prev.d) || !integer(prev.n))
    return stop("上期数据不完整", true, true);
  row.pd = +prev.d;
  row.pn = +prev.n;
  row.dd = row.d - row.pd;
  row.dn = row.n - row.pn;
  if (row.dd < 0 || row.dn < 0) return stop("负增量，请检查累计重置", true);
  if (!row.dn)
    return row.dd
      ? stop(
          r.checked ? "已确认异常，排除" : "有伤害无次数，需确认",
          true,
          !r.checked,
        )
      : stop("无新增");
  row.avg = row.dd / row.dn / 10000;
  if (last) row.change = (row.avg / last - 1) * 100;
  try {
    row.score = scorer(row.avg);
  } catch (e) {
    return stop(
      "积分公式错误 · " + (e instanceof Error ? e.message : "请检查公式"),
      true,
      true,
    );
  }
  return row;
}
export function summary(rows: Stat[]) {
  const valid = rows.filter((r) => r.avg != null);
  const d = total(valid, (r) => r.dd!),
    n = total(valid, (r) => r.dn!);
  return {
    d,
    n,
    avg: n ? d / n / 10000 : null,
    active: valid.length,
    highest: n ? Math.max(...valid.map((r) => r.avg!)) : null,
  };
}
const award = z.object({
  id,
  name: text,
  score: num,
  k: num,
  w: num,
  p: num,
  q: num,
  fixed: nat,
  auto: nat,
  plus: nat,
  minus: nat,
  final: nat,
  sources: z.array(text),
  trips: nat.optional(),
});
export type Award = z.infer<typeof award>;
const result = z.object({
  rows: z.array(award),
  weight: num,
  remaining: num,
  issue: text,
});
export type Result = z.infer<typeof result>;
export function transfer(rows: Award[], move: Move) {
  const a = rows.find((r) => r.id === move.from),
    b = rows.find((r) => r.id === move.to);
  if (
    !a ||
    !b ||
    a === b ||
    !Number.isSafeInteger(move.qty) ||
    move.qty <= 0 ||
    a.final < move.qty ||
    !move.reason.trim()
  )
    return false;
  a.minus += move.qty;
  a.final -= move.qty;
  b.plus += move.qty;
  b.final += move.qty;
  return true;
}
// The previous snapshot already includes its day. UTC avoids daylight-saving shifts.
export function periodDays(previous: string | undefined, current: string) {
  const midnight = (date: string) => {
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) return NaN;
    const ms = Date.parse(date + "T00:00:00Z");
    return Number.isFinite(ms) &&
      new Date(ms).toISOString().slice(0, 10) === date
      ? ms
      : NaN;
  };
  const days = (midnight(current) - midnight(previous ?? "")) / 86400000;
  return Number.isSafeInteger(days) && days > 0 ? days : null;
}
export const missingDays = "请补齐前后两期日期并确保本期更晚，或手填本期天数";
export function allocate(
  g: Group,
  stats: Stat[],
  members: Member[],
  groups = [g],
  split = false,
  days?: number | null,
): Result {
  const rows: Award[] = [];
  const fail = (issue: string): Result => ({
    rows: [],
    weight: 0,
    remaining: g.plan,
    issue,
  });
  if (!g.name.trim()) return fail("请填写物资名称");
  if (g.plan > g.stock) return fail("计划发放超过库存");
  if (days !== undefined && (!days || days < 1 || !Number.isSafeInteger(days)))
    return fail(missingDays);
  if (stats.some((r) => r.avg !== null && r.score === null))
    return fail("积分公式存在无效结果，暂停分配");
  const map = new Map(stats.map((r) => [r.id, r]));
  const joined = members.filter(
    (m) => m.active && m.participate && g.people[m.id]?.join,
  );
  const roots = joined.filter((m) => !g.people[m.id].merge);
  if (
    joined.some(
      (m) =>
        g.people[m.id].merge &&
        !roots.some((t) => t.id === g.people[m.id].merge),
    )
  )
    return fail("合并目标无效，请重新选择");
  for (const m of roots) {
    const opt = g.people[m.id];
    const sources = joined.filter((s) => g.people[s.id].merge === m.id);
    const accounts = [m, ...sources];
    const score = total(accounts, (s) => map.get(s.id)?.score ?? 0);
    if (!Number.isFinite(score)) return fail("合并积分溢出，请调整积分公式");
    const trips = days
      ? total(accounts, (s) => {
          const row = map.get(s.id);
          return row && !row.error && row.score !== null && row.dn && row.dn > 0
            ? row.dn
            : 0;
        })
      : 0;
    if (!Number.isSafeInteger(trips)) return fail("合并次数过大");
    const divisor = split
      ? groups.filter((h) => h.people[m.id]?.join).length
      : 1;
    const k = opt.k ?? (days ? trips / days : 1) / divisor;
    const fixed = opt.fixed;
    rows.push({
      id: m.id,
      name: map.get(m.id)?.name ?? m.name,
      score,
      k,
      ...(days ? { trips } : {}),
      w: fixed ? 0 : score * k,
      p: 0,
      q: 0,
      fixed,
      auto: fixed,
      plus: 0,
      minus: 0,
      final: fixed,
      sources: sources.map((s) => map.get(s.id)?.name ?? s.name),
    });
  }
  const weight = total(rows, (r) => r.w),
    pool = g.plan - total(rows, (r) => r.fixed);
  if (!Number.isFinite(weight)) return fail("系数过大");
  if (pool < 0) return fail("固定数量合计超过计划或库存");
  if (weight > 0) {
    // 所有非负有限 double 均可表示为 2^-1074 的整数倍。
    // 直接比较同分母整数余数，避免 2.7 和 0.7 取小数部分时产生伪差异。
    const buffer = new DataView(new ArrayBuffer(8));
    const units = (w: number) => {
      if (!w) return 0n;
      buffer.setFloat64(0, w);
      const bits = buffer.getBigUint64(0),
        exp = bits >> 52n,
        frac = bits & ((1n << 52n) - 1n);
      return exp === 0n ? frac : ((1n << 52n) + frac) << (exp - 1n);
    };
    const denominator = rows.reduce((sum, r) => sum + units(r.w), 0n);
    const remainder = new Map<string, bigint>();
    for (const r of rows) {
      const product = BigInt(pool) * units(r.w);
      r.p = r.w / weight;
      r.q = pool * r.p;
      r.auto += Number(product / denominator);
      remainder.set(r.id, product % denominator);
    }
    const rest = g.plan - total(rows, (r) => r.auto);
    const order = rows
      .filter((r) => r.w > 0)
      .sort((a, b) => {
        const x = remainder.get(a.id)!,
          y = remainder.get(b.id)!;
        return x === y ? b.w - a.w || (a.id < b.id ? -1 : 1) : x > y ? -1 : 1;
      });
    if (rest < 0 || rest > order.length) return fail("数量过大，请拆分发放");
    for (let i = 0; i < rest; i++) order[i].auto++;
  }
  for (const r of rows) r.final = r.auto;
  for (const move of g.moves)
    if (!transfer(rows, move)) return fail("调整已失效，请恢复自动分配");
  const remaining = g.plan - total(rows, (r) => r.final);
  if (weight && remaining !== 0) return fail("分配总量校验失败");
  return {
    rows,
    weight,
    remaining,
    issue: remaining ? "没有有效积分，剩余物资未分配" : "",
  };
}
const period = z.object({
  id,
  formula: formulaSchema,
  name: text,
  date: text,
  note: text,
  readings: strMap(reading),
  groups: z.array(group),
  split: flag,
  frequency: z
    .object({
      days: z.int().positive().nullable(),
      override: z.int().positive().optional(),
    })
    .optional(),
  stats: z.array(stat),
  results: z.array(result),
  locked: text,
  stale: flag,
  size: nat,
});
export const schema = z.object({
  version: z.literal(4),
  formulas: z.array(formulaSchema),
  fleet: text,
  light: flag,
  members: z.array(member),
  periods: z.array(period).min(1),
  current: id,
});
export type Period = z.infer<typeof period>;
export type State = z.infer<typeof schema>;
export function frequencyLabel(p: Period) {
  if (!p.frequency) return "";
  const { days, override } = p.frequency;
  if (!days) return "自动系数待补天数";
  return (
    "自动系数 = 有效新增次数 ÷ " +
    days +
    " 天" +
    (override ? "（手填）" : "") +
    (p.split ? " ÷ 申请组数" : "") +
    "，手填系数优先"
  );
}
export function newPeriod(name: string): Period {
  return {
    id: uid(),
    formula: defaultFormula(),
    name,
    date: today(),
    note: "",
    readings: {},
    groups: ["炉子", "橙子（撑子）", "前卫图纸", "空想图纸", "法戈图纸"].map(
      newGroup,
    ),
    split: false,
    stats: [],
    results: [],
    locked: "",
    stale: false,
    size: 0,
  };
}
export function init(): State {
  const p = newPeriod("第 1 期");
  return {
    version: 4,
    formulas: [],
    fleet: "我的舰队",
    light: false,
    members: [],
    periods: [p],
    current: p.id,
  };
}
export const selected = (s: State) =>
  s.periods.find((p) => p.id === s.current)!;
export function recalc(s: State) {
  s.periods.forEach((p, i) => {
    if (p.locked) {
      if (
        p.frequency &&
        !p.frequency.override &&
        p.frequency.days !== periodDays(s.periods[i - 1]?.date, p.date)
      )
        p.stale = true;
      return;
    }
    const scorer = compileFormula(p.formula.expression);
    const prev = s.periods[i - 1];
    if (p.frequency)
      p.frequency.days = p.frequency.override ?? periodDays(prev?.date, p.date);
    p.size = s.members.filter((m) => m.active).length;
    p.stats = s.members
      .filter((m) => p.readings[m.id])
      .map((m) =>
        calculate(
          m,
          p.readings[m.id],
          prev?.readings[m.id],
          prev?.stats.find((r) => r.id === m.id)?.avg,
          scorer,
        ),
      );
    p.results = p.groups.map((g) =>
      allocate(g, p.stats, s.members, p.groups, p.split, p.frequency?.days),
    );
  });
  return s;
}
export function validate(input: unknown) {
  // v1 used sqrt(A) for every period. Migrate the metadata only, leaving
  // all settled scores, quantities, and transfers intact.
  if (
    input &&
    typeof input === "object" &&
    "version" in input &&
    input.version === 1 &&
    "periods" in input &&
    Array.isArray(input.periods)
  ) {
    input = {
      ...input,
      version: 4,
      formulas: [],
      periods: input.periods.map((p) => ({ ...p, formula: defaultFormula() })),
    };
  }
  // Older clients drop snapshot names and external identifiers during parsing.
  // A separate version prevents those clients from overwriting richer backups.
  if (
    input &&
    typeof input === "object" &&
    "version" in input &&
    (input.version === 2 || input.version === 3)
  )
    input = { ...input, version: 4 };
  const s = schema.parse(input);
  const unique = (a: string[]) => new Set(a).size === a.length;
  if (!unique([...presets, ...s.formulas].map((f) => f.name)))
    throw Error("积分公式名称重复");
  const ids = s.members.map((m) => m.id);
  if (
    !unique(ids) ||
    !unique(s.members.flatMap(identifiers)) ||
    !unique(s.periods.map((p) => p.id)) ||
    !selected(s)
  )
    throw Error("成员、编号、昵称、别称或周期重复，或当前周期缺失");
  for (const p of s.periods) {
    for (const [key, reading] of Object.entries(p.readings)) {
      if (
        reading.recordedName &&
        !s.members.some(
          (m) =>
            m.id === key &&
            (m.name === reading.recordedName ||
              m.aliases.includes(reading.recordedName!)),
        )
      )
        throw Error(p.name + " 的当期昵称与成员档案不符");
    }
    if (p.locked) {
      if (
        p.frequency &&
        (!p.frequency.days ||
          (p.frequency.override && p.frequency.override !== p.frequency.days))
      )
        throw Error(p.name + " 的结算天数无效");
      const score = compileFormula(p.formula.expression);
      for (const row of p.stats) {
        if (
          row.avg === null
            ? row.score !== null
            : row.score === null ||
              Math.abs(score(row.avg) - row.score) >
                Number.EPSILON * 8 * Math.abs(row.score)
        ) {
          throw Error(p.name + " 的积分公式与结算快照不符");
        }
      }
    }
    if (
      !unique(p.groups.map((g) => g.id)) ||
      [
        ...Object.keys(p.readings),
        ...p.stats.map((r) => r.id),
        ...p.groups.flatMap((g) => [
          ...Object.keys(g.people),
          ...Object.values(g.people)
            .map((x) => x.merge)
            .filter(Boolean),
          ...g.moves.flatMap((m) => [m.from, m.to]),
        ]),
        ...p.results.flatMap((r) => r.rows.map((a) => a.id)),
      ].some((i) => !ids.includes(i))
    )
      throw Error("成员关联或物资编号冲突");
    if (
      p.locked &&
      (p.results.length !== p.groups.length ||
        p.results.some(
          (r, i) =>
            r.issue ||
            r.remaining ||
            total(r.rows, (a) => a.final) !== p.groups[i].plan ||
            p.groups[i].plan > p.groups[i].stock ||
            r.rows.some((a) => a.final !== a.auto + a.plus - a.minus),
        ))
    )
      throw Error("历史结算未通过守恒检查");
  }
  return recalc(s);
}
