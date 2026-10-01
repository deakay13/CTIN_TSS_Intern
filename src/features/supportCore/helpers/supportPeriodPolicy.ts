const vietnamDate = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" });

export function normalizeProjectSharePointDate(value: string): string {
  const trimmed = String(value || "").trim();
  const prefix = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!prefix) return trimmed;
  if (!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) return prefix[0];
  const timestamp = new Date(trimmed);
  if (isNaN(timestamp.getTime())) return prefix[0];
  const parts = vietnamDate.formatToParts(timestamp).reduce<Record<string, string>>((result, part) => {
    result[part.type] = part.value;
    return result;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export interface IProjectDeviceSupportPeriodInput {
  projectId: number;
  projectPoId?: number;
  deviceId: number;
  supportStartAt?: string;
  supportEndAt?: string;
}

export function normalizeSupportPeriodDate(value?: string): string {
  if (!String(value || "").trim()) return "";
  const normalized = normalizeProjectSharePointDate(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized) || !Number.isFinite(Date.parse(`${normalized}T00:00:00Z`))
    || new Date(`${normalized}T00:00:00Z`).toISOString().slice(0, 10) !== normalized) {
    throw new Error(`Ngày hỗ trợ không hợp lệ: ${value}`);
  }
  return normalized;
}

export function projectDeviceSupportPeriodKey(input: IProjectDeviceSupportPeriodInput): string {
  [input.projectId, input.deviceId, ...(input.projectPoId === undefined ? [] : [input.projectPoId])].forEach(id => {
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error("Định danh dự án, PO hoặc thiết bị không hợp lệ.");
  });
  const start = normalizeSupportPeriodDate(input.supportStartAt);
  const end = normalizeSupportPeriodDate(input.supportEndAt);
  if (start && end && start > end) throw new Error("Ngày bắt đầu hỗ trợ phải trước hoặc bằng ngày kết thúc.");
  return input.projectPoId === undefined
    ? `legacy|${input.projectId}|${input.deviceId}|${start || "none"}|${end || "none"}`
    : `${input.projectPoId}|${input.deviceId}`;
}
