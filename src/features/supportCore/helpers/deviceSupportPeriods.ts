import type ListRepository from "@core/repositories/ListRepository";
import { ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE } from "@config/EnvConfig";

export interface IDeviceSupportPeriodRow {
  Id: number;
  ProjectId?: { Id?: number };
  ProjectPOId?: { Id?: number; POCode?: string };
  DeviceId?: { Id?: number };
  SupportStartAt?: string;
  SupportEndAt?: string;
  IsActive?: boolean;
}

/** Dates are read exclusively from project/PO/device relations, never the device master. */
export async function readDeviceSupportPeriods(
  repo: ListRepository,
  deviceIds: readonly number[],
  projectId?: number,
): Promise<IDeviceSupportPeriodRow[]> {
  const ids = Array.from(new Set(deviceIds.filter(id => Number.isSafeInteger(id) && id > 0)));
  if (!ids.length) return [];
  if (projectId !== undefined && (!Number.isSafeInteger(projectId) || projectId <= 0)) throw new Error("Dự án không hợp lệ khi đọc khoảng hỗ trợ.");
  const query = {
    select: ["Id", "ProjectId/Id", "ProjectPOId/Id", "ProjectPOId/POCode", "DeviceId/Id", "SupportStartAt", "SupportEndAt", "IsActive"],
    expand: ["ProjectId", "ProjectPOId", "DeviceId"],
    top: 500,
  };
  const list = ENV_TSS_PROJECT_PO_DEVICES_LIST_TITLE || "TSS_ProjectPODevices";
  const result: IDeviceSupportPeriodRow[] = [];
  if (ids.length > 200 && projectId === undefined) {
    const idSet = new Set(ids);
    const rows = await repo.getAllItems<IDeviceSupportPeriodRow>(list, query);
    return rows.filter(row => row.IsActive !== false && idSet.has(Number(row.DeviceId?.Id)));
  }
  for (let offset = 0; offset < ids.length; offset += 40) {
    const devices = ids.slice(offset, offset + 40).map(id => `DeviceIdId eq ${id}`).join(" or ");
    const filter = `${projectId === undefined ? "" : `ProjectIdId eq ${projectId} and `}(${devices})`;
    result.push(...await repo.getAllItems<IDeviceSupportPeriodRow>(list, { ...query, filter }));
  }
  return result.filter(row => row.IsActive !== false);
}

/** Preserve the catalog's existing latest-period summary, with no master-data fallback. */
export function latestDeviceSupportPeriod(rows: readonly IDeviceSupportPeriodRow[]): IDeviceSupportPeriodRow | undefined {
  const rank = (row: IDeviceSupportPeriodRow): number => {
    const value = Date.parse(row.SupportEndAt || row.SupportStartAt || "");
    return Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY;
  };
  return rows.reduce<IDeviceSupportPeriodRow | undefined>((latest, row) =>
    !latest || rank(row) > rank(latest) ? row : latest, undefined);
}
