import { useMemo, useState } from "react";
import { Calculator, SquareFunction, Trash2 } from "lucide-react";
import { Dialog } from "./UI";
import { fmt, type Stat } from "./core";
import { toast, update, useFleet } from "./store";
import {
  compileFormula,
  formulaLabel,
  maxLength,
  normalizeExpression,
  presets,
  sameFormula,
  unitsLabel,
  type Formula,
} from "./formula";

export function FormulaOptions({
  current,
  library,
}: {
  current: Formula;
  library: Formula[];
}) {
  const known = [...presets, ...library].some((f) => sameFormula(f, current));
  return (
    <>
      {!known && <option value="-1">{current.name}（周期快照）</option>}
      <optgroup label="系统预设">
        {presets.map((f, i) => (
          <option key={f.name} value={i}>
            {f.name}
          </option>
        ))}
      </optgroup>
      {!!library.length && (
        <optgroup label="我的公式">
          {library.map((f, i) => (
            <option key={f.name} value={i + presets.length}>
              {f.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}

function trial(expression: string, stats: Stat[], sample: string) {
  const comparisons: {
    name: string;
    avg: number;
    before: number | null;
    after: number;
  }[] = [];
  let member = "",
    example: number | undefined;
  try {
    const score = compileFormula(expression);
    for (const row of stats) {
      if (row.avg == null) continue;
      member = row.name;
      comparisons.push({
        name: row.name,
        avg: row.avg,
        before: row.score,
        after: score(row.avg),
      });
    }
    member = "";
    if (!sample.trim() || !Number.isFinite(+sample) || +sample < 0)
      throw Error("试算均伤须为非负数");
    example = score(+sample);
    return { comparisons, example, error: "" };
  } catch (e) {
    const error =
      (member ? member + " · " : "") +
      (e instanceof Error ? e.message : "请检查公式");
    return { comparisons, example, error };
  }
}
function FormulaEditor({ close }: { close: () => void }) {
  const { s, p } = useFleet();
  const builtin = presets.some((f) => sameFormula(f, p.formula));
  const [name, setName] = useState(builtin ? "" : p.formula.name);
  const [source, write] = useState(p.formula.expression);
  const [sample, setSample] = useState(
    String(p.stats.find((x) => x.avg != null)?.avg ?? 1600),
  );
  const expression = normalizeExpression(source),
    title = name.trim();
  const { comparisons, example, error } = useMemo(
    () => trial(expression, p.stats, sample),
    [expression, p.stats, sample],
  );
  const conflict = presets.some((f) => f.name === title);
  const existing = s.formulas.find((f) => f.name === title);
  function submit() {
    if (!title || conflict || error || p.locked) return;
    if (
      existing &&
      existing.expression !== expression &&
      !confirm(
        "更新已保存的「" + title + "」并应用到本期？其他周期保留原公式。",
      )
    )
      return;
    if (
      update((s, p) => {
        const formula = { name: title, expression };
        const i = s.formulas.findIndex((f) => f.name === title);
        if (i < 0) s.formulas.push(formula);
        else s.formulas[i] = formula;
        p.formula = { ...formula };
      })
    ) {
      close();
      toast("公式已保存，本期积分和分配已更新");
    }
  }
  return (
    <Dialog title="自定义积分公式" close={close}>
      <form
        className="stack formula-editor"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label>
          公式名称
          <input
            required
            maxLength={24}
            placeholder="给公式起个名字"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label>
          公式表达式
          <input
            required
            maxLength={maxLength}
            autoComplete="off"
            spellCheck={false}
            placeholder="例如 max(0, sqrt(A) - 5)"
            value={source}
            onChange={(e) => write(e.target.value)}
          />
        </label>
        <div>
          <p>{unitsLabel}</p>
          <details>
            <summary>支持的运算和示例</summary>
            <p>
              支持 +、-、*、/、^ 和括号，以及
              sqrt、cbrt、log10、ln、abs、min、max、pow。最多 {maxLength}{" "}
              个字符。
            </p>
            <p>平方根计分，上限 50 分</p>
            <code>min(50, sqrt(A))</code>
            <p>仅对超过 100 万的部分开方</p>
            <code>sqrt(max(0, A - 100))</code>
          </details>
        </div>
        <div className="score-demo">
          <label>
            试算均伤（万/次）
            <input
              type="number"
              min="0"
              step="any"
              required
              value={sample}
              onChange={(e) => setSample(e.target.value)}
            />
          </label>
          <div className="bar" aria-live="polite">
            <span>
              <Calculator />
              试算积分
            </span>
            <strong className="gold">{fmt(example)}</strong>
          </div>
        </div>
        {error ? (
          <p role="alert" className="red">
            {error}
          </p>
        ) : (
          !!comparisons.length && (
            <div className="scroll score-table">
              <table>
                <thead>
                  <tr>
                    <th>本期成员</th>
                    <th>均伤</th>
                    <th>原积分</th>
                    <th>新积分</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisons.map((r, i) => (
                    <tr key={i}>
                      <td>{r.name}</td>
                      <td>{fmt(r.avg)}</td>
                      <td>{fmt(r.before)}</td>
                      <td className="gold">{fmt(r.after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
        {conflict ? (
          <p className="red">名称已用于系统预设，请换一个名字。</p>
        ) : (
          <p>
            {existing ? "同名保存会更新公式库，改名可另存一份。" : ""}
            应用后仅重算当前草稿，已有转移会重新校验。
          </p>
        )}
        <div className="actions justify-end">
          <button type="button" onClick={close}>
            取消
          </button>
          <button
            className="primary"
            disabled={!title || conflict || !!error || !!p.locked}
          >
            保存并应用
          </button>
        </div>
      </form>
    </Dialog>
  );
}
export function Scoring() {
  const { s, p } = useFleet(),
    [show, set] = useState(false);
  const options = [...presets, ...s.formulas];
  const problem = p.stats.find((r) => r.avg != null && r.score == null);
  return (
    <div className="panel scoring">
      <div className="bar">
        <div className="actions">
          <h2>
            <SquareFunction />
            积分公式
          </h2>
          {p.locked ? (
            <b>{p.formula.name}</b>
          ) : (
            <select
              aria-label="本期积分公式"
              value={options.findIndex((f) => sameFormula(f, p.formula))}
              onChange={(e) => {
                const next = options[+e.target.value];
                if (next)
                  update((s, p) => {
                    p.formula = { ...next };
                  });
              }}
            >
              <FormulaOptions current={p.formula} library={s.formulas} />
            </select>
          )}
          <code>S = {p.formula.expression}</code>
        </div>
        {!p.locked && (
          <button onClick={() => set(true)}>
            <Calculator />
            自定义公式
          </button>
        )}
      </div>
      <p>{unitsLabel}</p>
      {problem && (
        <p className="red" role="alert">
          {problem.name} · {problem.status}。请修改公式再结算。
        </p>
      )}
      {show && <FormulaEditor close={() => set(false)} />}
    </div>
  );
}
export function FormulaLibrary() {
  const { s } = useFleet();
  if (!s.formulas.length) return null;
  return (
    <div className="panel stack scoring">
      <h2>我的积分公式</h2>
      <p>
        在远征数据统计或物资分配页选用、编辑公式。移除后，已有周期仍保留各自的公式和结果。
      </p>
      {s.formulas.map((f) => (
        <div className="bar" key={f.name}>
          <code>{formulaLabel(f)}</code>
          <button
            onClick={() => {
              if (confirm("从公式库移除「" + f.name + "」？已有周期不受影响。"))
                update(
                  (s) =>
                    (s.formulas = s.formulas.filter((x) => x.name !== f.name)),
                );
            }}
          >
            <Trash2 />
            移除
          </button>
        </div>
      ))}
    </div>
  );
}
