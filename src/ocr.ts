import { createWorker, OEM, PSM } from "tesseract.js";
export async function recognize(files: File[], status: (s: string) => void) {
  const path = new URL("./ocr/", document.baseURI).href;
  let idx = 0;
  const w = await createWorker(["chi_sim", "eng"], OEM.LSTM_ONLY, {
    workerPath: path + "worker.min.js",
    corePath: path.slice(0, -1),
    langPath: path,
    cachePath: "fleet-v1",
    logger: (m) =>
      status(
        "识别图片 " +
          (idx + 1) +
          " / " +
          files.length +
          " · " +
          Math.round(m.progress * 100) +
          "%",
      ),
  });
  const lines: { cells: string[]; confidence: number; image: number }[] = [];
  try {
    await w.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: "1",
    });
    for (const file of files) {
      const image = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = image.width + 64;
      canvas.height = image.height + 64;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 32, 32);
      const pixels = ctx.getImageData(32, 32, image.width, image.height).data;
      let luma = 0;
      for (let i = 0; i < pixels.length; i += 16) luma += pixels[i + 1];
      ctx.filter =
        (luma / (pixels.length / 16) < 125 ? "invert(1) " : "") +
        "grayscale(1) contrast(160%)";
      ctx.drawImage(image, 32, 32);
      image.close();
      const { data } = await w.recognize(
        canvas,
        {},
        { blocks: true, text: true },
      );
      const before = lines.length;
      for (const b of data.blocks ?? [])
        for (const p of b.paragraphs)
          for (const l of p.lines) {
            const raw = l.text.trim().replace(/[,，](?=\d{3}\b)/g, "");
            const m = raw.match(/^(.*?)\s+(\d+)\s+(\d+)\s*$/);
            if (!raw || (!m && /累计|次数|伤害/.test(raw))) continue;
            lines.push({
              cells: m ? [m[1].replace(/\s+/g, ""), m[2], m[3]] : [raw, "", ""],
              confidence: m
                ? Math.min(l.confidence, ...l.words.map((x) => x.confidence))
                : 0,
              image: idx,
            });
          }
      if (before === lines.length)
        lines.push({
          cells: [data.text.trim(), "", ""],
          confidence: 0,
          image: idx,
        });
      idx++;
    }
    return lines;
  } finally {
    await w.terminate();
  }
}
