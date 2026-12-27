import { type Period, type State, fmt, total, frequencyLabel } from "./core";
import { formulaLabel, unitsLabel } from "./formula";
import { download } from "./store";
type Sheet = { title: string; head: string[]; body: (string | number)[][] };
function tables(p: Period, scope: string) {
  const sections: Sheet[] = [];
  if (scope === "stats" || scope === "all")
    sections.push({
      title: "远征统计",
      head: ["玩家", "伤害变化量", "次数增加", "平均伤害（万/次）", "加权积分"],
      body: p.stats.map((r) => [
        r.name + (r.error ? "（异常）" : ""),
        r.dd ?? "—",
        r.dn ?? "—",
        fmt(r.avg),
        fmt(r.score),
      ]),
    });
  p.groups.forEach((g, i) => {
    if (!["groups", "all", g.id].includes(scope)) return;
    const { rows, weight, issue } = p.results[i];
    const body = rows.map((r) => [
      r.name,
      r.score.toFixed(2),
      String(r.k),
      fmt(r.p * 100) + "%",
      r.final,
    ]);
    body.push([
      "合计",
      fmt(total(rows, (r) => r.score)),
      "—",
      weight ? "100%" : "—",
      total(rows, (r) => r.final),
    ]);
    sections.push({
      title: "物资分配 · " + g.name + (issue ? "（" + issue + "）" : ""),
      head: ["玩家", "原始积分", "分配系数", "贡献占比", "最终数量"],
      body,
    });
  });
  if (!sections.length) throw Error("请先添加物资");
  return sections;
}
async function font() {
  const res = await fetch(new URL("./NotoSansSC.ttf", document.baseURI));
  if (!res.ok) throw Error("中文字体加载失败");
  return res.arrayBuffer();
}
// Keep long expressions readable without cutting off unbroken identifiers.
function wrapLine(text: string, measure: (s: string) => number, width: number) {
  const lines: string[] = [];
  let current = "";
  for (const c of text) {
    if (current && measure(current + c) > width) {
      lines.push(current);
      current = "";
    }
    current += c;
  }
  lines.push(current);
  return lines;
}
async function pdf(
  title: string,
  sections: Sheet[],
  file: string,
  formula: string,
) {
  const [{ jsPDF }, { autoTable }, buf] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    font(),
  ]);
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    compress: true,
    putOnlyUsedFonts: true,
  });
  const bytes = new Uint8Array(buf);
  let raw = "";
  for (let i = 0; i < bytes.length; i += 32768)
    raw += String.fromCharCode(...bytes.subarray(i, i + 32768));
  doc.addFileToVFS("Fleet.ttf", btoa(raw));
  doc.addFont("Fleet.ttf", "Fleet", "normal");
  doc.setFont("Fleet", "normal");
  doc.setFontSize(10);
  const lines = [title, formula, unitsLabel].flatMap((t) =>
    wrapLine(t, (x) => doc.getTextWidth(x), 530),
  );
  const top = 32 + lines.length * 14;
  let y = top + 6;
  for (const [i, section] of sections.entries()) {
    if (i && (y > 712 || (i === 1 && sections[0].title === "远征统计"))) {
      doc.addPage();
      y = top + 6;
    }
    doc
      .setFontSize(14)
      .setTextColor("#123855")
      .text(section.title, 32, y, { maxWidth: 530 });
    y += doc.splitTextToSize(section.title, 530).length * 18;
    autoTable(doc, {
      startY: y,
      margin: { left: 32, right: 32, top, bottom: 38 },
      head: [section.head],
      body: section.body,
      showHead: "everyPage",
      rowPageBreak: "avoid",
      theme: "striped",
      styles: {
        font: "Fleet",
        fontStyle: "normal",
        fontSize: 10,
        cellPadding: 6,
        halign: "right",
        valign: "middle",
        textColor: "#102747",
        overflow: "linebreak",
      },
      headStyles: {
        font: "Fleet",
        fontStyle: "normal",
        fillColor: "#16466a",
        textColor: "#ffffff",
      },
      columnStyles: {
        0: { cellWidth: 125 },
        1: { cellWidth: 115 },
        2: { cellWidth: 88 },
        3: { cellWidth: 120 },
      },
      didParseCell: (d) => {
        if (d.column.index === 0) d.cell.styles.halign = "left";
      },
    });
    y =
      (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 32;
  }
  for (let i = 1; i <= doc.getNumberOfPages(); i++) {
    doc.setPage(i);
    doc
      .setFont("Fleet", "normal")
      .setFontSize(10)
      .setTextColor("#435873")
      .text(lines, 32, 23, { lineHeightFactor: 1.4 });
    doc.text(i + " / " + doc.getNumberOfPages(), 560, 822, { align: "right" });
  }
  download(doc.output("blob"), file + ".pdf");
}
async function png(
  title: string,
  sections: Sheet[],
  dark: boolean,
  file: string,
  formula: string,
) {
  const face = await new FontFace("FleetReport", await font()).load();
  document.fonts.add(face);
  const bg = dark ? "#081628" : "#fff",
    fg = dark ? "#eff6ff" : "#122840",
    muted = dark ? "#bbcee3" : "#405572",
    accent = dark ? "#49e1ef" : "#006886";
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  const ctx = canvas.getContext("2d")!;
  const draw = (
    v: string | number,
    x: number,
    y: number,
    w: number,
    size: number,
    color: string,
    right = false,
  ) => {
    ctx.font = size + "px FleetReport";
    ctx.fillStyle = color;
    ctx.textAlign = right ? "right" : "left";
    ctx.textBaseline = "middle";
    ctx.fillText(String(v), x, y, w);
  };
  ctx.font = "24px FleetReport";
  const lines = wrapLine(formula, (x) => ctx.measureText(x).width, 1000);
  const top = 116 + (lines.length + 1) * 34;
  const pages: Sheet[][] = [[]];
  let h = top;
  for (const section of sections) {
    let from = 0;
    do {
      if (h + 220 > 15000) {
        pages.push([]);
        h = top;
      }
      const body = section.body.slice(
        from,
        from + Math.floor((15000 - h - 154) / 62),
      );
      pages.at(-1)!.push({ ...section, body });
      h += 154 + body.length * 62;
      from += body.length;
    } while (from < section.body.length);
  }
  for (const [page, parts] of pages.entries()) {
    canvas.height = top + total(parts, (x) => 154 + 62 * x.body.length);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1080, canvas.height);
    draw(title, 38, 54, 1000, 36, fg);
    lines.forEach((line, i) => draw(line, 38, 108 + i * 34, 1000, 24, accent));
    draw(unitsLabel, 38, 108 + lines.length * 34, 1000, 22, muted);
    let y = top - 21;
    for (const a of parts) {
      draw(a.title, 38, y + 28, 1000, 30, accent);
      y += 66;
      const xs = [40, 460, 617, 878, 1038],
        widths = [190, 205, 140, 242, 145];
      [a.head, ...a.body].forEach((row, i) => {
        ctx.fillStyle = !i
          ? dark
            ? "#18415f"
            : "#dfeef8"
          : i % 2
            ? bg
            : dark
              ? "#10253d"
              : "#f2f6fa";
        ctx.fillRect(24, y, 1032, 62);
        row.forEach((v, j) =>
          draw(
            v,
            xs[j],
            y + 30,
            widths[j],
            i ? 26 : 24,
            !i ? muted : j === 4 && dark ? "#ffd074" : fg,
            j > 0,
          ),
        );
        y += 62;
      });
      y += 26;
    }
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve),
    );
    if (!blob) throw Error("浏览器内存不足，请按物资分别导出");
    download(blob, file + (pages.length > 1 ? "-" + (page + 1) : "") + ".png");
  }
  document.fonts.delete(face);
}
export async function report(
  s: State,
  p: Period,
  scope: string,
  type: string,
  dark: boolean,
) {
  const sections = tables(p, scope),
    title = [
      s.fleet,
      p.name,
      p.date,
      p.locked ? "已结算" : "草稿",
      p.stale ? "待复核" : "",
    ]
      .filter(Boolean)
      .join(" · ");
  const file =
    title +
    "-" +
    (scope === "all"
      ? "完整报表"
      : scope === "groups"
        ? "物资分配"
        : sections[0].title);
  const formula = [
    formulaLabel(p.formula),
    scope !== "stats" && frequencyLabel(p),
  ]
    .filter(Boolean)
    .join("　·　");
  if (type === "PDF") return pdf(title, sections, file, formula);
  if (type === "PNG") return png(title, sections, dark, file, formula);
  const data = [
    [title],
    [formula],
    [unitsLabel],
    ...sections.flatMap((a) => [[a.title], a.head, ...a.body, []]),
  ];
  if (type === "群聊文本") return data.map((row) => row.join("　")).join("\n");
  if (type === "CSV") {
    const csv = data
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              (typeof v === "string" && /^\s*[=@+\-]/.test(v) ? "'" : "") +
              String(v).replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    return download(
      new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
      file + ".csv",
    );
  }
  const x = await import("xlsx"),
    book = x.utils.book_new();
  sections.forEach((a, i) => {
    const sheet = x.utils.aoa_to_sheet([
      [title],
      [formula],
      [unitsLabel],
      [a.title],
      a.head,
      ...a.body,
    ]);
    sheet["!merges"] = [0, 1, 2, 3].map((r) => ({
      s: { r, c: 0 },
      e: { r, c: 4 },
    }));
    sheet["!cols"] = [28, 22, 16, 24, 16].map((wch) => ({ wch }));
    x.utils.book_append_sheet(
      book,
      sheet,
      i + 1 + "-" + a.title.replace(/[\\/?*:[\]]/g, "-").slice(0, 24),
    );
  });
  x.writeFile(book, file + ".xlsx");
}
