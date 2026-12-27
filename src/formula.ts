import { z } from "zod";

export type Scorer = (avg: number) => number;
export type Formula = { name: string; expression: string };
export const presets: readonly Formula[] = [
  { name: "平方根", expression: "sqrt(A)" },
  { name: "线性", expression: "A" },
  { name: "立方根", expression: "cbrt(A)" },
  { name: "对数", expression: "log10(1 + A)" },
];
export const defaultFormula = () => ({ ...presets[0] });
export const sameFormula = (a: Formula, b: Formula) =>
  a.name === b.name && a.expression === b.expression;
export const formulaLabel = (f: Formula) =>
  "积分公式 · " + f.name + "　S = " + f.expression;
export const unitsLabel =
  "A 为本期平均伤害（万/次），各账号积分相加后再乘分配系数。";
export const maxLength = 160;
const functions = new Map<
  string,
  { count: number; fn: (...args: number[]) => number }
>([
  ["sqrt", { count: 1, fn: Math.sqrt }],
  ["cbrt", { count: 1, fn: Math.cbrt }],
  ["log10", { count: 1, fn: Math.log10 }],
  ["ln", { count: 1, fn: Math.log }],
  ["abs", { count: 1, fn: Math.abs }],
  ["min", { count: 2, fn: Math.min }],
  ["max", { count: 2, fn: Math.max }],
  ["pow", { count: 2, fn: Math.pow }],
]);
export function normalizeExpression(input: string) {
  return input
    .normalize("NFKC")
    .trim()
    .replace(/^(?:s\s*)?=\s*/i, "")
    .replaceAll("×", "*")
    .replaceAll("÷", "/")
    .replaceAll("−", "-")
    .replaceAll("平均伤害", "A")
    .replaceAll("√", "sqrt")
    .replaceAll("**", "^");
}
function finite(value: number) {
  if (!Number.isFinite(value))
    throw Error("结果无效，请检查除零、开方、对数或数值溢出");
  return value;
}
// Restricted arithmetic grammar. Only A, literals and allowlisted functions
// can become expressions. No JS evaluation or property lookup.
export function compileFormula(source: string): Scorer {
  if (!source.trim()) throw Error("请填写积分公式");
  if (source.length > maxLength || /[\r\n]/.test(source))
    throw Error("公式限单行 160 个字符");
  const tokens =
    source.match(
      /(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?|[a-zA-Z][a-zA-Z0-9]*|[^\s]/gu,
    ) ?? [];
  let index = 0,
    usesAvg = false;
  function accept(t: string) {
    if (tokens[index] !== t) return false;
    index++;
    return true;
  }
  function expect(t: string) {
    if (!accept(t)) throw Error("此处需要 " + t);
  }
  function atom(): Scorer {
    if (accept("(")) {
      const value = sum();
      expect(")");
      return value;
    }
    const token = tokens[index++];
    if (!token) throw Error("公式不完整");
    if (/^[\d.]/.test(token)) {
      const n = finite(Number(token));
      return () => n;
    }
    const name = token.toLowerCase();
    if (name === "a" || name === "avg") {
      usesAvg = true;
      return (a) => a;
    }
    const f = functions.get(name);
    if (!f)
      throw Error("不支持的符号或变量「" + token + "」，请使用 A 表示均伤");
    expect("(");
    const args = [sum()];
    if (f.count === 2) {
      expect(",");
      args.push(sum());
    }
    expect(")");
    return (a) => finite(f.fn(...args.map((fn) => fn(a))));
  }
  function unary(): Scorer {
    if (accept("+")) return unary();
    if (accept("-")) {
      const value = unary();
      return (a) => -value(a);
    }
    const base = atom();
    if (!accept("^")) return base;
    const exponent = unary();
    return (a) => finite(base(a) ** exponent(a));
  }
  function product(): Scorer {
    let left = unary();
    while (accept("*") || accept("/")) {
      const lhs = left,
        op = tokens[index - 1],
        rhs = unary();
      left = (a) => finite(op === "*" ? lhs(a) * rhs(a) : lhs(a) / rhs(a));
    }
    return left;
  }
  function sum(): Scorer {
    let left = product();
    while (accept("+") || accept("-")) {
      const lhs = left,
        op = tokens[index - 1],
        rhs = product();
      left = (a) => finite(op === "+" ? lhs(a) + rhs(a) : lhs(a) - rhs(a));
    }
    return left;
  }
  const score = sum();
  if (index !== tokens.length)
    throw Error("请检查「" + tokens[index] + "」前的运算符或括号");
  if (!usesAvg) throw Error("公式中需要包含平均伤害 A");
  return (avg) => {
    const value = finite(score(avg));
    if (value < 0) throw Error("积分不能为负数，可用 max(0, 表达式) 设置下限");
    return value;
  };
}
export const formulaSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1)
    .max(24)
    .regex(/^[^\r\n]+$/),
  expression: z
    .string()
    .trim()
    .min(1)
    .max(maxLength)
    .refine((value) => {
      try {
        compileFormula(value);
        return true;
      } catch {
        return false;
      }
    }, "积分公式无法解析"),
});
