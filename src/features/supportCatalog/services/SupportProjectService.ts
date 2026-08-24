import type { ISupportCatalogManagement, ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import type { ISupportProject } from "../models/ISupportProject";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import type { IMdmActionAuthorizer } from "./MdmAccessService";

export default class SupportProjectService {
  public constructor(
    private readonly catalog: ISupportCatalogManagement,
    private readonly authorizer: IMdmActionAuthorizer,
  ) {}

  public async save(draft: ISupportProjectDraft, id?: number): Promise<ISupportProject> {
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE);
    return this.saveValidated(draft, id);
  }

  public async import(draft: ISupportProjectDraft): Promise<ISupportProject> {
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
    return this.saveValidated(draft);
  }

  private async saveValidated(draft: ISupportProjectDraft, id?: number): Promise<ISupportProject> {
    const project = this.normalize(draft, id);

    const duplicate = this.catalog.findProjectByCode
      ? await this.catalog.findProjectByCode(project.code)
      : (await this.catalog.listProjects()).find(
        (item) => item.code.toLowerCase() === project.code.toLowerCase(),
      );
    if (duplicate && duplicate.id !== id) {
      throw new Error(`Mã Dự án "${project.code}" đã tồn tại trên hệ thống. Vui lòng nhập mã khác!`);
    }
    return this.catalog.saveProject(project, id);
  }

  private normalize(draft: ISupportProjectDraft, id?: number): ISupportProjectDraft {
    const code = draft.code.trim().toUpperCase();
    const projectName = draft.projectName ? draft.projectName.trim() : code;
    const customerName = draft.customerName.trim();

    if (!code) {
      throw new Error("Vui lòng nhập Mã Dự án.");
    }
    if (!/^[A-Z0-9_-]{3,30}$/i.test(code)) {
      throw new Error("Mã Dự án chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 30 ký tự).");
    }
    if (!projectName || projectName.length < 2 || projectName.length > 250) {
      throw new Error("Vui lòng nhập Tên Dự án (từ 2 đến 250 ký tự).");
    }
    if (!customerName) {
      throw new Error("Vui lòng chọn Khách hàng sở hữu dự án.");
    }
    if (!draft.customerServiceStartAt || isNaN(draft.customerServiceStartAt.getTime())) {
      throw new Error("Vui lòng chọn ngày bắt đầu dịch vụ.");
    }
    if (!draft.customerServiceEndAt || isNaN(draft.customerServiceEndAt.getTime())) {
      throw new Error("Vui lòng chọn ngày kết thúc dịch vụ.");
    }
    if (draft.customerServiceEndAt.getTime() < draft.customerServiceStartAt.getTime()) {
      throw new Error("Ngày kết thúc dịch vụ không thể trước ngày bắt đầu.");
    }
    if (draft.vendorServiceStartAt && draft.vendorServiceEndAt && draft.vendorServiceEndAt.getTime() < draft.vendorServiceStartAt.getTime()) {
      throw new Error("Thời hạn bảo hành Hãng kết thúc không được trước ngày bắt đầu.");
    }
    const hasSelectedDevice =
      (Array.isArray(draft.deviceIds) && draft.deviceIds.some(
        (deviceId) => Number.isInteger(Number(deviceId)) && Number(deviceId) > 0,
      )) ||
      (Number.isInteger(Number(draft.deviceId)) && Number(draft.deviceId) > 0) ||
      Boolean(draft.deviceSerialNumber?.trim() || draft.deviceName?.trim());
    if (!hasSelectedDevice) {
      throw new Error("Vui lòng chọn ít nhất một Thiết bị cho Dự án.");
    }

    return {
      ...draft,
      code,
      projectName,
      customerName,
    };
  }
}
