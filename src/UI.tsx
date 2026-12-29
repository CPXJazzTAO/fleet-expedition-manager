import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, Download, Inbox } from "lucide-react";
import { fmt, type Member } from "./core";
import { formulaLabel } from "./formula";
import { useFleet, toast } from "./store";
export function Dialog({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      className={wide ? "wide" : ""}
    >
      <div className="bar mb-4">
        <h2>{title}</h2>
        <button aria-label="关闭" className="icon" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox />
      {children}
    </div>
  );
}
export function HistoryButton({ m, label }: { m: Member; label?: string }) {
  const { s } = useFleet(),
    [show, toggle] = useState(false);
  return (
    <>
      <button className="link" onClick={() => toggle(true)}>
        {label ?? m.name}
      </button>
      {show && (
        <Dialog wide title={m.name + " · 个人档案"} close={() => toggle(false)}>
          <p>
            {m.code && "成员编号　" + m.code + "　"}UUID　{m.id}
          </p>
          {!!m.nicknames?.length && <p>别称　{m.nicknames.join("、")}</p>}
          <p>
            加入时间　{m.joined || "—"}　所属玩家　{m.owner || "—"}
          </p>
          <p>
            历史昵称　{m.aliases.join("、") || "—"}　备注　{m.note || "—"}
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "周期",
                    "当期昵称",
                    "累计伤害",
                    "累计次数",
                    "新增伤害",
                    "新增次数",
                    "万/次",
                    "积分",
                    "备注",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.periods.map((p) => {
                  const r = p.stats.find((x) => x.id === m.id);
                  return (
                    r && (
                      <tr key={p.id}>
                        <td>{p.name}</td>
                        <td>{r.name}</td>
                        {[r.d, r.n, r.dd, r.dn, r.avg, r.score].map((v, i) => (
                          <td key={i}>{fmt(v, i < 4 ? 0 : 2)}</td>
                        ))}
                        <td>{p.readings[m.id]?.note}</td>
                      </tr>
                    )
                  );
                })}
              </tbody>
            </table>
          </div>
        </Dialog>
      )}
    </>
  );
}
export function Export({ scope = "all" }: { scope?: string }) {
  const { s, p } = useFleet(),
    [show, set] = useState(false),
    [kind, choose] = useState(scope),
    [dark, theme] = useState(!s.light),
    [busy, run] = useState(false),
    [output, write] = useState("");
  async function save(type: string) {
    run(true);
    try {
      const { report } = await import("./report");
      const value = await report(s, p, kind, type, dark);
      if (value) write(value);
      else toast("报表已生成");
    } catch (e) {
      alert("生成失败：" + String(e));
    } finally {
      run(false);
    }
  }
  return (
    <>
      <button
        onClick={() => {
          write("");
          set(true);
        }}
      >
        <Download />
        导出报表
      </button>
      {show && (
        <Dialog title="导出报表" close={() => set(false)}>
          <div className="stack">
            <p>{formulaLabel(p.formula)}</p>
            <label>
              报表范围
              <select
                value={kind}
                onChange={(e) => {
                  choose(e.target.value);
                  write("");
                }}
              >
                <option value="all">完整报表 · 远征统计与物资分配</option>
                <option value="stats">远征统计</option>
                <option value="groups">全部物资分配</option>
                {p.groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={dark}
                onChange={(e) => theme(e.target.checked)}
              />
              深色 PNG 长图 · 1080 px
            </label>
            <div className="actions">
              {["PDF", "Excel", "CSV", "PNG", "群聊文本"].map((t) => (
                <button key={t} disabled={busy} onClick={() => save(t)}>
                  {t}
                </button>
              ))}
            </div>
            {busy && <p>正在生成，请稍候…</p>}
            {output && (
              <>
                <textarea readOnly rows={8} value={output} />
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(output);
                      toast("已复制");
                    } catch {
                      alert("请选中文本手动复制");
                    }
                  }}
                >
                  复制文本
                </button>
              </>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
