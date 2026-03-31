import type { IApcCodeStatusResult } from "../models/IApcProject";
import type { SyncCodeStatus } from "../models/IProject";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface INormalizeResult {
  /** Giá trị sẽ lưu vào SP field ProjectCode */
  persistedValue: string;
  syncCodeStatus: SyncCodeStatus;
  isSyncedFromPMS: boolean;
  /** Mã DA để hiển thị (chỉ set khi approved) */
  displayCode?: string;
}

// ── normalizeApcToken ─────────────────────────────────────────────────────────

/**
 * Rule normalize token.
 * Approved + có code → lưu code.
 * Pending* → lưu projectId.
 * Rejected / Unknown / lỗi → vẫn giữ projectId để còn theo được.
 */
export function normalizeApcToken(
  selectedProjectId: string,
  apcStatus: IApcCodeStatusResult | null
): INormalizeResult {
  if (apcStatus?.status === "Approved" && apcStatus.code) {
    return {
      persistedValue: apcStatus.code,
      syncCodeStatus: "approved",
      isSyncedFromPMS: true,
      displayCode: apcStatus.code,
    };
  }

  if (apcStatus?.status === "PendingBUApproval") {
    return {
      persistedValue: selectedProjectId,
      syncCodeStatus: "pendingBUApproval",
      isSyncedFromPMS: false,
    };
  }

  if (apcStatus?.status === "PendingBODApproval") {
    return {
      persistedValue: selectedProjectId,
      syncCodeStatus: "pendingBODApproval",
      isSyncedFromPMS: false,
    };
  }

  return {
    persistedValue: selectedProjectId,
    syncCodeStatus: apcStatus === null ? "error" : "notFound",
    isSyncedFromPMS: false,
  };
}

// ── enrichSyncStatus ──────────────────────────────────────────────────────────

/**
 * Tái tính trạng thái từ live APC khi load project.
 */
export function enrichSyncStatus(
  storedToken: string | undefined,
  liveStatus: IApcCodeStatusResult | null
): Pick<INormalizeResult, "syncCodeStatus" | "isSyncedFromPMS" | "displayCode"> {
  if (!storedToken) {
    return { syncCodeStatus: "none", isSyncedFromPMS: false };
  }

  if (liveStatus?.status === "Approved" && liveStatus.code) {
    return {
      syncCodeStatus: "approved",
      isSyncedFromPMS: true,
      displayCode: liveStatus.code,
    };
  }

  if (liveStatus?.status === "PendingBUApproval") {
    return { syncCodeStatus: "pendingBUApproval", isSyncedFromPMS: false };
  }

  if (liveStatus?.status === "PendingBODApproval") {
    return { syncCodeStatus: "pendingBODApproval", isSyncedFromPMS: false };
  }

  if (liveStatus === null) {
    return { syncCodeStatus: "error", isSyncedFromPMS: false };
  }

  return { syncCodeStatus: "notFound", isSyncedFromPMS: false };
}
