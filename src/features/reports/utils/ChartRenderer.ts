/**
 * ChartRenderer — Canvas 2D, không phụ thuộc thư viện ngoài.
 * Render stacked bar, grouped bar, pie chart → base64 PNG.
 * Phong cách khớp với ảnh mẫu báo cáo.
 */

// ── Types ─────────────────────────────────────────────────────────────────────

export interface IBarDataset {
  label: string;
  values: number[];
  color: string;
}

export interface IPieSlice {
  label: string;
  value: number;
  color: string;
}

// ── Palette (khớp ảnh mẫu) ───────────────────────────────────────────────────

export const REPORT_PALETTE = {
  tealDark: "#1a5276",
  orange:   "#e07b39",
  tealMid:  "#2e86c1",
  tealLight:"#5dade2",
  green:    "#27ae60",
  purple:   "#8e44ad",
  red:      "#c0392b",
  yellow:   "#d4ac0d",
  buPalette: ["#1a5276", "#e07b39", "#27ae60", "#2e86c1", "#8e44ad", "#95a5a6"],
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width * 2;   // retina
  canvas.height = height * 2;
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  return canvas;
}

function getCtx(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  return canvas.getContext("2d")!;
}

function fillTextTruncated(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
): void {
  let t = text;
  while (t.length > 1 && ctx.measureText(t).width > maxWidth) {
    t = t.slice(0, -1);
  }
  if (t !== text) t = t.slice(0, -1) + "…";
  ctx.fillText(t, x, y);
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  maxVal: number,
  pl: number, pr: number, pt: number, pb: number,
  W: number, H: number,
  gridLines = 5,
): { chartX: number; chartY: number; chartW: number; chartH: number } {
  const chartX = pl;
  const chartY = pt;
  const chartW = W - pl - pr;
  const chartH = H - pt - pb;

  ctx.strokeStyle = "#e0e0e0";
  ctx.lineWidth = 0.5;
  ctx.setLineDash([]);

  ctx.beginPath();
  ctx.moveTo(chartX, chartY);
  ctx.lineTo(chartX, chartY + chartH);
  ctx.stroke();

  for (let i = 0; i <= gridLines; i++) {
    const yPos = chartY + chartH - (i / gridLines) * chartH;
    const val = Math.round((i / gridLines) * maxVal);

    ctx.strokeStyle = "#e0e0e0";
    ctx.lineWidth = 0.5;
    ctx.beginPath();
    ctx.moveTo(chartX, yPos);
    ctx.lineTo(chartX + chartW, yPos);
    ctx.stroke();

    ctx.fillStyle = "#888";
    ctx.font = "10px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(String(val), chartX - 4, yPos + 3.5);
  }

  return { chartX, chartY, chartW, chartH };
}

function drawLegend(
  ctx: CanvasRenderingContext2D,
  datasets: { label: string; color: string }[],
  W: number,
  legendY: number,
): void {
  const SWATCH = 12;
  const GAP = 6;

  ctx.font = "11px Segoe UI, Arial, sans-serif";
  const itemWidths = datasets.map((d) => SWATCH + GAP + ctx.measureText(d.label).width + 20);
  const totalW = itemWidths.reduce((a, b) => a + b, 0);
  let x = (W - totalW) / 2;

  datasets.forEach((d, i) => {
    ctx.fillStyle = d.color;
    ctx.fillRect(x, legendY - 9, SWATCH, 10);
    ctx.fillStyle = "#374151";
    ctx.textAlign = "left";
    ctx.fillText(d.label, x + SWATCH + GAP, legendY + 1);
    x += itemWidths[i];
  });
}

// ── Stacked Bar Chart (cho nhân sự) ───────────────────────────────────────────

export function renderStackedBarChart(params: {
  categories: string[];
  datasets: IBarDataset[];
  title: string;
  width?: number;
  height?: number;
}): string {
  const W = params.width || 700;
  const H = params.height || 320;
  const canvas = createCanvas(W, H);
  const ctx = getCtx(canvas);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#111827";
  ctx.font = "bold 14px Segoe UI, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(params.title, W / 2, 20);

  const n = params.categories.length;
  const ds = params.datasets;

  let maxVal = 0;
  for (let ci = 0; ci < n; ci++) {
    const stackSum = ds.reduce((s, d) => s + (d.values[ci] || 0), 0);
    if (stackSum > maxVal) maxVal = stackSum;
  }
  maxVal = Math.ceil(maxVal * 1.15) || 8;

  const LABEL_MAX_LEN = Math.max(...params.categories.map((c) => c.length));
  const ROTATE_LABELS = LABEL_MAX_LEN > 6 || n > 10;
  const PL = 42, PR = 16, PT = 36;
  const LEGEND_H = Math.ceil(ds.length / 3) * 24 + 10;
  const X_LABEL_H = ROTATE_LABELS ? 55 : 22;
  const PB = X_LABEL_H + LEGEND_H;

  const { chartX, chartY, chartW, chartH } = drawGrid(ctx, maxVal, PL, PR, PT, PB, W, H);

  const barW = Math.min((chartW / Math.max(n, 1)) * 0.55, 30);
  const groupW = chartW / Math.max(n, 1);

  for (let ci = 0; ci < n; ci++) {
    const x = chartX + ci * groupW + (groupW - barW) / 2;
    let stackTop = chartY + chartH;

    ds.forEach((dataset) => {
      const val = dataset.values[ci] || 0;
      if (val === 0) return;
      const barH = (val / maxVal) * chartH;
      const y = stackTop - barH;

      ctx.fillStyle = dataset.color;
      ctx.fillRect(x, y, barW, barH);

      if (barH > 14) {
        ctx.fillStyle = "#fff";
        ctx.font = "bold 9px Segoe UI, Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(val), x + barW / 2, y + barH / 2 + 3.5);
      }

      stackTop = y;
    });

    const catX = chartX + ci * groupW + groupW / 2;
    const catY = chartY + chartH + (ROTATE_LABELS ? 6 : 11);
    ctx.save();
    ctx.fillStyle = "#4b5563";
    ctx.font = "9.5px Segoe UI, Arial, sans-serif";
    ctx.textAlign = ROTATE_LABELS ? "right" : "center";
    ctx.translate(catX, catY);
    if (ROTATE_LABELS) ctx.rotate(-Math.PI / 4);
    fillTextTruncated(ctx, params.categories[ci], 0, 0, ROTATE_LABELS ? 50 : groupW - 2);
    ctx.restore();
  }

  const rows = Math.ceil(ds.length / 3);
  const perRow = Math.ceil(ds.length / rows);
  ds.forEach((d, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    ctx.font = "10px Segoe UI, Arial, sans-serif";
    const rowW = W / perRow;
    const lx = col * rowW + rowW * 0.05;
    const ly = H - LEGEND_H + row * 22 + 14;
    ctx.fillStyle = d.color;
    ctx.fillRect(lx, ly - 9, 12, 10);
    ctx.fillStyle = "#374151";
    ctx.textAlign = "left";
    fillTextTruncated(ctx, d.label, lx + 15, ly, rowW * 0.9 - 15);
  });

  return canvas.toDataURL("image/png");
}

// ── Grouped Bar Chart (cho trạng thái dự án) ──────────────────────────────────

export function renderBarChart(params: {
  categories: string[];
  datasets: IBarDataset[];
  title: string;
  width?: number;
  height?: number;
}): string {
  const W = params.width || 700;
  const H = params.height || 320;
  const canvas = createCanvas(W, H);
  const ctx = getCtx(canvas);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#111827";
  ctx.font = "bold 14px Segoe UI, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(params.title, W / 2, 20);

  const n = params.categories.length;
  const ds = params.datasets;
  const allVals = ds.flatMap((d) => d.values);
  const maxVal = Math.ceil(Math.max(...allVals, 1) * 1.2);

  const LEGEND_H = Math.ceil(ds.length / 3) * 20 + 14;
  const PL = 42, PR = 16, PT = 36, PB = 28 + LEGEND_H;

  const { chartX, chartY, chartW, chartH } = drawGrid(ctx, maxVal, PL, PR, PT, PB, W, H);

  const groupW = chartW / Math.max(n, 1);
  const barW = Math.min((groupW * 0.8) / Math.max(ds.length, 1), 24);
  const groupBarW = barW * ds.length;
  const groupPad = (groupW - groupBarW) / 2;

  ds.forEach((dataset, di) => {
    dataset.values.forEach((val, ci) => {
      if (val === 0) return;
      const barH = (val / maxVal) * chartH;
      const x = chartX + ci * groupW + groupPad + di * barW;
      const y = chartY + chartH - barH;

      ctx.fillStyle = dataset.color;
      const r = Math.min(3, barH / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + barW - r, y);
      ctx.arcTo(x + barW, y, x + barW, y + r, r);
      ctx.lineTo(x + barW, y + barH);
      ctx.lineTo(x, y + barH);
      ctx.lineTo(x, y + r);
      ctx.arcTo(x, y, x + r, y, r);
      ctx.closePath();
      ctx.fill();

      if (barH > 12) {
        ctx.fillStyle = "#fff";
        ctx.font = "bold 9px Segoe UI, Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(String(val), x + barW / 2, y + barH / 2 + 3.5);
      }
    });
  });

  params.categories.forEach((cat, ci) => {
    const x = chartX + ci * groupW + groupW / 2;
    ctx.fillStyle = "#4b5563";
    ctx.font = "10px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "center";
    fillTextTruncated(ctx, cat, x, chartY + chartH + 14, groupW - 4);
  });

  drawLegend(ctx, ds, W, H - LEGEND_H / 2 + 2);

  return canvas.toDataURL("image/png");
}

// ── Pie Chart ─────────────────────────────────────────────────────────────────

export function renderPieChart(params: {
  slices: IPieSlice[];
  title: string;
  width?: number;
  height?: number;
}): string {
  const W = params.width || 520;
  const H = params.height || 340;
  const canvas = createCanvas(W, H);
  const ctx = getCtx(canvas);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#111827";
  ctx.font = "bold 14px Segoe UI, Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(params.title, W / 2, 22);

  const total = params.slices.reduce((s, sl) => s + sl.value, 0) || 1;

  const LEGEND_ROWS = Math.ceil(params.slices.length / 3);
  const LEGEND_H = LEGEND_ROWS * 20 + 12;
  const pieH = H - 38 - LEGEND_H;
  const radius = Math.min(W / 2, pieH / 2) - 10;
  const cx = W / 2;
  const cy = 38 + pieH / 2;

  ctx.shadowColor = "rgba(0,0,0,0.08)";
  ctx.shadowBlur = 8;

  let startAngle = -Math.PI / 2;
  params.slices.forEach((slice) => {
    const angle = (slice.value / total) * 2 * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, startAngle, startAngle + angle);
    ctx.closePath();
    ctx.fillStyle = slice.color;
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    startAngle += angle;
  });
  ctx.shadowBlur = 0;

  startAngle = -Math.PI / 2;
  params.slices.forEach((slice) => {
    const angle = (slice.value / total) * 2 * Math.PI;
    const pct = Math.round((slice.value / total) * 100);
    if (angle > 0.18 && pct > 2) {
      const midAngle = startAngle + angle / 2;
      const lx = cx + radius * 0.62 * Math.cos(midAngle);
      const ly = cy + radius * 0.62 * Math.sin(midAngle);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 12px Segoe UI, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${pct}%`, lx, ly + 4.5);
    }
    startAngle += angle;
  });

  const perRow = 3;
  const legendStartY = H - LEGEND_H + 14;
  params.slices.forEach((slice, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const colW = W / perRow;
    const lx = col * colW + colW * 0.05;
    const ly = legendStartY + row * 20;

    ctx.fillStyle = slice.color;
    ctx.fillRect(lx, ly - 9, 12, 10);

    ctx.fillStyle = "#374151";
    ctx.font = "10.5px Segoe UI, Arial, sans-serif";
    ctx.textAlign = "left";
    fillTextTruncated(ctx, slice.label, lx + 15, ly, colW * 0.9 - 15);
  });

  return canvas.toDataURL("image/png");
}

/**
 * Alias — backward compat cho code cũ dùng renderGroupedBarChart
 */
export function renderGroupedBarChart(params: {
  categories: string[];
  series: { label: string; values: number[]; color: string }[];
  title: string;
  width?: number;
  height?: number;
}): string {
  return renderStackedBarChart({
    categories: params.categories,
    datasets: params.series,
    title: params.title,
    width: params.width,
    height: params.height,
  });
}
