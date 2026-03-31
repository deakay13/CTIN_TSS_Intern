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
    };
  }

  return {
    persistedValue: projectId || token,
    displayProjectCode: looksLikeApcGeneratedCode(token) ? token : undefined,
    normalizedStatus,
    hasSyncFailure: true,
  };
}
