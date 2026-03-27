import {
  ENV_PROJECT_CODE_LIST_PREFIX,
  ENV_PROJECT_DETAIL_LIST_PREFIX,
  ENV_ASSIGN_PROJECT_CODE_ATTACHMENTS_LIST_SUFFIX,
  ENV_ASSIGN_PROJECT_CODE_VIEWER_LIST_TITLE,
} from "@config/EnvConfig";
import type { ProjectCodeStatus } from "../models/IProjectCode";
import type { IDropdownOption } from "@core/models";

const CODE_LIST_PREFIX = ENV_PROJECT_CODE_LIST_PREFIX || "LST_ProjectCode";
const DETAIL_LIST_PREFIX = ENV_PROJECT_DETAIL_LIST_PREFIX || "LST_Projects";

export const buildCodeListTitle = (year: number): string =>
  `${CODE_LIST_PREFIX}_${year}`;

export const buildDetailListTitle = (year: number, bu: string): string =>
  `${DETAIL_LIST_PREFIX}_${year}_${bu}`;

export const ITEMS_PER_PAGE = 10;

export const DEFAULT_PROJECT_CODE_STATUS: ProjectCodeStatus = "Draft";

export const BU_OPTIONS = [
  { value: "BU1", label: "BU1" },
  { value: "BU2", label: "BU2" },
  { value: "BU3", label: "BU3" },
  { value: "BU4", label: "BU4" },
  { value: "BU5", label: "BU5" },
];

export const TYPE_OF_BUSINESS_OPTIONS = [
  { value: "HH", label: "Hàng hóa" },
  { value: "DV", label: "Dịch vụ" },
  { value: "HD", label: "Hàng hóa, Dịch vụ" },
];

const toOpt = (v: string): IDropdownOption => ({ value: v, label: v });

export const INVESTOR_OPTIONS: IDropdownOption[] = [
  "EVN",
  "VNPT NET",
  "C08 BCA",
  "Ban quản lý dự án đầu tư xây dựng các công trình dân dụng, công nghiệp và hạ tầng kỹ thuật Đà Nẵng ở STT 39",
  "Trung tâm Mạng lưới MobiFone miền Trung - Chi nhánh Tổng Công ty Viễn thông MobiFone",
  "Tổng Công Ty Hạ Tầng Mạng",
  "Trung tâm mạng lưới MobiFone Miền Nam - Chi Nhánh Tổng Công Ty Viễn Thông Mobifone",
  "MobiFone",
  "Vietcombank",
  "Ban Quản lý chương trình cung cấp dịch vụ viễn thông công ích",
  "Cty CP Công Nghệ Việt Tiến",
  "Cty CP 3H INC Việt Nam",
  "Công ty Công nghệ thông tin VNPT IT",
  "Sun Việt (Svtech)",
  "Tập đoàn bưu chính viễn thông Việt Nam",
  "VNPT Quảng Nam",
  "Công Ty Cổ Phần Cấp Nước Nhà Bè",
  "Viễn thông Khánh Hòa",
  "Cục Hàng Hải và Đường Thủy Việt Nam",
  "Công ty Nhiệt điện Duyên Hải",
  "VNPT Đồng Nai",
  "Cục Thuế",
  "BIDV",
  "VDC",
  "Binh Chủng Thông Tin Liên Lạc",
  "Công ty Công nghệ Thông tin VNPT",
  "VNPT NET 1",
  "VDI",
  "Cục Bưu Điện Trung Ương",
  "MBF Miền Nam",
  "Chi nhánh Tập đoàn Bưu chính Viễn Thông Việt Nam - Viễn Thông TPHCM",
  "Công TY TNHH Giải Pháp Mạng Trực Tuyến",
  "Bệnh viện Nhi tỉnh Nam Định",
  "Chi nhánh Phát điện dầu khí - Tập đoàn công nghiệp - Năng lượng quốc gia việt nam (Chi nhánh phát điện dầu khí)",
  "Vinaphone",
  "Ban quản lý dự án đầu tư xây dựng khu vực huyện Củ Chi",
  "NETTECH",
  "Ban quản lý dự án đầu tư xây dựng các công trình dân dụng, công nghiệp và hạ tầng kỹ thuật Đà Nẵng",
  "Công ty cổ phần phần mềm CYBER",
  "Kho bạc Nhà nước",
  "MB",
  "MSB",
  "Công ty TNHH TM DT XL Điện Xanh",
  "A06",
  "A05",
  "H04",
  "Sở Khoa học công nghệ TP Đà Nẵng",
  "Viễn thông Gia Lai",
  "Viễn thông Đà Nẵng",
  "Viễn thông Quảng Ngãi",
  "BSR",
  "PVGAS",
  "Sở Khoa học & Công nghệ tỉnh Quảng Trị",
  "Cục Hàng Hải và Đường Thủy Việt Nam",
  "Tập đoàn Bảo Việt",
  "Bảo hiểm xã hội",
  "Cục Hải quan",
  "UBND Hải Phòng",
  "UBND Phú Thọ",
  "Bộ GD&ĐT",
  "Bộ Tài chính",
  "NPC",
  "ĐH Vinh",
  "PVN",
  "BTL BC Hóa học",
  "Khác",
].map(toOpt);

export const PROCUREMENT_METHOD_OPTIONS: IDropdownOption[] = [
  "Đấu thầu rộng rãi trong nước",
  "Mua sắm trực tiếp",
  "Đấu thầu rộng rãi quốc tế",
  "Đấu thầu hạn chế quốc tế",
  "Đấu thầu hạn chế trong nước",
  "Chào hàng cạnh tranh - Không đấu thầu",
  "Đàm phán trực tiếp",
  "Chào hàng cạnh tranh",
  "Chỉ định thầu",
  "Sản xuất dùng nội bộ",
].map(toOpt);

// ── Role-based permission system ───────────────────────────────────────────────

export enum UserRole {
  AM = "AM",
  LeaderBU = "Leader BU",
  TGD = "TGĐ",
  PTGD = "PTGĐ",
  Viewer = "Viewer",
}

export const VIEWER_CONFIG_LIST_TITLE =
  ENV_ASSIGN_PROJECT_CODE_VIEWER_LIST_TITLE || "LST_ViewerConfig";

export function isViewerEmail(email: string, viewerEmails: string[]): boolean {
  return viewerEmails.includes(email.toLowerCase());
}

export const TGD_CODE = "TGD";
export const BU_CODE_PREFIX = "BU";
export const BKD_CODE = "BKD";
export const SOD_CODE = "SOD";
export const BOD_BUDGET_THRESHOLD = 50_000_000_000; // 50 tỷ

export function isBUDeptCode(code: string | undefined): boolean {
  return !!code && code.startsWith(BU_CODE_PREFIX);
}

/** BKD & SOD: Manager + DeputyManager không bao giờ nhận email */
export function isEmailExcludedDept(code: string | undefined): boolean {
  return code === BKD_CODE || code === SOD_CODE;
}

export function classifyBodBranch(
  budget: number | string | null | undefined,
): "tgd" | "ptgd" {
  if (budget === null || budget === undefined) return "tgd";
  const num =
    typeof budget === "string"
      ? parseInt(budget.replace(/\D/g, ""), 10)
      : budget;
  if (isNaN(num)) return "tgd";
  return num <= BOD_BUDGET_THRESHOLD ? "ptgd" : "tgd";
}

// ── Column visibility system ───────────────────────────────────────────────────

export type ColumnKey =
  | "am"
  | "author"
  | "typeOfBusiness"
  | "bu"
  | "description"
  | "budget"
  | "procurementMethod";

export const OPTIONAL_COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: "am", label: "Tên AM" },
  { key: "author", label: "Người tạo" },
  { key: "bu", label: "Tên BU" },
  { key: "procurementMethod", label: "Hình thức mua sắm" },
  { key: "budget", label: "Ngân sách dự kiến" },
  { key: "typeOfBusiness", label: "Loại hình kinh doanh" },
  { key: "description", label: "Mô tả" },
];

// ── Budget helpers ─────────────────────────────────────────────────────────────

export function parseBudgetToVND(
  raw: string | null | undefined,
): number | null {
  if (!raw || !raw.trim()) return null;
  const digits = raw.replace(/\D/g, "");
  if (!digits) return null;
  return Number(digits);
}

// ── Other Investor (Khác) ──────────────────────────────────────────────────────

export const OTHER_CUSTOMER_VALUE = "Khác";

// ── Field labels (for ChangeLog display) ───────────────────────────────────────

export const FIELD_LABELS: Record<string, string> = {
  projectName: "Tên dự án",
  customerName: "Khách hàng",
  otherCustomer: "Chủ đầu tư khác",
  typeOfBusiness: "Loại hình KD",
  description: "Mô tả",
  budget: "Ngân sách dự kiến",
  procurementMethod: "Hình thức mua sắm",
};

// ── Mobile pagination ──────────────────────────────────────────────────────────

export const MOBILE_ITEMS_PER_PAGE = 6;

// ── Attachment system ──────────────────────────────────────────────────────────

export const ATTACHMENTS_LIST_SUFFIX =
  ENV_ASSIGN_PROJECT_CODE_ATTACHMENTS_LIST_SUFFIX || "_Attachments";

export const ALLOWED_EXTENSIONS = [".docx", ".doc", ".xlsx", ".xls", ".pdf"];
export const MAX_ATTACHMENT_SIZE = 25 * 1024 * 1024; // 25MB
export const MAX_ATTACHMENT_COUNT = 10;

export function buildAttachmentsListTitle(year: number, bu: string): string {
  return `${buildDetailListTitle(year, bu)}${ATTACHMENTS_LIST_SUFFIX}`;
}

// ── ChangeLog interface ────────────────────────────────────────────────────────

export interface IChangeLogEntry {
  timestamp: string;
  editorName: string;
  editorEmail: string;
  editorRole: string;
  changes: {
    field: string;
    label: string;
    oldValue: string;
    newValue: string;
  }[];
}

// ── Status → Badge mapping ─────────────────────────────────────────────────────

import type { StatusVariant } from "../components/StatusBadge/StatusBadge";

const STATUS_BADGE_MAP: Record<
  string,
  { label: string; variant: StatusVariant }
> = {
  Draft: { label: "Nháp", variant: "info" },
  Submitted: { label: "Đã gửi", variant: "warning" },
  PendingBUApproval: { label: "Chờ LĐBU Phê Duyệt", variant: "warning" },
  PendingBODApproval: { label: "Chờ TGĐ/PTGĐ Phê Duyệt", variant: "warning" },
  Approved: { label: "Đã Phê Duyệt", variant: "success" },
  Rejected: { label: "Đã Từ Chối", variant: "error" },
};

export function getStatusBadgeProps(status: string | undefined): {
  label: string;
  variant: StatusVariant;
} {
  if (!status) return { label: "—", variant: "info" };
  return STATUS_BADGE_MAP[status] || { label: status, variant: "info" };
}
