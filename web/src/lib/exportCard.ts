/**
 * Client-side publication-grade PNG poster exporters (zero external dependencies).
 * Produces crisp 1200x675 shareable cards inspired by India in Pixels visual essays.
 */

export interface PosterPayload {
  kicker: string;
  headline: string;
  bigNumber: string;
  bigUnit: string;
  subline: string;
  rows: Array<{ label: string; value: string; ratio: number; highlight?: boolean }>;
  footerSource: string;
  accent?: string;
}

export function downloadStoryPosterPng(filename: string, data: PosterPayload): void {
  const W = 1200;
  const H = 675;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const accent = data.accent ?? "#E8C77B";

  // Matte editorial dark canvas
  ctx.fillStyle = "#0F1115";
  ctx.fillRect(0, 0, W, H);

  // Subtle geometric pixel grid texture (tasteful nod to India in Pixels)
  ctx.fillStyle = "rgba(255,255,255,0.025)";
  for (let x = 40; x < W - 20; x += 28) {
    for (let y = 40; y < H - 20; y += 28) {
      ctx.fillRect(x, y, 2, 2);
    }
  }

  // Outer hairline frame
  ctx.strokeStyle = "#262B34";
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, W - 64, H - 64);

  // Top accent rule
  ctx.fillStyle = accent;
  ctx.fillRect(64, 68, 56, 4);

  // Kicker
  ctx.fillStyle = accent;
  ctx.font = "600 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(data.kicker.toUpperCase(), 64, 108);

  // Headline (wrapped cleanly)
  ctx.fillStyle = "#EDEDEE";
  ctx.font = "700 40px system-ui, -apple-system, Segoe UI, sans-serif";
  const words = data.headline.split(" ");
  let line = "";
  let y = 166;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > W - 128 && line) {
      ctx.fillText(line, 64, y);
      line = w;
      y += 48;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, 64, y);

  // Big hero metric block on left
  const heroY = Math.max(270, y + 66);
  ctx.fillStyle = accent;
  ctx.font = "700 84px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(data.bigNumber, 64, heroY);

  ctx.fillStyle = "#EDEDEE";
  ctx.font = "500 22px system-ui, -apple-system, Segoe UI, sans-serif";
  ctx.fillText(data.bigUnit, 64, heroY + 38);

  ctx.fillStyle = "#8E95A2";
  ctx.font = "400 17px system-ui, -apple-system, Segoe UI, sans-serif";
  const subWords = data.subline.split(" ");
  let sLine = "";
  let sy = heroY + 74;
  for (const w of subWords) {
    const test = sLine ? `${sLine} ${w}` : w;
    if (ctx.measureText(test).width > 420 && sLine) {
      ctx.fillText(sLine, 64, sy);
      sLine = w;
      sy += 24;
    } else {
      sLine = test;
    }
  }
  if (sLine) ctx.fillText(sLine, 64, sy);

  // Proportional bars on right
  const barX = 540;
  const barMaxW = 520;
  let ry = Math.max(255, y + 52);
  for (const row of data.rows.slice(0, 6)) {
    ctx.fillStyle = row.highlight ? "#EDEDEE" : "#C4C9D4";
    ctx.font = `${row.highlight ? "600" : "400"} 17px system-ui, -apple-system, Segoe UI, sans-serif`;
    ctx.fillText(row.label, barX, ry);

    ctx.fillStyle = row.highlight ? accent : "#C4C9D4";
    ctx.font = "600 17px ui-monospace, SFMono-Regular, Menlo, monospace";
    const valW = ctx.measureText(row.value).width;
    ctx.fillText(row.value, barX + barMaxW - valW, ry);

    // Track
    ctx.fillStyle = "#1B2029";
    ctx.fillRect(barX, ry + 10, barMaxW, 14);

    // Fill
    const clamped = Math.max(0.02, Math.min(1, row.ratio));
    ctx.fillStyle = row.highlight ? accent : "#3A4958";
    ctx.fillRect(barX, ry + 10, barMaxW * clamped, 14);

    ry += 50;
  }

  // Footer
  ctx.strokeStyle = "#262B34";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, H - 82);
  ctx.lineTo(W - 64, H - 82);
  ctx.stroke();

  ctx.fillStyle = "#8E95A2";
  ctx.font = "400 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(`Source: ${data.footerSource}`, 64, H - 52);

  ctx.fillStyle = "#EDEDEE";
  ctx.font = "700 16px ui-monospace, SFMono-Regular, Menlo, monospace";
  const brand = "cavea.in";
  ctx.fillText(brand, W - 64 - ctx.measureText(brand).width, H - 52);

  const a = document.createElement("a");
  a.download = filename;
  a.href = canvas.toDataURL("image/png");
  a.click();
}

export function downloadSvgMapPosterPng(
  svgEl: SVGSVGElement,
  filename: string,
  title: string,
  subtitle: string,
  legendText: string
): void {
  const W = 1400;
  const H = 820;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("width", "1280");
  clone.setAttribute("height", "640");
  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    ctx.fillStyle = "#0F1115";
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "#262B34";
    ctx.lineWidth = 2;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    ctx.fillStyle = "#E8C77B";
    ctx.font = "600 14px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText("CAVEA.IN · GLOBAL ATLAS", 56, 62);

    ctx.fillStyle = "#EDEDEE";
    ctx.font = "700 32px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.fillText(title, 56, 102);

    ctx.fillStyle = "#8E95A2";
    ctx.font = "400 16px system-ui, -apple-system, Segoe UI, sans-serif";
    ctx.fillText(subtitle, 56, 128);

    ctx.drawImage(img, 60, 144, 1280, 610);

    ctx.fillStyle = "#8E95A2";
    ctx.font = "400 13px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(legendText, 56, H - 36);

    const brand = "cavea.in · Official India composite boundary";
    ctx.fillStyle = "#C4C9D4";
    ctx.fillText(brand, W - 56 - ctx.measureText(brand).width, H - 36);

    URL.revokeObjectURL(url);
    const a = document.createElement("a");
    a.download = filename;
    a.href = canvas.toDataURL("image/png");
    a.click();
  };
  img.src = url;
}
