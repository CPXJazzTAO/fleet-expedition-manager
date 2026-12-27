import Dexie, { type Table } from "dexie";
import { useSyncExternalStore } from "react";
import {
  init,
  recalc,
  selected,
  validate,
  type State,
  type Period,
} from "./core";
const db = new Dexie(
  "FleetExpedition:" + location.pathname.replace(/index\.html$/, ""),
);
db.version(1).stores({ fleet: "key" });
const table: Table<{ key: string; rev: number; data: State }, string> =
  db.table("fleet");
let state: State,
  rev = 0,
  pending = 0,
  error = "",
  notice = "",
  timer = 0;
let snapshot: {
  s: State;
  p: Period;
  prev?: Period;
  pending: number;
  error: string;
  notice: string;
};
const listeners = new Set<() => void>();
function notify() {
  const p = selected(state);
  snapshot = {
    s: state,
    p,
    prev: state.periods[state.periods.indexOf(p) - 1],
    pending,
    error,
    notice,
  };
  listeners.forEach((fn) => fn());
}
export function toast(msg: string) {
  notice = msg;
  notify();
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    notice = "";
    notify();
  }, 3000);
}
export async function openDB() {
  const item = await table.get("main");
  state = item ? validate(item.data) : recalc(init());
  rev = item?.rev ?? 0;
  notify();
}
export const useFleet = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => snapshot,
  );
let queue = Promise.resolve();
export function update(fn: (s: State, p: Period) => void, archive = false) {
  if (error) {
    alert(error);
    return false;
  }
  const s = structuredClone(state);
  fn(s, selected(s));
  const old = state;
  state = recalc(s);
  pending++;
  notify();
  queue = queue.then(async () => {
    try {
      if (error) return;
      await db.transaction("rw", table, async () => {
        const current = await table.get("main");
        if ((current?.rev ?? 0) !== rev)
          throw Error("其他标签页已更新，请导出当前备份后刷新");
        if (archive) await table.put({ key: "previous", rev, data: old });
        await table.put({ key: "main", rev: rev + 1, data: s });
      });
      rev++;
    } catch (e) {
      error = "本地保存失败，请立即导出备份。" + String(e);
    } finally {
      pending--;
      notify();
    }
  });
  return true;
}
export async function previous() {
  return (await table.get("previous"))?.data;
}
export async function saved() {
  await queue;
  if (!error) toast("已保存到本地数据库");
}
window.addEventListener("beforeunload", (e) => {
  if (pending || error) {
    e.preventDefault();
    e.returnValue = true;
  }
});
export function impact(s: State, index: number) {
  return s.periods.slice(index + 1).forEach((x) => {
    if (x.locked) x.stale = true;
  });
}
export function warning(s: State, index: number) {
  const names = s.periods.slice(index + 1).map((p) => p.name);
  return names.length
    ? "\n影响后续周期：" +
        names.join("、") +
        "。草稿将重算，已结算结果保留并标记待复核。"
    : "";
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name.replace(/[\\/:*?"<>|]/g, "-");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function backup(s: State) {
  download(
    new Blob([JSON.stringify(s, null, 2)], { type: "application/json" }),
    "backup-" + s.fleet + "-" + Date.now() + ".json",
  );
}
