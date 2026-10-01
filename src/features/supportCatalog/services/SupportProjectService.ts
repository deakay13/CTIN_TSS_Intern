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

  public async addDeviceIdsToProject(projectId: number, deviceIds: readonly number[]): Promise<ISupportProject> {
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE);
    if (!this.catalog.addDeviceIdsToProject) {
      throw new Error("Hệ thống chưa hỗ trợ thêm Thiết bị vào Dự án.");
    }
    return this.catalog.addDeviceIdsToProject(projectId, deviceIds);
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
    const currentProject = id === undefined || duplicate?.id === id
      ? duplicate
      : (await this.catalog.listProjects()).find((item) => item.id === id);
    const administrativeIsActive = id === undefined
      ? (project.administrativeIsActive ?? project.isActive) !== false
      : project.administrativeIsActive ?? project.isActive ?? currentProject?.administrativeIsActive ?? true;
    if (administrativeIsActive && customer?.isActive === false) {
      throw new Error(`Không thể kích hoạt Dự án vì Khách hàng "${customer.name}" đang ở trạng thái Ngưng áp dụng (Inactive). Vui lòng kích hoạt Khách hàng trước!`);
    }
    if (id !== undefined && currentProject) {
      const wasAdministrativeActive = currentProject.administrativeIsActive !== false;
      const previousDeviceIds = new Set(currentProject.deviceIds || (currentProject.deviceId ? [currentProject.deviceId] : []));
      const nextDeviceIds = new Set(project.deviceIds || (project.deviceId ? [project.deviceId] : []));
      const removedDeviceIds = Array.from(previousDeviceIds).filter((deviceId) => !nextDeviceIds.has(deviceId));
      const needsTicketCheck = (wasAdministrativeActive && !administrativeIsActive) || removedDeviceIds.length > 0;
      if (needsTicketCheck && !this.catalog.hasOpenTickets) {
        throw new Error("Hệ thống chưa hỗ trợ kiểm tra Ticket trước khi thay đổi Dự án.");
      }
      if (wasAdministrativeActive && !administrativeIsActive
        && await this.catalog.hasOpenTickets!({ projectId: id })) {
        throw new Error("Không thể ngừng áp dụng Dự án vì vẫn còn Ticket đang mở.");
      }
      for (const deviceId of removedDeviceIds) {
        if (await this.catalog.hasOpenTickets!({ projectId: id, deviceId })) {
          throw new Error(`Không thể bỏ Thiết bị #${deviceId} khỏi Dự án vì vẫn còn Ticket đang mở sử dụng liên kết này.`);
        }
      }
    }

    const normalizedProject = {
      ...project,
      administrativeIsActive,
      ...(!project.owningRegion && customer?.region ? { owningRegion: customer.region } : {}),
    };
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
    if (draft.customerServiceStartAt && isNaN(draft.customerServiceStartAt.getTime())) {
      throw new Error("Ngày bắt đầu dịch vụ dự án không hợp lệ.");
    }
    if (draft.customerServiceEndAt && isNaN(draft.customerServiceEndAt.getTime())) {
      throw new Error("Ngày kết thúc dịch vụ dự án không hợp lệ.");
    }
    if (draft.customerServiceEndAt && draft.customerServiceStartAt && draft.customerServiceEndAt.getTime() < draft.customerServiceStartAt.getTime()) {
      throw new Error("Ngày kết thúc dịch vụ không thể trước ngày bắt đầu.");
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
