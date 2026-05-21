import type { ProjectSyncCodeStatus } from "../models/IProject";
import type { IAPCProjectCode } from "../models/IApcProject";

const APC_GENERATED_CODE_PATTERN = /^\d[A-Z0-9]{2}\d{5}$/;

const normalizeValue = (value?: string): string | undefined => {
  const normalized = value?.trim();
  return normalized ? normalized : undefined;
};

export interface IResolvedProjectCodeSyncState {
  persistedValue?: string;
  displayProjectCode?: string;
  normalizedStatus: ProjectSyncCodeStatus | null;
  hasSyncFailure: boolean;
  isSynced: boolean;
}

export function normalizeProjectSyncStatus(
  status?: string,
): ProjectSyncCodeStatus | null {
  if (status === "Submitted") {
    return "PendingBUApproval";
  }

  if (
    status === "PendingBUApproval" ||
    status === "PendingBODApproval" ||
    status === "Approved"
  ) {
    return status;
  }

  return null;
}

export function looksLikeApcGeneratedCode(value?: string): boolean {
  const normalized = normalizeValue(value);
  if (!normalized) return false;

  return APC_GENERATED_CODE_PATTERN.test(normalized);
}

export function resolveProjectCodeSyncState(
  storedToken?: string,
  codeStatus?: IAPCProjectCode | null,
): IResolvedProjectCodeSyncState {
  const token = normalizeValue(storedToken);
  if (!token) {
    return {
      persistedValue: undefined,
      displayProjectCode: undefined,
      normalizedStatus: null,
      hasSyncFailure: false,
      isSynced: false,
    };
  }

  const normalizedStatus = normalizeProjectSyncStatus(codeStatus?.status);
  const projectId = normalizeValue(codeStatus?.projectId);
  const code = normalizeValue(codeStatus?.code);

  if (normalizedStatus === "Approved" && code) {
    return {
      persistedValue: code,
      displayProjectCode: code,
      normalizedStatus,
      hasSyncFailure: false,
      isSynced: true,
    };
  }

  if (
    normalizedStatus === "PendingBUApproval" ||
    normalizedStatus === "PendingBODApproval"
  ) {
    return {
      persistedValue: projectId || token,
      displayProjectCode: undefined,
      normalizedStatus,
      hasSyncFailure: false,
      isSynced: true,
    };
  }

  // Nếu không tìm thấy trạng thái trong APC (status là null/undefined)
  // Xác định xem token có phải là token/ID đang chờ đồng bộ hay là mã tự chọn.
  // - Nếu là số (ví dụ: draft ID của dự án APC như "12345")
  // - Hoặc có cấu trúc giống mã APC chuẩn (như "1TC25001")
  // -> Coi là đang đồng bộ và có lỗi tìm kiếm/đồng bộ (sync failure).
  const isNumericToken = /^\d+$/.test(token);
  const isApcCode = looksLikeApcGeneratedCode(token);
  const isTrackingToken = isNumericToken || isApcCode;

  if (isTrackingToken) {
    return {
      persistedValue: projectId || token,
      displayProjectCode: isApcCode ? token : undefined,
      normalizedStatus,
      hasSyncFailure: true,
      isSynced: true,
    };
  }

  // Ngược lại, nếu là mã tự nhập (chữ, gạch dưới như "BU5_CAPBinhDuong_CNTT")
  // -> Coi là dự án nội bộ tự nhập mã dự án, không theo dõi từ APC.
  return {
    persistedValue: token,
    displayProjectCode: token,
    normalizedStatus: null,
    hasSyncFailure: false,
    isSynced: false,
  };
}
