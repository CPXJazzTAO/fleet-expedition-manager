import { Scoring, FormulaLibrary } from "./Scoring";
import { useState, Fragment } from "react";
import {
  Plus,
  ChevronDown,
  ArrowUpDown,
  Download,
  FileUp,
  Columns3,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  fmt,
  identifiers,
  match,
  newMember,
  rename,
  validate,
  init,
  total,
  summary,
  type Member,
  type Stat,
  type State,
} from "./core";
import {
  useFleet,
  impact,
  warning,
  backup,
  toast,
  previous,
  update,
} from "./store";
import { Dialog, Export, HistoryButton, Empty } from "./UI";
import Import from "./Import";
const matches = (m: Member, q: string) =>
  [...identifiers(m), m.owner].some((n) =>
    n.toLowerCase().includes(q.trim().toLowerCase()),
  );
export function Members() {
  const { s } = useFleet(),
    [q, search] = useState(""),
    [filter, set] = useState(""),
    [draft, edit] = useState<Member>();
  const list = s.members.filter(
    (m) =>
      matches(m, q) &&
      (!filter ||
        (filter === "active" && m.active) ||
        (filter === "left" && m.active === false) ||
        (filter === "unknown" && m.active === null) ||
        (filter === "eligible" && m.active && m.participate)),
  );
  return (
    <>
      <div className="bar panel">
        <div className="actions">
          <input
            placeholder="搜索编号、昵称、别称或所属玩家"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          <select value={filter} onChange={(e) => set(e.target.value)}>
            <option value="">全部成员</option>
            <option value="active">在队</option>
            <option value="left">已退队</option>
            <option value="unknown">待确认</option>
            <option value="eligible">参与分配</option>
          </select>
        </div>
        <div className="actions">
          <Import members />
          <button className="primary" onClick={() => edit(newMember(""))}>
            <Plus />
            添加成员
          </button>
        </div>
      </div>
      <div className="panel stack">
        <h2>成员档案 · {list.length}</h2>
        {!list.length ? (
          <Empty>暂无匹配成员</Empty>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "游戏昵称",
                    "历史昵称",
                    "别称",
                    "所属玩家",
                    "加入时间",
                    "参与分配",
                    "状态",
                    "备注",
                    "操作",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <HistoryButton m={m} />
                      {m.code && <p>{m.code}</p>}
                    </td>
                    <td>{m.aliases.join("、") || "—"}</td>
                    <td>{m.nicknames?.join("、") || "—"}</td>
                    <td>{m.owner || "—"}</td>
                    <td>{m.joined || "—"}</td>
                    <td>{m.participate ? "是" : "否"}</td>
                    <td>
                      {m.active === null
                        ? "待确认"
                        : m.active
                          ? "在队"
                          : "已退队"}
                    </td>
                    <td>{m.note}</td>
                    <td>
                      <button onClick={() => edit(m)}>编辑</button>{" "}
                      <button
                        onClick={() =>
                          update(
                            (s) =>
                              (s.members.find((x) => x.id === m.id)!.active =
                                !m.active),
                          )
                        }
                      >
                        {m.active === null
                          ? "确认在队"
                          : m.active
                            ? "退队"
                            : "恢复"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {draft && (
        <Dialog
          title={draft.name ? "编辑成员" : "添加成员"}
          close={() => edit(undefined)}
        >
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                value = (key: string) => String(f.get(key)).trim(),
                name = value("name");
              const m = structuredClone(draft);
              m.aliases = [
                ...new Set([
                  ...draft.aliases,
                  ...value("aliases")
                    .split(/[,，、\n]/)
                    .map((a) => a.trim())
                    .filter(Boolean),
                ]),
              ];
              rename(m, name);
              m.aliases = m.aliases.filter((n) => n !== m.name && n);
              m.code = value("code") || undefined;
              m.nicknames = [
                ...new Set(
                  value("nicknames")
                    .split(/[,，、\n]/)
                    .map((n) => n.trim())
                    .filter((n) => n && n !== m.name && !m.aliases.includes(n)),
                ),
              ];
              const keys = identifiers(m);
              if (
                !name ||
                new Set(keys).size !== keys.length ||
                keys.some((n) =>
                  match(
                    s.members.filter((x) => x.id !== m.id),
                    n,
                  ),
                )
              )
                return alert(
                  "昵称不能为空，成员编号、昵称、旧名和别称不能冲突",
                );
              Object.assign(m, {
                owner: value("owner"),
                note: value("note"),
                joined: value("joined"),
                active:
                  value("active") === "unknown"
                    ? null
                    : value("active") === "yes",
                participate: f.has("participate"),
              });
              update((s) => {
                const i = s.members.findIndex((x) => x.id === m.id);
                if (i >= 0 && draft.name !== m.name)
                  for (const p of s.periods) {
                    const r = p.readings[m.id];
                    if (r && !r.recordedName)
                      r.recordedName =
                        p.stats.find((x) => x.id === m.id)?.name ?? draft.name;
                  }
                if (i < 0) s.members.push(m);
                else s.members[i] = m;
              });
              edit(undefined);
            }}
          >
            <label>
              游戏昵称
              <input name="name" required defaultValue={draft.name} />
            </label>
            <label>
              成员编号
              <input
                name="code"
                defaultValue={draft.code}
                readOnly={!!draft.code}
                placeholder="可选，保存后固定"
              />
            </label>
            <label>
              别称
              <input
                name="nicknames"
                defaultValue={draft.nicknames?.join("、")}
                placeholder="多个用逗号分隔"
              />
            </label>
            <p>
              改名自动保留旧昵称。历史昵称：{draft.aliases.join("、") || "无"}
            </p>
            <label>
              补充历史昵称
              <input name="aliases" placeholder="多个用逗号分隔" />
            </label>
            <label>
              所属玩家
              <input
                list="owners"
                name="owner"
                placeholder="关联账号填写相同的所属玩家"
                defaultValue={draft.owner}
              />
            </label>
            <datalist id="owners">
              {[...new Set(s.members.map((m) => m.owner || m.name))].map(
                (n) => (
                  <option key={n}>{n}</option>
                ),
              )}
            </datalist>
            <label>
              加入时间
              <input type="date" name="joined" defaultValue={draft.joined} />
            </label>
            <label>
              备注
              <input name="note" defaultValue={draft.note} />
            </label>
            <div className="actions">
              <label>
                状态
                <select
                  name="active"
                  defaultValue={
                    draft.active === null
                      ? "unknown"
                      : draft.active
                        ? "yes"
                        : "no"
                  }
                >
                  <option value="yes">在队</option>
                  <option value="no">已退队</option>
                  <option value="unknown">待确认</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  name="participate"
                  defaultChecked={draft.participate}
                />
                参与分配
              </label>
            </div>
            <button className="primary">保存成员</button>
          </form>
        </Dialog>
      )}
    </>
  );
}
const columns = {
  name: "玩家",
  dd: "伤害变化量",
  dn: "次数增加",
  avg: "平均伤害（万/次）",
  score: "加权积分",
  pd: "上期累计伤害",
  d: "本期累计伤害",
  pn: "上期累计次数",
  n: "本期累计次数",
  last: "上期平均伤害",
  change: "平均伤害变化率",
  status: "状态",
};
type Key = keyof typeof columns;
const all = Object.keys(columns) as Key[];
function display(r: Stat, k: Key) {
  const v = r[k];
  return typeof v === "string"
    ? v
    : fmt(v, ["avg", "score", "last", "change"].includes(k) ? 2 : 0) +
        (k === "change" && v != null ? "%" : "");
}
export function Stats() {
  const { s, p } = useFleet(),
    nav = useNavigate(),
    [q, search] = useState(""),
    [hide, toggle] = useState(false),
    [sort, order] = useState<Key>("avg"),
    [desc, reverse] = useState(true),
    [cols, set] = useState(all.slice(0, 5)),
    [open, expand] = useState("");
  const list = p.stats
    .filter(
      (r) =>
        (!hide || r.dn !== 0 || r.error) &&
        (matches(
          s.members.find((m) => m.id === r.id)!,
          q,
        ) ||
          r.name.includes(q)),
    )
    .sort((a, b) => {
      const x = a[sort],
        y = b[sort];
      if (x == null || y == null) return Number(x == null) - Number(y == null);
      return (
        (desc ? -1 : 1) *
        (typeof x === "string"
          ? x.localeCompare(String(y), "zh")
          : x - Number(y))
      );
    });
  return (
    <>
      <Scoring />
      <div className="panel stack">
        <div className="bar">
          <div className="actions">
            <input
              placeholder="搜索玩家"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <label>
              <input
                type="checkbox"
                checked={hide}
                onChange={(e) => toggle(e.target.checked)}
              />
              隐藏无新增
            </label>
          </div>
          <div className="actions">
            <Export scope="stats" />
            <button className="primary" onClick={() => nav("/supplies")}>
              物资分配
            </button>
          </div>
        </div>
        <details>
          <summary>
            <Columns3 /> 自定义显示列
          </summary>
          <div className="actions mt-3">
            {all.slice(1).map((k) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={cols.includes(k)}
                  onChange={() =>
                    set(
                      cols.includes(k)
                        ? cols.filter((c) => c !== k)
                        : [...cols, k],
                    )
                  }
                />
                {columns[k]}
              </label>
            ))}
          </div>
        </details>
      </div>
      <div className="panel stack">
        <div className="bar">
          <h2>{p.name} · 远征统计</h2>
          <p>点击昵称查看历史，展开行查看累计数据。</p>
        </div>
        {!list.length ? (
          <Empty>暂无匹配的远征数据</Empty>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>排名</th>
                  {cols.map((k) => (
                    <th key={k}>
                      <button
                        className="sort"
                        onClick={() => {
                          order(k);
                          reverse(sort === k ? !desc : true);
                        }}
                      >
                        {columns[k]}
                        {sort === k ? desc ? " ↓" : " ↑" : <ArrowUpDown />}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((r, i) => (
                  <Fragment key={r.id}>
                    <tr className={r.error ? "danger" : ""}>
                      <td>
                        <button
                          className="link"
                          onClick={() => expand(open === r.id ? "" : r.id)}
                        >
                          <ChevronDown />
                          {i + 1}
                        </button>
                      </td>
                      {cols.map((k) => (
                        <td key={k}>
                          {k === "name" ? (
                            <>
                              <HistoryButton
                                m={s.members.find((m) => m.id === r.id)!}
                                label={r.name}
                              />
                              {r.status !== "正常" && <p>{r.status}</p>}
                            </>
                          ) : (
                            display(r, k)
                          )}
                        </td>
                      ))}
                    </tr>
                    {open === r.id && (
                      <tr>
                        <td colSpan={cols.length + 1}>
                          <div className="actions detail">
                            {all.slice(1).map((k) => (
                              <div key={k}>
                                <p>{columns[k]}</p>
                                {display(r, k)}
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
export function History() {
  const { s } = useFleet(),
    nav = useNavigate();
  return (
    <div className="panel stack">
      <h2>历史结算记录</h2>
      <p>
        按创建顺序计算增量。重新编辑会解除本期锁定并按当前成员配置重算，建议先备份。
      </p>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "统计周期",
                "日期",
                "积分公式",
                "活跃人数",
                "新增伤害",
                "发放数量",
                "状态",
                "操作",
              ].map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...s.periods].reverse().map((p) => {
              const i = s.periods.indexOf(p),
                a = summary(p.stats);
              function go(url: string) {
                update((s) => (s.current = p.id));
                nav(url);
              }
              return (
                <tr key={p.id}>
                  <td>
                    {p.name}
                    {p.id === s.current ? " · 当前" : ""}
                    <p>{p.note}</p>
                  </td>
                  <td>{p.date || "日期待补"}</td>
                  <td title={p.formula.expression}>{p.formula.name}</td>
                  <td>{a.active}</td>
                  <td>{fmt(a.d, 0)}</td>
                  <td>
                    {total(p.results, (r) => total(r.rows, (a) => a.final))}
                  </td>
                  <td>
                    {p.locked ? "已结算" : "草稿"}
                    {p.stale && <p className="gold">待复核</p>}
                    {p.locked && <p>{new Date(p.locked).toLocaleString()}</p>}
                  </td>
                  <td>
                    <button onClick={() => go("/stats")}>统计</button>{" "}
                    <button onClick={() => go("/supplies")}>分配</button>{" "}
                    <button
                      onClick={() => {
                        if (
                          p.locked &&
                          !confirm(
                            "解锁「" +
                              p.name +
                              "」并重新计算？原版本将存入本地回退点。" +
                              warning(s, i),
                          )
                        )
                          return;
                        update((s) => {
                          s.current = p.id;
                          s.periods[i].locked = "";
                          s.periods[i].stale = false;
                          if (p.locked) impact(s, i);
                        }, !!p.locked);
                        nav("/entry");
                      }}
                    >
                      {p.locked ? "解锁重算" : "编辑"}
                    </button>{" "}
                    <button
                      className="red"
                      onClick={() => {
                        if (
                          confirm(
                            "确定删除「" + p.name + "」？" + warning(s, i),
                          )
                        )
                          update((s) => {
                            impact(s, i);
                            s.periods.splice(i, 1);
                            if (!s.periods.length) s.periods = init().periods;
                            if (s.current === p.id)
                              s.current = s.periods.at(-1)!.id;
                          }, true);
                      }}
                    >
                      删除
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
export function Preferences() {
  const { s } = useFleet(),
    [incoming, preview] = useState<State>();
  function check(data: unknown) {
    try {
      preview(validate(data));
    } catch (e) {
      alert("无效备份：" + String(e).slice(0, 300));
    }
  }
  return (
    <>
      <div className="panel stack">
        <h2>舰队设置</h2>
        <form
          className="actions"
          key={s.fleet}
          onSubmit={(e) => {
            e.preventDefault();
            const name = String(
              new FormData(e.currentTarget).get("name"),
            ).trim();
            if (name) {
              update((s) => (s.fleet = name));
              toast("已更新舰队名称");
            }
          }}
        >
          <label>
            舰队名称
            <input name="name" required defaultValue={s.fleet} />
          </label>
          <button className="primary">保存设置</button>
        </form>
        <label>
          <input
            type="checkbox"
            checked={s.light}
            onChange={(e) => update((s) => (s.light = e.target.checked))}
          />
          浅色模式
        </label>
      </div>
      <FormulaLibrary />
      <div className="panel stack">
        <h2>数据备份与恢复</h2>
        <div className="alert">
          数据保存在当前浏览器中，清除浏览器数据可能导致记录丢失，建议定期导出备份。
        </div>
        <p>
          本地共 {s.members.length} 位成员、{s.periods.length}{" "}
          个周期。备份包含全部档案、统计快照、物资配置、调整记录、每期积分公式和自定义公式库。
        </p>
        <div className="actions">
          <button className="primary" onClick={() => backup(s)}>
            <Download />
            一键备份 JSON
          </button>
          <label className="btn">
            <FileUp />
            导入备份
            <input
              hidden
              type="file"
              accept=".json"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f)
                  try {
                    check(JSON.parse(await f.text()));
                  } catch {
                    alert("无法读取 JSON 文件");
                  }
              }}
            />
          </label>
          <button
            onClick={async () => {
              const last = await previous();
              if (last) check(last);
              else toast("暂无回退点");
            }}
          >
            查看本地回退点
          </button>
        </div>
        <p>
          恢复、删除、解锁或确认结算前，系统会保留一个本地回退点。下次执行上述操作时会替换它。
        </p>
      </div>
      {incoming && (
        <Dialog title="恢复预览与冲突检查" close={() => preview(undefined)}>
          <div className="stack">
            <h2>{incoming.fleet}</h2>
            <p>
              {incoming.members.length} 名成员 · {incoming.periods.length}{" "}
              个周期 · {incoming.periods.filter((p) => p.locked).length}{" "}
              次已结算
            </p>
            <p>
              {incoming.periods
                .map(
                  (p) =>
                    p.name + "（" + Object.keys(p.readings).length + " 条）",
                )
                .join("、")}
            </p>
            <p>
              自定义积分公式 {incoming.formulas.length} 个　
              {incoming.formulas.map((f) => f.name).join("、")}
            </p>
            <p>
              重复成员 ID{" "}
              {
                incoming.members.filter((a) =>
                  s.members.some((b) => a.id === b.id),
                ).length
              }{" "}
              个，重复周期 ID{" "}
              {
                incoming.periods.filter((a) =>
                  s.periods.some((b) => a.id === b.id),
                ).length
              }{" "}
              个。
            </p>
            <p>
              同名异 ID：
              {incoming.members
                .filter((a) => {
                  const m = match(s.members, a.name);
                  return m && m.id !== a.id;
                })
                .map((a) => a.name)
                .join("、") || "无"}
            </p>
            <div className="alert">
              将整体替换本地数据，不合并同名记录。建议先导出当前备份。
            </div>
            <button onClick={() => backup(s)}>备份当前数据</button>
            <button
              className="primary"
              onClick={() => {
                if (confirm("确认替换全部本地数据？")) {
                  update((s) => Object.assign(s, incoming), true);
                  preview(undefined);
                  toast("已恢复备份");
                }
              }}
            >
              确认恢复
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
