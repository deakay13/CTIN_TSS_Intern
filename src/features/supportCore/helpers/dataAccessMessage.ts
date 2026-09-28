export const SUPPORT_DATA_ACCESS_ERROR_MESSAGE =
  "Không thể xác minh quyền truy cập hoặc bạn không có quyền truy cập vào dữ liệu đó.";

const SUPPORT_DATA_RESOURCE_ALIASES: readonly {
  readonly resourceName: string;
  readonly aliases: readonly string[];
}[] = [
  { resourceName: "Quy tắc loại trừ email", aliases: ["quy tắc loại trừ email", "email không tiếp nhận", "email exclusion"] },
  { resourceName: "Mẫu email", aliases: ["mẫu email", "email template"] },
  { resourceName: "Biểu mẫu", aliases: ["biểu mẫu", "form template", "template"] },
  { resourceName: "Danh mục chuyên môn", aliases: ["danh mục chuyên môn", "lĩnh vực", "chuyên môn", "công nghệ", "taxonomy"] },
  { resourceName: "Nhân sự TSS", aliases: ["nhân sự tss", "nhân sự", "employee", "hrm"] },
  { resourceName: "Nhóm và năng lực", aliases: ["nhóm và năng lực", "nhóm hỗ trợ", "team capability", "năng lực"] },
  { resourceName: "Ma trận phân quyền", aliases: ["ma trận phân quyền", "gán phân quyền", "tập quyền", "permission assignment", "rbac"] },
  { resourceName: "Phạm vi dữ liệu", aliases: ["phạm vi dữ liệu", "data scope"] },
  { resourceName: "Mô phỏng định tuyến", aliases: ["mô phỏng định tuyến", "định tuyến", "routing"] },
  { resourceName: "Liên kết dự án", aliases: ["liên kết dự án", "sla mapping"] },
  { resourceName: "Lịch chính sách", aliases: ["lịch chính sách", "business calendar", "ngày nghỉ", "ngày làm bù", "calendar"] },
  { resourceName: "Chính sách cảnh báo", aliases: ["chính sách cảnh báo", "warning policy", "notification"] },
  { resourceName: "Sự kiện SLA", aliases: ["sự kiện sla", "ticket sla", "thông báo sla", "tạm dừng sla"] },
  { resourceName: "Chính sách SLA", aliases: ["chính sách sla", "dữ liệu sla", "sla definitions", "publish sla", "sla"] },
  { resourceName: "Nhập dữ liệu", aliases: ["nhập dữ liệu", "import", "đối soát tập tin", "lịch sử nhập"] },
  { resourceName: "Trực vận hành", aliases: ["lịch trực", "trực vận hành", "on-call"] },
  { resourceName: "Tổng quan & Báo cáo", aliases: ["báo cáo", "report"] },
  { resourceName: "Yêu cầu tiếp nhận", aliases: ["yêu cầu tiếp nhận", "danh sách tiếp nhận", "intake"] },
  { resourceName: "Phiếu hỗ trợ kỹ thuật", aliases: ["phiếu hỗ trợ kỹ thuật", "phiếu yêu cầu", "yêu cầu hỗ trợ", "ticket"] },
  { resourceName: "Khách hàng", aliases: ["khách hàng", "customer"] },
  { resourceName: "Thiết bị", aliases: ["thiết bị", "device"] },
  { resourceName: "Dự án", aliases: ["dự án", "project"] },
  { resourceName: "Kênh tiếp nhận", aliases: ["kênh tiếp nhận", "ticket channel", "channel"] },
  { resourceName: "RMA", aliases: ["rma"] },
  { resourceName: "Mức độ nghiêm trọng", aliases: ["mức độ nghiêm trọng", "severity"] },
  { resourceName: "Độ ưu tiên", aliases: ["độ ưu tiên", "priority"] },
  { resourceName: "Loại yêu cầu", aliases: ["loại yêu cầu", "ticket type"] },
];

export const inferSupportDataResourceName = (text?: string): string | undefined => {
  const normalizedText = text?.trim().toLocaleLowerCase();
  if (!normalizedText) return undefined;
  return SUPPORT_DATA_RESOURCE_ALIASES.find(({ aliases }) =>
    aliases.some((alias) => normalizedText.includes(alias)),
  )?.resourceName;
};

export const formatSupportDataAccessMessage = (resourceName?: string): string => {
  const normalizedResourceName = resourceName?.trim();
  return normalizedResourceName
    ? `Bạn không có quyền truy cập vào ${normalizedResourceName} của hệ thống TSS.`
    : SUPPORT_DATA_ACCESS_ERROR_MESSAGE;
};

const getErrorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string") {
    return String((error as { message: string }).message);
  }
  return typeof error === "string" ? error : "";
};

const getErrorCode = (error: unknown): string => {
  if (!error || typeof error !== "object") return "";
  const value = error as { code?: unknown; errorCode?: unknown };
  return [value.code, value.errorCode]
    .filter((candidate): candidate is string => typeof candidate === "string")
    .join(" ");
};

const getStatus = (error: unknown, message: string): number | undefined => {
  const value = error as { status?: unknown } | null;
  const directStatus = Number(value?.status);
  if (directStatus === 401 || directStatus === 403) return directStatus;

  const statusMatch = /(?:HTTP|Mã lỗi|status(?:Code)?)\s*:?\s*(401|403)\b/i.exec(message);
  return statusMatch ? Number(statusMatch[1]) : undefined;
};

export const isSupportDataAccessError = (error: unknown): boolean => {
  const message = getErrorMessage(error);
  const code = getErrorCode(error);
  const status = getStatus(error, message);
  return status === 401 || status === 403 ||
    /UnauthorizedAccessException|\b(?:unauthorized|forbidden|access denied|unauthorized operation|permission denied)\b/i.test(`${code} ${message}`) ||
    /không có quyền|không được phép|không thể xác minh quyền truy cập/i.test(message);
};

export const toSupportDataAccessMessage = (
  error: unknown,
  fallback: string,
  resourceName?: string,
): string => {
  if (isSupportDataAccessError(error)) {
    return formatSupportDataAccessMessage(resourceName || inferSupportDataResourceName(fallback));
  }
  const message = getErrorMessage(error);
  return message || fallback;
};
