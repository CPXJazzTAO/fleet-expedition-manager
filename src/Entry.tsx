import { useState, useRef } from "react";
import { Save, Undo2, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { blank, match, newMember, type Reading } from "./core";
import { useFleet, saved, update, warning, impact } from "./store";
import Import, { type Apply } from "./Import";
import { Empty } from "./UI";
export default function Entry() {
  const { s, p, prev } = useFleet(),
    nav = useNavigate(),
    [name, set] = useState(""),
    warned = useRef(false);
  const [undo, record] = useState<ReadonlyArray<typeof p.readings>>([]);
  const apply: Apply = (fn) => {
    if (p.locked) return false;
    const i = s.periods.indexOf(p),
      msg = warning(s, i);
    if (!warned.current && msg && !confirm("将编辑历史累计数据。" + msg))
      return false;
    warned.current = true;
    record([...undo.slice(-49), p.readings]);
    return update((s, p) => {
      fn(s, p);
      impact(s, i);
    });
  };
  const list = s.members
    .filter((m) => m.active !== false || p.readings[m.id])
    .filter((m) => !p.locked || p.readings[m.id]);
  const keys = ["d", "n", "note"] as const;
  function edit(id: string, patch: Partial<Reading>) {
    apply((s, p) => {
      p.readings[id] = {
        ...(p.readings[id] ?? blank()),
        checked: false,
        ...patch,
      };
    });
  }
  function mode(value: string) {
    if (value)
      apply((s, p) => {
        for (const [id, r] of Object.entries(p.readings))
          if (!prev?.readings[id] && !r.mode) r.mode = value as Reading["mode"];
      });
  }
  const focus = (i: number, j: number) =>
    document.getElementById("cell" + i + "-" + j)?.focus();
  return (
    <>
      <div className="panel stack">
        <div className="actions">
          <label>
            统计期
            <input
              disabled={!!p.locked}
              value={p.name}
              onChange={(e) => update((s, p) => (p.name = e.target.value))}
            />
          </label>
          <label>
            记录日期
            <input
              disabled={!!p.locked}
              type="date"
              value={p.date}
              onChange={(e) => update((s, p) => (p.date = e.target.value))}
            />
          </label>
          <label>
            备注
            <input
              disabled={!!p.locked}
              value={p.note}
              onChange={(e) => update((s, p) => (p.note = e.target.value))}
            />
          </label>
        </div>
        {!p.locked && (
          <div className="bar">
            <form
              className="actions"
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim() || match(s.members, name.trim()))
                  return alert("昵称或历史昵称已存在，退队成员请先恢复");
                update((s) => s.members.push(newMember(name.trim())));
                set("");
              }}
            >
              <input
                placeholder="新成员昵称"
                required
                value={name}
                onChange={(e) => set(e.target.value)}
              />
              <button>
                <Plus />
                添加成员
              </button>
            </form>
            <div className="actions">
              <Import apply={apply} />
              <button
                disabled={!undo.length}
                onClick={() => {
                  update((s, p) => (p.readings = undo.at(-1)!));
                  record(undo.slice(0, -1));
                }}
              >
                <Undo2 />
                撤销
              </button>
              <button onClick={saved}>
                <Save />
                保存草稿
              </button>
            </div>
          </div>
        )}
      </div>
      <div className="panel stack">
        <div className="bar">
          <h2>累计数据快照</h2>
          {!p.locked && (
            <select value="" onChange={(e) => mode(e.target.value)}>
              <option value="">批量设置未选基准的记录</option>
              <option value="zero">上期按 0 计算</option>
              <option value="base">本期仅建立基准</option>
              <option value="manual">手动补充上期</option>
            </select>
          )}
        </div>
        <p>
          上期为 {prev?.name || "无"}
          。只填写本期累计整数。支持方向键、Tab、Enter
          和整列粘贴，未填写的成员不生成记录。
        </p>
        {list.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "玩家",
                    "上期伤害",
                    "上期次数",
                    "本期累计伤害",
                    "本期累计次数",
                    "备注",
                    "基准 / 校验",
                    "",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((m, i) => {
                  const id = m.id,
                    r = p.readings[id],
                    old = prev?.readings[id],
                    stat = p.stats.find((a) => a.id === id);
                  return (
                    <tr key={id} className={stat?.error ? "danger" : ""}>
                      <td>
                        {stat?.name ?? m.name}
                        {m.code && <p>{m.code}</p>}
                      </td>
                      {(["pd", "pn"] as const).map((k, j) => (
                        <td key={k}>
                          {p.locked ? (
                            (stat?.[k] ?? "—")
                          ) : old ? (
                            j ? (
                              old.n
                            ) : (
                              old.d
                            )
                          ) : r?.mode === "manual" ? (
                            <input
                              className="num"
                              value={r[k]}
                              onChange={(e) =>
                                edit(id, { [k]: e.target.value })
                              }
                            />
                          ) : r?.mode === "zero" ? (
                            0
                          ) : (
                            "—"
                          )}
                        </td>
                      ))}
                      {keys.map((k, j) => (
                        <td key={k}>
                          <input
                            className="cell"
                            aria-label={(stat?.name ?? m.name) + k}
                            id={"cell" + i + "-" + j}
                            disabled={!!p.locked}
                            value={r?.[k] ?? ""}
                            inputMode={j < 2 ? "numeric" : "text"}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) =>
                              edit(id, {
                                [k]:
                                  j === 2
                                    ? e.target.value
                                    : e.target.value.replace(/[,，\s]/g, ""),
                              })
                            }
                            onKeyDown={(e) => {
                              if (e.nativeEvent.isComposing) return;
                              const v: Record<string, number[]> = {
                                ArrowLeft: [0, -1],
                                ArrowRight: [0, 1],
                                ArrowDown: [1, 0],
                                ArrowUp: [-1, 0],
                                Enter: [1, 0],
                                Tab: e.shiftKey
                                  ? j
                                    ? [0, -1]
                                    : [-1, 2]
                                  : j === 2
                                    ? [1, -2]
                                    : [0, 1],
                              };
                              const delta = v[e.key];
                              if (
                                delta &&
                                document.getElementById(
                                  "cell" +
                                    (i + delta[0]) +
                                    "-" +
                                    (j + delta[1]),
                                )
                              ) {
                                e.preventDefault();
                                focus(i + delta[0], j + delta[1]);
                              }
                            }}
                            onPaste={(e) => {
                              const text = e.clipboardData
                                .getData("text")
                                .replace(/\r/g, "")
                                .replace(/\n$/, "");
                              if (!/[\t\n]/.test(text)) return;
                              e.preventDefault();
                              const data = text
                                .split("\n")
                                .map((line) => line.split("\t"));
                              if (
                                i + data.length > list.length ||
                                data.some((a) => a.length + j > 3)
                              )
                                return alert(
                                  "超出表格范围，请使用导入数据功能",
                                );
                              apply((s, p) =>
                                data.forEach((row, a) => {
                                  const id = list[i + a].id,
                                    r = (p.readings[id] ??= blank());
                                  r.checked = false;
                                  row.forEach(
                                    (x, b) =>
                                      (r[keys[j + b]] =
                                        j + b === 2
                                          ? x
                                          : x.replace(/[,，\s]/g, "")),
                                  );
                                }),
                              );
                            }}
                          />
                        </td>
                      ))}
                      <td>
                        {!p.locked && !old && r && (
                          <select
                            value={r.mode}
                            onChange={(e) =>
                              edit(id, {
                                mode: e.target.value as Reading["mode"],
                              })
                            }
                          >
                            <option value="">选择基准</option>
                            <option value="zero">上期为 0</option>
                            <option value="base">仅建基准</option>
                            <option value="manual">补充上期</option>
                          </select>
                        )}{" "}
                        {stat?.status}
                        {!p.locked &&
                          stat?.dn === 0 &&
                          Number(stat.dd) > 0 &&
                          !r.checked && (
                            <button onClick={() => edit(id, { checked: true })}>
                              确认并排除
                            </button>
                          )}
                      </td>
                      <td>
                        {r && !p.locked && (
                          <button
                            className="link"
                            onClick={() =>
                              apply((s, p) => delete p.readings[id])
                            }
                          >
                            清空
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>添加成员或导入数据后开始录入</Empty>
        )}
        <div className="bar">
          <p>
            已记录 {p.stats.length} 人 · 待处理{" "}
            {p.stats.filter((x) => x.block).length} 人
          </p>
          <button className="primary" onClick={() => nav("/stats")}>
            查看远征统计
          </button>
        </div>
      </div>
    </>
  );
}
