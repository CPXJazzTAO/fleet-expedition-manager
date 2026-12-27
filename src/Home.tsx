import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  Swords,
  Crosshair,
  Box,
  ChartNoAxesColumn,
  Trophy,
  TrendingUp,
  ChartPie,
  Plus,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { fmt, summary, total } from "./core";
import { useFleet } from "./store";
import { Export, HistoryButton } from "./UI";
const colors = [
  "#28d8ee",
  "#8583ff",
  "#48d6b9",
  "#ffca66",
  "#f58eae",
  "#61a6ff",
];
function Trend({ data }: { data: { name: string; value: number | null }[] }) {
  if (!data.some((x) => x.value !== null))
    return (
      <div className="plot empty">
        <ChartNoAxesColumn />
        暂无趋势数据
      </div>
    );
  return (
    <div className="graph">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <CartesianGrid
            vertical={false}
            stroke="var(--line)"
            strokeDasharray="5 5"
          />
          <XAxis dataKey="name" tick={{ fontSize: 12, fill: "var(--muted)" }} />
          <YAxis
            width={72}
            tick={{ fontSize: 11, fill: "var(--muted)" }}
            tickFormatter={(x) =>
              Intl.NumberFormat("zh-CN", { notation: "compact" }).format(x)
            }
          />
          <Tooltip
            formatter={(v) => fmt(Number(v))}
            contentStyle={{
              background: "var(--surface)",
              border: "1px solid var(--line)",
            }}
          />
          <Area
            name="数值"
            type="linear"
            dataKey="value"
            stroke={colors[0]}
            strokeWidth={2}
            fill={colors[0]}
            fillOpacity={0.14}
            dot={{ r: 4 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
const ranks = ["avg", "score", "dn"] as const;
export default function Home() {
  const { s, p } = useFleet(),
    nav = useNavigate(),
    [rank, set] = useState(0),
    [metric, change] = useState("avg"),
    [person, pick] = useState("");
  const key = ranks[rank],
    id = person || s.members[0]?.id;
  const a = summary(p.stats),
    cycles = s.periods.slice(0, s.periods.indexOf(p) + 1);
  const ranked = p.stats
    .filter((r) => r.avg != null && r[key] != null)
    .sort((a, b) => b[key]! - a[key]!);
  const pie = p.groups
    .map((g, i) => ({
      name: g.name,
      value: total(p.results[i].rows, (r) => r.final),
    }))
    .filter((x) => x.value);
  const metrics = [
    [Users, "舰队人数", p.size, "", "本期活跃", a.active],
    [Swords, "新增远征", fmt(a.n, 0), "次", "新增伤害", fmt(a.d, 0)],
    [Crosshair, "平均伤害", fmt(a.avg), "万/次", "最高平均", fmt(a.highest)],
    [
      Box,
      "待分配物资",
      fmt(
        total(p.groups, (g) => g.stock - (p.locked ? g.plan : 0)),
        0,
      ),
      "件",
      "物资种类",
      p.groups.length,
    ],
  ] as const;
  return (
    <>
      <div className="banner" role="img" aria-label="舰队在海上航行" />
      <div className="bar">
        <div className="actions">
          <h1>{s.fleet}</h1>
          <span className="badge">● {p.locked ? "已结算" : "草稿"}</span>
          <span className="date">{p.date || "日期待补"}</span>
        </div>
        <div className="actions">
          <button
            className="primary"
            onClick={() => nav(p.locked ? "/stats" : "/entry")}
          >
            <Plus />
            {p.locked ? "查看统计" : "录入远征数据"}
          </button>
          <Export />
        </div>
      </div>
      <div className="metrics">
        {metrics.map(([Icon, label, value, unit, sub, num], i) => (
          <div className="panel metric" key={label}>
            <div
              style={{ color: [colors[0], colors[2], "#b099ff", colors[3]][i] }}
            >
              <Icon />
            </div>
            <div>
              {label}
              <strong className={i === 3 ? "gold" : ""}>
                {value} <small>{unit}</small>
              </strong>
              <p>
                {sub}　{num}
              </p>
            </div>
          </div>
        ))}
      </div>
      <div className="charts">
        <div className="panel">
          <div className="bar">
            <h2>
              <ChartNoAxesColumn />
              历史伤害趋势
            </h2>
            <select
              aria-label="伤害指标"
              value={metric}
              onChange={(e) => change(e.target.value)}
            >
              <option value="avg">平均伤害</option>
              <option value="d">新增伤害</option>
            </select>
          </div>
          <Trend
            data={cycles.map((x) => {
              const a = summary(x.stats);
              return {
                name: x.name,
                value: metric === "avg" ? a.avg : a.active ? a.d : null,
              };
            })}
          />
        </div>
        <div className="panel">
          <div className="bar">
            <h2>
              <Trophy />
              成员排行榜
            </h2>
            <div className="tabs">
              {["平均伤害", "加权积分", "远征次数"].map((label, i) => (
                <button
                  key={label}
                  className={rank === i ? "primary" : ""}
                  onClick={() => set(i)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {!ranked.length ? (
            <div className="empty">
              <Trophy />
              暂无排行榜数据
            </div>
          ) : (
            <div className="rank">
              {ranked.map((r, i) => (
                <div key={r.id}>
                  <b>{i + 1}</b>
                  <HistoryButton
                    label={r.name}
                    m={s.members.find((x) => x.id === r.id)!}
                  />
                  <div
                    style={{
                      width: (r[key]! / (ranked[0][key] || 1)) * 100 + "%",
                    }}
                  />
                  <span>{fmt(r[key], rank === 2 ? 0 : 2)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="panel">
          <div className="bar">
            <h2>
              <TrendingUp />
              个人成长趋势
            </h2>
            <select
              value={id || ""}
              aria-label="选择成员"
              onChange={(e) => pick(e.target.value)}
            >
              {!s.members.length && <option value="">平均伤害</option>}
              {s.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} · 万/次
                </option>
              ))}
            </select>
          </div>
          <Trend
            data={cycles.map((x) => ({
              name: x.name,
              value: x.stats.find((r) => r.id === id)?.avg ?? null,
            }))}
          />
        </div>
        <div className="panel">
          <h2>
            <ChartPie />
            物资分配占比
          </h2>
          {!pie.length ? (
            <div className="empty">
              <ChartPie />
              暂无分配数据
            </div>
          ) : (
            <div className="pie">
              <PieChart width={166} height={166}>
                <Pie
                  data={pie}
                  dataKey="value"
                  innerRadius={46}
                  outerRadius={75}
                >
                  {pie.map((r, i) => (
                    <Cell key={i} fill={colors[i % 6]} />
                  ))}
                </Pie>
              </PieChart>
              <div>
                {pie.map((x, i) => (
                  <p key={i}>
                    <span style={{ color: colors[i % 6] }}>●</span> {x.name}　
                    {fmt((100 * x.value) / total(pie, (r) => r.value))}%
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
