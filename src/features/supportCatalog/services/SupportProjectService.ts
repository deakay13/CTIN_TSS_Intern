import type { ISupportCatalogManagement, ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import type { ISupportProject } from "../models/ISupportProject";
import type { ISupportCategory } from "../models/ISupportCategory";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import type { IMdmActionAuthorizer } from "./MdmAccessService";
import { CustomerServiceWarningPolicy } from "../policies/CustomerServiceWarningPolicy";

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

    const [duplicate, customer] = await Promise.all([
      this.catalog.findProjectByCode
        ? this.catalog.findProjectByCode(project.code)
        : this.catalog.listProjects().then((items) => items.find(
          (item) => item.code.toLowerCase() === project.code.toLowerCase(),
        )),
      this.resolveCustomer(project.customerName),
    ]);
    if (duplicate && duplicate.id !== id) {
      throw new Error(`Mã Dự án "${project.code}" đã tồn tại trên hệ thống. Vui lòng nhập mã khác!`);
    }
    if (project.isActive !== false && customer?.isActive === false) {
      throw new Error(`Không thể kích hoạt Dự án vì Khách hàng "${customer.name}" đang ở trạng thái Ngưng áp dụng (Inactive). Vui lòng kích hoạt Khách hàng trước!`);
    }

    const normalizedProject = !project.owningRegion && customer?.region
      ? { ...project, owningRegion: customer.region }
      : project;
    return this.catalog.saveProject(normalizedProject, id);
  }

  private async resolveCustomer(reference: string): Promise<ISupportCategory | undefined> {
    const normalizedReference = reference.trim().toLowerCase();
    if (!/^\d+$/.test(normalizedReference) && this.catalog.findCategoryByCode) {
      const category = await this.catalog.findCategoryByCode(reference);
      if (category) return category;
    }

    const categories = await this.catalog.listCategories();
    return categories.find((category) =>
      String(category.id) === normalizedReference
      || category.code.trim().toLowerCase() === normalizedReference
      || category.name.trim().toLowerCase() === normalizedReference,
    );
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
      customerWarning: CustomerServiceWarningPolicy.calculate(
        draft.customerServiceEndAt,
      ),
    };
  }
}
