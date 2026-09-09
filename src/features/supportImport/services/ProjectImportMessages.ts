import { normalizeProjectSharePointDate } from "./ProjectSharePointDate";

/** Keep diagnostics readable even when a device occurs in thousands of source rows. */
export function formatSourceRows(rows: readonly number[]): string {
  const known = Array.from(new Set(rows.filter(row => row > 0)));
  if (!known.length) return "chưa xác định dòng";
  return `dòng ${known.slice(0, 5).join(", ")}${known.length > 5 ? ` và ${known.length - 5} dòng khác` : ""}`;
}

export function formatImportValue(value: string, kind?: "date"): string {
  const text = String(value || "").trim();
  const date = kind === "date" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalizeProjectSharePointDate(text)) : null;
  return date ? `${date[3]}/${date[2]}/${date[1]}` : text || "Trống";
}

export function deviceConflictMessage(
  label: string, serial: string, values: readonly string[],
  source: readonly { sourceRow?: number; value: string }[], kind?: "date",
): string {
  const normalize = (value: string): string => kind === "date"
    ? /^(\d{4}-\d{2}-\d{2})/.exec(value.trim())?.[1] || value.trim().replace(/\s+/g, " ").toLocaleLowerCase("vi-VN")
    : value.trim().replace(/\s+/g, " ").toLocaleLowerCase("vi-VN");
  const rowsByValue = new Map<string, number[]>();
  source.forEach(item => {
    const key = normalize(item.value);
    const rows = rowsByValue.get(key) || [];
    rows.push(item.sourceRow || 0);
    rowsByValue.set(key, rows);
  });
  const fieldLabel = label === "Mã linh kiện" ? `cột "Part Number" (Mã linh kiện)` : label;
  const visibleValues = values.slice(0, 5);
  const bullets = visibleValues.map(value =>
    `- ${formatSourceRows(rowsByValue.get(normalize(value)) || [])}: "${formatImportValue(value, kind)}"`
  );
  const remainderLine = values.length > 5 ? `\nvà ${values.length - 5} giá trị khác` : "";
  return (
    `Cùng số serial "${serial}" (cột "Serial Number") nhưng ${fieldLabel} có các giá trị khác nhau trong Excel:\n` +
    bullets.join("\n") +
    remainderLine +
    `\nHãy xác minh giá trị đúng và sửa các dòng có cùng serial này cho thống nhất trước khi nhập.`
  );
}

export function missingDeviceFieldMessage(label: string, serial: string, rows: readonly number[]): string {
  return `Serial ${serial}, ${formatSourceRows(rows)}: ${label} đang trống trong Excel. Vui lòng bổ sung ${label.toLocaleLowerCase("vi-VN")}.`;
}
