import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import type { IDeviceSupportPeriodDraft } from "../models/IProjectPo";
import type { IMdmActionAuthorizer } from "./MdmAccessService";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import { projectDeviceSupportPeriodKey } from "@features/supportCore/helpers/supportPeriodPolicy";

export class DeviceSupportPeriodService {
  public constructor(private readonly catalog: ISupportCatalogManagement, private readonly authorizer: IMdmActionAuthorizer) {}
  public list(deviceId: number) {
    if (!Number.isSafeInteger(deviceId) || deviceId <= 0) throw new Error("Thiết bị không hợp lệ.");
    if (!this.catalog.listDeviceSupportPeriods) throw new Error("Hệ thống chưa hỗ trợ đọc khoảng hỗ trợ thiết bị.");
    return this.catalog.listDeviceSupportPeriods(deviceId);
  }
  public async validate(deviceId: number, draft: IDeviceSupportPeriodDraft, id?: number): Promise<void> {
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE);
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE);
    projectDeviceSupportPeriodKey({ ...draft, deviceId });
    if (id !== undefined && (!Number.isSafeInteger(id) || id <= 0)) throw new Error("Khoảng hỗ trợ không hợp lệ.");
    if (!this.catalog.saveDeviceSupportPeriod) throw new Error("Hệ thống chưa hỗ trợ lưu khoảng hỗ trợ thiết bị.");
    const project = (await this.catalog.listProjects()).find(item => item.id === draft.projectId);
    if (!project) throw new Error("Dự án đã chọn không tồn tại.");
    if (draft.projectPoId !== undefined) {
      if (!this.catalog.listProjectPos) throw new Error("Không thể xác minh PO của dự án.");
      if (!(await this.catalog.listProjectPos(draft.projectId)).some(po => po.id === draft.projectPoId && (id !== undefined || po.status === "Active"))) {
        throw new Error("PO không hoạt động hoặc không thuộc dự án đã chọn.");
      }
    }
  }
  public async save(deviceId: number, draft: IDeviceSupportPeriodDraft, id?: number) {
    await this.validate(deviceId, draft, id);
    return this.catalog.saveDeviceSupportPeriod!(deviceId, draft, id);
  }
}
