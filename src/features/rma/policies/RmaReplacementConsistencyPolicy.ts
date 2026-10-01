import { normalizeSupportAssetStatus } from "@features/supportCore";
import type { IRmaDeviceSnapshot, IRmaProjectSnapshot, IRmaReplacementLineage } from "../contracts/IRmaIntegrationPorts";
import { buildReplacementKey } from "../domain/RmaCommands";
import { RmaDomainError } from "../domain/RmaErrors";
import type { IRmaCase, IRmaEvent } from "../domain/RmaTypes";

export const assertReplacementDevice = (device: IRmaDeviceSnapshot, rmaCaseId: number, normalizedSerial: string): void => {
  if (device.id <= 0 || device.code !== `RMA-${rmaCaseId}` || device.normalizedSerial !== normalizedSerial
    || normalizeSupportAssetStatus(device.status) !== "Operating") {
    throw new RmaDomainError("RMA_OPERATION_FAILED", "Thiết bị thay thế không khớp mã, serial hoặc trạng thái hoạt động.");
  }
};

export const assertReplacementMembership = (
  project: IRmaProjectSnapshot,
  rmaCase: IRmaCase,
  newDeviceId: number,
  preservedDeviceIds: readonly number[] = [],
): void => {
  if (project.id !== rmaCase.projectId || project.customerId !== rmaCase.customerId
    || project.deviceIds.indexOf(rmaCase.oldDeviceId) < 0
    || project.deviceIds.filter((id) => id === newDeviceId).length !== 1
    || preservedDeviceIds.some((id) => project.deviceIds.filter((value) => value === id).length !== 1)) {
    throw new RmaDomainError("RMA_OPERATION_FAILED", "Quan hệ thiết bị trong dự án không nhất quán.");
  }
};

export const assertReplacementLineage = (lineage: IRmaReplacementLineage, rmaCase: IRmaCase, newDeviceId: number): void => {
  if (lineage.id <= 0 || lineage.replacementKey !== buildReplacementKey(rmaCase.id)
    || lineage.rmaCaseId !== rmaCase.id || lineage.oldDeviceId !== rmaCase.oldDeviceId
    || lineage.newDeviceId !== newDeviceId) {
    throw new RmaDomainError("RMA_OPERATION_FAILED", "Lịch sử thay thế không khớp hồ sơ RMA và cặp thiết bị.");
  }
};

export const assertOldDeviceReplaced = (device: IRmaDeviceSnapshot, expectedId: number): void => {
  if (device.id !== expectedId || normalizeSupportAssetStatus(device.status) !== "Retired") {
    throw new RmaDomainError("RMA_OPERATION_FAILED", "Thiết bị cũ chưa được xác minh trạng thái ngưng sử dụng.");
  }
};

/** Retries retain the selected business date; older pending events stored that date in OccurredAt. */
export const replacementBusinessDate = (event: IRmaEvent): string => {
  let value: unknown = event.occurredAt;
  if (event.changesJson) {
    try {
      const changes = JSON.parse(event.changesJson) as { businessOccurredAt?: unknown };
      value = changes.businessOccurredAt ?? value;
    } catch {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể đọc mốc lắp đặt từ thao tác RMA đang chờ.");
    }
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new RmaDomainError("RMA_INVALID_DATE_ORDER", "Mốc lắp đặt của thao tác RMA không hợp lệ.");
  }
  return value.slice(0, 10);
};
