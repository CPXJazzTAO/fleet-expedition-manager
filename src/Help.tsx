import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Users,
  ClipboardList,
  PackageCheck,
  DatabaseBackup,
  ChevronRight,
  Download,
} from "lucide-react";
import { Dialog } from "./UI";
import { download, toast } from "./store";
import license from "../LICENSE?raw";

const sections = ["快速入门", "常见问题", "使用许可"] as const;
export type HelpSection = (typeof sections)[number];
const key =
  "FleetExpedition:guide:" + location.pathname.replace(/index\.html$/, "");

function preference() {
  try {
    return localStorage.getItem(key);
  } catch {
    // Storage restrictions should never prevent startup.
  }
  return null;
}

export function initialHelp(): HelpSection | null {
  return preference() === "dismissed" ? null : "快速入门";
}

const steps = [
  [
    Users,
    "建立成员档案",
    "每个账号建一份档案。改名时编辑原档案，历史数据会保留。",
    "/members",
  ],
  [
    ClipboardList,
    "录入累计数据",
    "填入记录日期、累计总伤害和次数。没有上期数据时，可选「仅建基准」。",
    "/entry",
  ],
  [
    PackageCheck,
    "分配物资",
    "核对统计后，勾选成员并填写发放量。草稿自动保存，确认结算后锁定。",
    "/supplies",
  ],
  [
    DatabaseBackup,
    "备份到本机",
    "数据只保存在当前浏览器。换设备或清理浏览器前，请用「一键备份 JSON」。",
    "/settings",
  ],
] as const;

const questions = [
  [
    "主页的「草稿」是什么意思？",
    "草稿会自动保存在当前浏览器，可以继续修改、导出报表或新建下一期。分配完成后，在「物资分配」打开「分配预览」，点击「确认结算」锁定本期。",
  ],
  [
    "怎样开始下一期？",
    "点击页面顶部的「新建周期」，填好名称和记录日期。系统按创建顺序读取紧邻上期的累计数据，勾选复制选项还能沿用上期的物资配置。",
  ],
  [
    "为什么平均伤害和积分显示为横线？",
    "系统按相邻两期的累计差值计算。本期没有新增次数、仅建基准或数据异常时，没有有效均伤。请先检查录入页的提示。只有确认上期为零时，才选择「上期为 0」。",
  ],
  [
    "如何导入截图或表格？",
    "在「远征数据录入」点击「导入数据 / OCR」，选择截图或表格，也可粘贴 Excel 内容。核对昵称、伤害、次数和重复提示后再确认。",
  ],
  [
    "如何查看排名或更改积分公式？",
    "在「远征数据统计」点击表头排序，点击玩家查看个人历史。默认积分为本期平均伤害（万/次）的平方根。可选择预设或保存自定义公式，变更会更新本期草稿。",
  ],
  [
    "自动系数和手填系数怎样配合？",
    "勾选「按远征次数自动填系数」后，有效新增次数除以两期相隔天数。例如 40 天新增 20 次，系数是 0.5。天数可手填。启用多物资均分还会除以申请组数。个人手填系数优先，清空即恢复自动值。",
  ],
  [
    "结算后发现数据有误怎么办？",
    "先备份 JSON，再到「历史结算记录」选择「解锁重算」。修改后检查后续周期的待复核提示，按时间顺序重新核对并确认结算。",
  ],
  [
    "如何换设备或恢复数据？",
    "在旧设备打开「数据备份与设置」，下载 JSON。在新设备选择「导入备份」，核对成员和周期后确认恢复。恢复会替换全部本地记录，请先备份现有数据。",
  ],
];

export default function Help({
  section,
  close,
}: {
  section: HelpSection;
  close: () => void;
}) {
  const [active, choose] = useState(section);
  const [showAgain, setShowAgain] = useState(() => preference() === "always");
  const navigate = useNavigate();
  function finish() {
    try {
      localStorage.setItem(key, showAgain ? "always" : "dismissed");
    } catch {
      toast("无法保存弹窗偏好，下次进入可能再次显示。");
    }
    close();
  }
  return (
    <Dialog title="舰队远征管理系统" close={finish}>
      <div className="help-guide">
        <div className="help-sections" role="group" aria-label="帮助主题">
          {sections.map((item) => (
            <button
              key={item}
              aria-pressed={item === active}
              onClick={() => choose(item)}
            >
              {item}
            </button>
          ))}
        </div>
        <div
          className="help-body"
          key={active}
          tabIndex={0}
          aria-label={active}
          role="region"
        >
          {active === "快速入门" &&
            steps.map(([Icon, title, description, path]) => (
              <button
                className="guide-step"
                key={path}
                onClick={() => {
                  finish();
                  navigate(path);
                }}
              >
                <Icon />
                <span>
                  <strong>{title}</strong>
                  <span>{description}</span>
                </span>
                <ChevronRight />
              </button>
            ))}
          {active === "常见问题" &&
            questions.map(([q, a]) => (
              <details key={q}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          {active === "使用许可" && (
            <div className="license-copy">
              {license
                .trim()
                .split(/\r?\n\r?\n/)
                .map((block) => {
                  const [heading, ...lines] = block.split(/\r?\n/);
                  return (
                    <div key={heading}>
                      <strong>{heading}</strong>
                      {lines.map((line) => (
                        <p key={line}>{line}</p>
                      ))}
                    </div>
                  );
                })}
              <button
                className="link"
                onClick={() =>
                  download(
                    new Blob([license], { type: "text/plain;charset=utf-8" }),
                    "LICENSE.txt",
                  )
                }
              >
                <Download />
                下载许可全文
              </button>
            </div>
          )}
        </div>
        <div className="help-credits">
          <button className="link" onClick={() => choose("使用许可")}>
            © 2026 只要第二
          </button>
          <span>个人免费使用 · 允许二次开发 · 禁止商用及盈利</span>
        </div>
        <div className="bar">
          <label>
            <input
              type="checkbox"
              checked={showAgain}
              onChange={(e) => setShowAgain(e.target.checked)}
            />
            每次进入时显示介绍
          </label>
          <button className="primary" onClick={finish}>
            我知道了
          </button>
        </div>
      </div>
    </Dialog>
  );
}
