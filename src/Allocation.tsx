import { useState } from "react";
import { Scoring } from "./Scoring";
import { formulaLabel } from "./formula";
import {
  Box,
  Plus,
  Eye,
  ArrowRightLeft,
  RotateCcw,
  Trash2,
  Check,
} from "lucide-react";
import {
  fmt,
  frequencyLabel,
  missingDays,
  periodDays,
  newGroup,
  pref,
  total,
  transfer,
  type Group,
  type Pref,
  type Move,
} from "./core";
import { useFleet, update, toast, saved } from "./store";
import { Dialog, Empty, Export } from "./UI";
function Amount({
  value,
  onChange,
  decimal = false,
  placeholder,
  autoValue,
  label,
}: {
  value: number | null;
  onChange: (n: number | null) => void;
  decimal?: boolean;
  placeholder?: string;
  autoValue?: number;
  label?: string;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <input
      className="num"
      aria-label={label}
      type="number"
      min="0"
      step={decimal ? "any" : 1}
      placeholder={placeholder}
      value={
        value ??
        (!editing && autoValue != null ? Number(autoValue.toFixed(4)) : "")
      }
      onFocus={(e) => {
        setEditing(true);
        e.target.select();
      }}
      onBlur={() => setEditing(false)}
      onChange={(e) => {
        const x = e.target.value,
          n = +x;
        if (n >= 0 && (decimal ? Number.isFinite(n) : Number.isSafeInteger(n)))
          onChange(!x && decimal ? null : n);
      }}
    />
  );
}
function GroupCard({ i, preview = false }: { i: number; preview?: boolean }) {
  const { s, p } = useFleet(),
    g = p.groups[i],
    result = p.results[i],
    { rows, weight, issue, remaining } = result;
  const [moving, set] = useState(false),
    read = !!p.locked || preview,
    people = s.members.filter((m) => m.active && m.participate);
  const edit = (fn: (g: Group) => void) => update((s, p) => fn(p.groups[i]));
  function patch(id: string, fields: Partial<Pref>) {
    edit((g) => {
      g.people[id] = { ...(g.people[id] ?? pref()), ...fields };
      if (fields.join === false)
        Object.values(g.people).forEach((a) => {
          if (a.merge === id) a.merge = "";
        });
    });
  }
  const names = (id: string) =>
    rows.find((a) => a.id === id)?.name ||
    p.readings[id]?.recordedName ||
    s.members.find((m) => m.id === id)?.name;
  return (
    <div className="panel stack">
      <div className="bar">
        <h2>
          <Box />
          {read ? (
            g.name
          ) : (
            <input
              aria-label="物资名称"
              value={g.name}
              onChange={(e) => edit((g) => (g.name = e.target.value))}
            />
          )}
        </h2>
        <div className="actions">
          <label>
            库存{" "}
            {read ? (
              g.stock
            ) : (
              <Amount
                value={g.stock}
                onChange={(n) => edit((g) => (g.stock = n!))}
              />
            )}
          </label>
          <label>
            本期发放{" "}
            {read ? (
              g.plan
            ) : (
              <Amount
                value={g.plan}
                onChange={(n) => edit((g) => (g.plan = n!))}
              />
            )}
          </label>
          {!preview && <Export scope={g.id} />}
          {!read && (
            <button
              aria-label="删除物资"
              className="icon"
              onClick={() => {
                if (confirm("删除本期物资「" + g.name + "」和相关调整？"))
                  update((s, p) => p.groups.splice(i, 1), true);
              }}
            >
              <Trash2 />
            </button>
          )}
        </div>
      </div>
      {!read && (
        <details open={i === 0}>
          <summary>
            参与成员与需求 · {people.filter((m) => g.people[m.id]?.join).length}{" "}
            / {people.length}
          </summary>
          <div className="actions mt-3">
            <button
              onClick={() =>
                edit((g) =>
                  people.forEach((m) => {
                    (g.people[m.id] ??= pref()).join = true;
                  }),
                )
              }
            >
              全选
            </button>
            <button
              onClick={() =>
                edit((g) =>
                  Object.values(g.people).forEach((o) => {
                    o.join = false;
                    o.merge = "";
                  }),
                )
              }
            >
              清空选择
            </button>
            {people.map((m) => (
              <label key={m.id}>
                <input
                  type="checkbox"
                  checked={!!g.people[m.id]?.join}
                  onChange={(e) =>
                    patch(m.id, { join: e.target.checked, merge: "" })
                  }
                />
                {names(m.id)}
              </label>
            ))}
            {!people.length && <p>暂无可参与分配的在队成员</p>}
          </div>
        </details>
      )}
      {issue && issue !== missingDays && (
        <div className="alert">
          {issue} · 未分配 {remaining} 件
        </div>
      )}
      {!!rows.length || (!read && people.some((m) => g.people[m.id]?.join)) ? (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {[
                  "玩家",
                  "原始积分",
                  "系数",
                  "有效积分",
                  "贡献占比",
                  "固定",
                  "理论数量",
                  "自动",
                  "调整",
                  "最终数量",
                  ...(read ? [] : ["合并至"]),
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(read ? rows : people.filter((m) => g.people[m.id]?.join)).map(
                (m) => {
                  const a = rows.find((r) => r.id === m.id),
                    o = g.people[m.id],
                    merged = !read && !!o.merge;
                  return (
                    <tr key={m.id}>
                      <td>
                        {names(m.id)}
                        {!!a?.sources.length && (
                          <p>含 {a.sources.join("、")}</p>
                        )}
                      </td>
                      {merged ? (
                        <td colSpan={9}>
                          积分并入 {names(o.merge)}，仅计算一次
                        </td>
                      ) : (
                        <>
                          <td>{fmt(a?.score)}</td>
                          <td>
                            {read ? (
                              fmt(a?.k, 4)
                            ) : (
                              <Amount
                                decimal
                                label={names(m.id) + " 分配系数"}
                                autoValue={p.frequency ? a?.k : undefined}
                                placeholder={fmt(a?.k, 4)}
                                value={o.k}
                                onChange={(k) => patch(m.id, { k })}
                              />
                            )}
                            {p.frequency && (
                              <p
                                className={o?.k != null ? "gold" : "rate-hint"}
                              >
                                {o?.k != null
                                  ? "手填"
                                  : a?.trips != null
                                    ? a.trips +
                                      " ÷ " +
                                      p.frequency.days +
                                      (p.split
                                        ? " ÷ " +
                                          p.groups.filter(
                                            (h) => h.people[m.id]?.join,
                                          ).length
                                        : "")
                                    : "待计算"}
                              </p>
                            )}
                          </td>
                          <td>{fmt(a?.w)}</td>
                          <td>{a ? fmt(a.p * 100) + "%" : "—"}</td>
                          <td>
                            {read ? (
                              a?.fixed
                            ) : (
                              <Amount
                                value={o.fixed}
                                onChange={(n) => patch(m.id, { fixed: n! })}
                              />
                            )}
                          </td>
                          <td>{fmt(a?.q)}</td>
                          <td>{a?.auto ?? "—"}</td>
                          <td>{a ? "+" + a.plus + " / −" + a.minus : "—"}</td>
                          <td className="gold font-bold">{a?.final ?? "—"}</td>
                        </>
                      )}
                      {!read && (
                        <td>
                          <select
                            value={o.merge}
                            disabled={
                              Object.values(g.people).some(
                                (x) => x.join && x.merge === m.id,
                              ) && !o.merge
                            }
                            onChange={(e) =>
                              patch(m.id, { merge: e.target.value })
                            }
                          >
                            <option value="">独立</option>
                            {people
                              .filter(
                                (t) =>
                                  t.id !== m.id &&
                                  g.people[t.id]?.join &&
                                  !g.people[t.id].merge,
                              )
                              .map((t) => (
                                <option key={t.id} value={t.id}>
                                  {names(t.id)}
                                </option>
                              ))}
                          </select>
                        </td>
                      )}
                    </tr>
                  );
                },
              )}
            </tbody>
            <tfoot>
              <tr>
                <td>合计</td>
                <td>{fmt(total(rows, (a) => a.score))}</td>
                <td />
                <td>{fmt(weight)}</td>
                <td>{weight ? "100%" : "—"}</td>
                <td>{total(rows, (a) => a.fixed)}</td>
                <td>{fmt(total(rows, (a) => a.q))}</td>
                <td>{total(rows, (a) => a.auto)}</td>
                <td>0</td>
                <td className="gold">{total(rows, (a) => a.final)}</td>
                {!read && <td />}
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <p>暂无分配记录</p>
      )}
      {g.moves.map((m, j) => (
        <p key={j}>
          {names(m.from)} → {names(m.to)}　{m.qty} 件 · {m.reason}
        </p>
      ))}
      {!read && (
        <div className="bar">
          <p>
            {p.frequency
              ? "清空手填系数即可恢复自动计算。"
              : "系数留空使用默认值。"}
            可填 0、0.5、1 或其他非负数。固定数量大于 0 时退出比例分配。
          </p>
          <div className="actions">
            {!!g.moves.length && (
              <button onClick={() => edit((g) => (g.moves = []))}>
                <RotateCcw />
                恢复自动分配
              </button>
            )}
            <button
              disabled={rows.length < 2 || !!issue}
              onClick={() => set(true)}
            >
              <ArrowRightLeft />
              转移物资
            </button>
          </div>
        </div>
      )}
      {moving && (
        <Dialog title={g.name + " · 转移物资"} close={() => set(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                move: Move = {
                  from: String(f.get("from")),
                  to: String(f.get("to")),
                  qty: Number(f.get("qty")),
                  reason: String(f.get("reason")).trim(),
                };
              if (!transfer(structuredClone(rows), move))
                return alert("请检查转移对象、可用数量与原因");
              edit((g) => g.moves.push(move));
              set(false);
            }}
          >
            {["from", "to"].map((key, j) => (
              <label key={key}>
                {j ? "转入" : "转出"}
                <select name={key} defaultValue={rows[j]?.id}>
                  {rows.map((a) => (
                    <option value={a.id} key={a.id}>
                      {a.name} · {a.final}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              数量
              <input type="number" required min={1} name="qty" />
            </label>
            <label>
              原因
              <input name="reason" required />
            </label>
            <button className="primary">确认转移</button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
function CoefficientOptions() {
  const { p, prev } = useFleet();
  const rule = p.frequency;
  const days = periodDays(prev?.date, p.date);
  return (
    <div className="coefficient-options">
      <div className="actions">
        <label>
          <input
            type="checkbox"
            disabled={!!p.locked}
            checked={!!rule}
            onChange={(e) =>
              update((s, p) => {
                if (e.target.checked) p.frequency = { days: null };
                else delete p.frequency;
              })
            }
          />
          按远征次数自动填系数
        </label>
        {(rule?.days ?? days) != null && (
          <span className="rate-hint">本期 {rule?.days ?? days} 天</span>
        )}
        <label>
          <input
            type="checkbox"
            disabled={!!p.locked}
            checked={p.split}
            onChange={(e) => update((s, p) => (p.split = e.target.checked))}
          />
          多物资申请自动均分系数
        </label>
      </div>
      {rule && (
        <>
          <div className="actions">
            {!p.locked && (
              <>
                <label>
                  手填天数
                  <input
                    className="num"
                    type="number"
                    min="1"
                    step="1"
                    placeholder={days ? String(days) : "待补"}
                    value={rule.override ?? ""}
                    onChange={(e) => {
                      const raw = e.target.value,
                        n = Number(raw);
                      if (raw && (!Number.isSafeInteger(n) || n <= 0)) return;
                      update((s, p) => {
                        p.frequency = {
                          days: null,
                          ...(raw ? { override: n } : {}),
                        };
                      });
                    }}
                  />
                </label>
                {rule.override && (
                  <button
                    onClick={() =>
                      update((s, p) => {
                        p.frequency = { days: null };
                      })
                    }
                  >
                    恢复按日期计算
                  </button>
                )}
                {days && (
                  <p>
                    {prev?.date} 至 {p.date}，相隔 {days} 天
                  </p>
                )}
              </>
            )}
          </div>
          <p className={rule.days ? "" : "gold"}>
            {rule.days
              ? frequencyLabel(p) +
                "。倍率可超过 1，合并账号按有效次数之和计算。"
              : missingDays + "。暂不分配。"}
          </p>
        </>
      )}
    </div>
  );
}
export default function Allocation() {
  const { p } = useFleet(),
    [preview, show] = useState(false),
    rows = p.results.flatMap((r) => r.rows);
  const plan = total(p.groups, (g) => g.plan),
    assigned = total(rows, (r) => r.final);
  const issue =
    p.frequency && !p.frequency.days
      ? missingDays
      : p.stats.some((x) => x.avg != null && x.score == null)
        ? "请先修正积分公式"
        : new Set(p.groups.map((g) => g.name.trim())).size !== p.groups.length
          ? "物资名称重复，请修改"
          : p.stats.some((x) => x.block)
            ? "请先在录入页处理未完成的基准或异常确认"
            : p.results.find((x) => x.issue)?.issue ||
              (!p.name.trim() || !p.date
                ? "请填写周期名称与日期"
                : !p.stats.length && !plan
                  ? "暂无可结算记录"
                  : "");
  return (
    <>
      <div className="panel stack">
        <div className="summary">
          {[
            ["物资总量（计划）", plan],
            ["已分配", assigned],
            ["剩余", plan - assigned],
            ["参与人数", new Set(rows.map((r) => r.id)).size],
            ["总有效积分", fmt(total(rows, (r) => r.w))],
          ].map(([t, v]) => (
            <div key={t}>
              <p>{t}</p>
              <strong className="gold">{v}</strong>
            </div>
          ))}
        </div>
        <CoefficientOptions />
        <div className="bar">
          <div className="actions">
            {!p.locked && (
              <>
                <button
                  onClick={() =>
                    update((s, p) =>
                      p.groups.push(
                        newGroup("新物资 " + (p.groups.length + 1)),
                      ),
                    )
                  }
                >
                  <Plus />
                  添加物资
                </button>
                <button onClick={saved}>保存草稿</button>
              </>
            )}
            <Export scope="groups" />
            <button className="primary" onClick={() => show(true)}>
              <Eye />
              分配预览
            </button>
          </div>
        </div>
        {issue && issue !== missingDays && <p className="gold">{issue}</p>}
      </div>
      <Scoring />
      {!p.groups.length && <Empty>添加物资后设置需求与库存</Empty>}
      {p.groups.map((g, i) => (
        <GroupCard key={g.id} i={i} />
      ))}
      {preview && (
        <Dialog wide title={p.name + " · 分配预览"} close={() => show(false)}>
          <div className="stack">
            <p>{formulaLabel(p.formula)}</p>
            {p.frequency && <p>{frequencyLabel(p)}</p>}
            <p>
              本期共发放 {assigned} 件。{p.stats.filter((x) => x.error).length}{" "}
              条异常记录未计入比例分配。
            </p>
            {p.groups.map((g, i) => (
              <GroupCard key={g.id} i={i} preview />
            ))}
            {issue && <div className="alert">{issue}</div>}
            {!p.locked && (
              <button
                className="primary"
                disabled={!!issue}
                onClick={() => {
                  if (confirm("确认结算并锁定本期统计与分配结果？")) {
                    if (
                      update((s, p) => {
                        p.locked = new Date().toISOString();
                        p.stale = false;
                      }, true)
                    ) {
                      show(false);
                      toast("已确认结算");
                    }
                  }
                }}
              >
                <Check />
                确认结算
              </button>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
