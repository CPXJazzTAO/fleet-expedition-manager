import { useState, useEffect } from "react";
import { FileUp, ScanLine } from "lucide-react";
import {
  blank,
  integer,
  match,
  newMember,
  type State,
  type Period,
} from "./core";
import { useFleet, update, toast } from "./store";
import { Dialog } from "./UI";
type Line = { cells: string[]; confidence: number; image: number };
export type Apply = (edit: (s: State, p: Period) => void) => boolean;
const clean = (s: string) => s.trim().replace(/[,，\s]/g, "");
export default function Import({
  apply = update,
  members = false,
}: {
  apply?: Apply;
  members?: boolean;
}) {
  const { s, p } = useFleet(),
    [show, toggle] = useState(false),
    [raw, type] = useState(""),
    [rows, set] = useState<Line[]>([]),
    [busy, progress] = useState(""),
    [urls, images] = useState<string[]>([]),
    [index, pick] = useState(0);
  useEffect(() => () => urls.forEach((x) => URL.revokeObjectURL(x)), [urls]);
  function close() {
    toggle(false);
    set([]);
    type("");
    images([]);
    pick(0);
  }
  function parse(data: string[][]) {
    const head = data[0] || [],
      name = head.findIndex((v) => /玩家|昵称|姓名|成员/.test(v)),
      n = head.findIndex((v) => /次数/.test(v)),
      d = head.findIndex((v) => /伤害/.test(v));
    const header = name >= 0 && (members || n >= 0 || d >= 0);
    const lines = data
      .slice(header ? 1 : 0)
      .filter((a) => a.some(Boolean))
      .map((a) => ({
        cells: [
          a[header ? name : 0] || "",
          clean(a[header && d >= 0 ? d : 1] || ""),
          clean(a[header && n >= 0 ? n : 2] || ""),
        ],
        confidence: 100,
        image: -1,
      }));
    set(lines);
    images([]);
    if (!lines.length) alert("没有可读取的行");
  }
  async function file(f: File) {
    progress("正在读取表格…");
    try {
      const x = await import("xlsx"),
        buffer = await f.arrayBuffer();
      const wb = x.read(
        /\.csv$/i.test(f.name) ? new TextDecoder().decode(buffer) : buffer,
        { type: /\.csv$/i.test(f.name) ? "string" : "array", raw: true },
      );
      parse(
        x.utils
          .sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], {
            header: 1,
            defval: "",
          })
          .map((a) => a.map((v) => String(v).trim())),
      );
    } catch (e) {
      alert(String(e));
    } finally {
      progress("");
    }
  }
  async function ocr(files: File[]) {
    if (!files.length) return;
    progress("加载本地 OCR…");
    images(files.map((f) => URL.createObjectURL(f)));
    pick(0);
    set([]);
    try {
      const { recognize } = await import("./ocr");
      set(await recognize(files, progress));
    } catch (e) {
      alert("识别失败，可继续手工录入。" + String(e));
    } finally {
      progress("");
    }
  }
  const ids = rows.map(
    ({ cells: [name] }) => match(s.members, name.trim())?.id || name.trim(),
  );
  const dup = (i: number) => ids.indexOf(ids[i]) !== ids.lastIndexOf(ids[i]);
  const bad = (r: Line, i: number) =>
    !ids[i] ||
    dup(i) ||
    (!members && (!integer(r.cells[1]) || !integer(r.cells[2])));
  function commit() {
    const overlaps = ids.filter((id) => p.readings[id]).length;
    if (
      !members &&
      overlaps &&
      !confirm("将替换本期草稿中 " + overlaps + " 条累计记录，确定继续？")
    )
      return;
    if (
      apply((s, p) => {
        for (const {
          cells: [raw, d, n],
        } of rows) {
          const name = raw.trim();
          let m = match(s.members, name);
          if (!m) {
            m = newMember(name);
            s.members.push(m);
          }
          if (!members)
            p.readings[m.id] = {
              ...(p.readings[m.id] ?? blank()),
              recordedName:
                p.readings[m.id]?.recordedName ??
                (m.aliases.includes(name) ? name : m.name),
              d,
              n,
              checked: false,
            };
        }
      })
    ) {
      close();
      toast(members ? "成员已导入，已有档案已跳过" : "已导入本期草稿");
    }
  }
  return (
    <>
      <button onClick={() => toggle(true)}>
        <FileUp />
        {members ? "批量导入" : "导入数据 / OCR"}
      </button>
      {show && (
        <Dialog
          wide
          title={members ? "批量导入成员" : "导入与校对"}
          close={close}
        >
          <div className="stack">
            <p>
              {members
                ? "每行一个昵称，已有成员将跳过。"
                : "每行按「玩家、累计伤害、累计次数」排列，可交换数值列。支持 Excel 粘贴、空格、逗号或制表符分隔。"}
            </p>
            <textarea
              rows={3}
              value={raw}
              placeholder="在此粘贴表格或批量文本"
              onChange={(e) => type(e.target.value)}
            />
            <div className="actions">
              <button
                disabled={!!busy}
                onClick={() =>
                  parse(
                    raw
                      .trim()
                      .split(/\r?\n/)
                      .map((x) =>
                        x.includes("\t")
                          ? x.split("\t").map((v) => v.trim())
                          : x.trim().split(/[,，;；\s]+/),
                      ),
                  )
                }
              >
                解析文本
              </button>
              <label className="btn">
                <FileUp />
                Excel / CSV
                <input
                  hidden
                  disabled={!!busy}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={(e) => {
                    if (e.target.files?.[0]) file(e.target.files[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {!members && (
                <label className="btn">
                  <ScanLine />
                  多图 OCR
                  <input
                    hidden
                    disabled={!!busy}
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={(e) => {
                      ocr([...(e.target.files || [])]);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
              {!!rows.length && !members && (
                <button
                  onClick={() =>
                    set(
                      rows.map((r) => ({
                        ...r,
                        cells: [r.cells[0], r.cells[2], r.cells[1]],
                      })),
                    )
                  }
                >
                  交换伤害和次数
                </button>
              )}
              {busy}
            </div>
            {!!urls.length && (
              <div>
                <div className="actions">
                  {urls.map((u, i) => (
                    <button
                      key={u}
                      onClick={() => pick(i)}
                      className={index === i ? "primary" : ""}
                    >
                      原图 {i + 1}
                    </button>
                  ))}
                </div>
                <div className="max-h-64 overflow-auto">
                  <img src={urls[index]} alt="原始截图" className="mx-auto" />
                </div>
              </div>
            )}
            {!!rows.length && (
              <>
                <p>
                  请核对全部结果。红色行表示重复、格式有误或 OCR 置信度低于
                  80%。未知昵称将新建档案。
                </p>
                <div className="scroll max-h-80">
                  <table>
                    <thead>
                      <tr>
                        <th>玩家</th>
                        {!members && (
                          <>
                            <th>累计伤害</th>
                            <th>累计次数</th>
                          </>
                        )}
                        <th>匹配</th>
                        <th>来源</th>
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => {
                        const m = match(s.members, r.cells[0].trim());
                        return (
                          <tr
                            key={i}
                            className={
                              bad(r, i) || r.confidence < 80 ? "danger" : ""
                            }
                            onFocus={() => r.image >= 0 && pick(r.image)}
                          >
                            {r.cells.slice(0, members ? 1 : 3).map((v, j) => (
                              <td key={j}>
                                <input
                                  value={v}
                                  onChange={(e) => {
                                    const a = structuredClone(rows);
                                    a[i].cells[j] = j
                                      ? clean(e.target.value)
                                      : e.target.value;
                                    set(a);
                                  }}
                                />
                              </td>
                            ))}
                            <td>
                              {dup(i)
                                ? "重复成员"
                                : m
                                  ? m.name +
                                    (m.active === null
                                      ? "（待确认）"
                                      : m.active
                                        ? ""
                                        : "（已退队）")
                                  : "新建"}
                            </td>
                            <td>
                              {r.image >= 0
                                ? "图 " +
                                  (r.image + 1) +
                                  " · " +
                                  Math.round(r.confidence) +
                                  "%"
                                : "表格"}
                            </td>
                            <td>
                              <button
                                onClick={() =>
                                  set(rows.filter((_, j) => i !== j))
                                }
                              >
                                移除
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="actions">
                  <button
                    onClick={() =>
                      set([
                        ...rows,
                        {
                          image: urls.length ? index : -1,
                          cells: ["", "", ""],
                          confidence: 100,
                        },
                      ])
                    }
                  >
                    补一行
                  </button>
                  <button
                    className="primary"
                    disabled={rows.some(bad) || !!busy}
                    onClick={commit}
                  >
                    确认导入 {rows.length} 行
                  </button>
                </div>
              </>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}
