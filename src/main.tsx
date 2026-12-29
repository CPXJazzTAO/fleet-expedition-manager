import { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  HashRouter,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  Anchor,
  Menu,
  Sun,
  Moon,
  ChartNoAxesColumn,
  PenLine,
  Layers,
  Box,
  ScrollText,
  Users,
  Settings,
  CalendarDays,
  CircleHelp,
  Plus,
} from "lucide-react";
import { newPeriod } from "./core";
import { FormulaOptions } from "./Scoring";
import { presets, sameFormula } from "./formula";
import { update, useFleet, openDB, backup } from "./store";
import { Dialog } from "./UI";
import Help, { initialHelp } from "./Help";
import Home from "./Home";
import Entry from "./Entry";
import Allocation from "./Allocation";
import { Members, Stats, History, Preferences } from "./Pages";
import "./style.css";
const pages = [
  ["/", "数据总览", ChartNoAxesColumn, Home],
  ["/entry", "远征数据录入", PenLine, Entry],
  ["/stats", "远征数据统计", Layers, Stats],
  ["/supplies", "物资分配", Box, Allocation],
  ["/history", "历史结算记录", ScrollText, History],
  ["/members", "成员管理", Users, Members],
  ["/settings", "数据备份与设置", Settings, Preferences],
] as const;
function App() {
  const { s, p, pending, notice, error } = useFleet(),
    [menu, open] = useState(false),
    [help, setHelp] = useState(initialHelp),
    [show, set] = useState(false),
    nav = useNavigate(),
    path = useLocation().pathname;
  return (
    <div className={s.light ? "app light" : "app"}>
      {menu && <div className="shade" onClick={() => open(false)} />}
      <aside className={menu ? "shown" : ""}>
        <div className="brand">
          <Anchor />
          <div>
            舰队远征<small>FLEET MANAGER</small>
          </div>
        </div>
        <nav>
          {pages.map(([url, title, Icon]) => (
            <NavLink key={url} to={url} onClick={() => open(false)}>
              <Icon />
              {title}
            </NavLink>
          ))}
        </nav>
        <div className="storage">
          <i className={error ? "failed" : ""} />
          {error ? "保存失败" : pending ? "正在保存…" : "本地存储正常"}
        </div>
        <button
          className="link copyright"
          onClick={() => {
            open(false);
            setHelp("使用许可");
          }}
        >
          © 2026 只要第二 · 使用许可
        </button>
      </aside>
      <main>
        <header>
          <button
            className="icon mobile"
            aria-label="导航菜单"
            onClick={() => open(!menu)}
          >
            <Menu />
          </button>
          <h2>{pages.find((a) => a[0] === path)?.[1] || "数据总览"}</h2>
          <label className="period">
            <CalendarDays />
            <select
              aria-label="当前统计周期"
              value={p.id}
              onChange={(e) => update((s) => (s.current = e.target.value))}
            >
              {s.periods.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" onClick={() => set(true)}>
            <Plus />
            新建周期
          </button>
          <button
            className="help-trigger"
            title="使用帮助"
            aria-label="帮助"
            onClick={() => setHelp("快速入门")}
          >
            <CircleHelp />
            <span>帮助</span>
          </button>
          <button
            className="icon gold"
            aria-label="切换主题"
            onClick={() => update((s) => (s.light = !s.light))}
          >
            {s.light ? <Moon /> : <Sun />}
          </button>
        </header>
        <section key={p.id} className="stack content">
          {error && (
            <div className="alert">
              {error}
              <button onClick={() => backup(s)}>下载备份</button>
            </div>
          )}
          {p.stale && (
            <div className="alert">
              前期数据已变动。本期仍显示原结算，请在历史结算记录中复核。
            </div>
          )}
          {p.locked && ["/entry", "/supplies"].includes(path) && (
            <div className="bar panel">
              本期已确认结算，当前为只读快照。
              <button onClick={() => nav("/history")}>管理历史</button>
            </div>
          )}
          <Routes>
            {pages.map(([url, , , Page]) => (
              <Route key={url} path={url} element={<Page />} />
            ))}
            <Route path="*" element={<Home />} />
          </Routes>
        </section>
      </main>
      {help && <Help section={help} close={() => setHelp(null)} />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {show && (
        <Dialog title="新建周期" close={() => set(false)}>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                name = String(f.get("name")).trim();
              if (!name || s.periods.some((x) => x.name === name))
                return alert("请填写不重复的周期名称");
              const x = newPeriod(name);
              x.formula = {
                ...([...presets, ...s.formulas][Number(f.get("formula"))] ??
                  s.periods.at(-1)!.formula),
              };
              x.date = String(f.get("date"));
              x.note = String(f.get("note"));
              if (f.has("copy")) {
                const last = s.periods.at(-1)!;
                x.split = last.split;
                if (last.frequency) x.frequency = { days: null };
                x.groups = last.groups.map((g, i) => ({
                  ...g,
                  stock: Math.max(
                    0,
                    g.stock -
                      (last.locked ? g.plan - last.results[i].remaining : 0),
                  ),
                  plan: 0,
                  moves: [],
                }));
              }
              update((s) => {
                s.periods.push(x);
                s.current = x.id;
              });
              set(false);
              nav("/entry");
            }}
          >
            <label>
              统计期名称
              <input
                name="name"
                required
                defaultValue={"第 " + (s.periods.length + 1) + " 期"}
              />
            </label>
            <label>
              记录日期
              <input
                type="date"
                required
                name="date"
                defaultValue={newPeriod("").date}
              />
            </label>
            <label>
              备注
              <input name="note" />
            </label>
            <p>按创建顺序续接「{s.periods.at(-1)!.name}」的累计数据。</p>
            <label>
              积分公式
              <select
                name="formula"
                defaultValue={[...presets, ...s.formulas].findIndex((f) =>
                  sameFormula(f, s.periods.at(-1)!.formula),
                )}
              >
                <FormulaOptions
                  current={s.periods.at(-1)!.formula}
                  library={s.formulas}
                />
              </select>
            </label>
            <label>
              <input name="copy" type="checkbox" />
              复制上期物资配置和剩余库存，清空计划与调整
            </label>
            <button className="primary">创建并录入</button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
const root = createRoot(document.getElementById("root")!);
openDB()
  .then(() =>
    root.render(
      <HashRouter>
        <App />
      </HashRouter>,
    ),
  )
  .catch((e) =>
    root.render(
      <div>无法打开本地数据库，原数据未覆盖。请检查存储权限。{String(e)}</div>,
    ),
  );
