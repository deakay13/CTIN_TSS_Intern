import type { ISupportCatalogManagement, ISupportCategoryDraft } from "../models/ISupportCatalogManagement";
import type { ISupportCategory } from "../models/ISupportCategory";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import type { IMdmActionAuthorizer } from "./MdmAccessService";

export default class SupportCategoryManagementService {
  public constructor(
    private readonly catalog: ISupportCatalogManagement,
    private readonly authorizer: IMdmActionAuthorizer,
  ) {}

  public async save(draft: ISupportCategoryDraft, id?: number): Promise<ISupportCategory> {
    this.authorizer.require(MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_MANAGE);
    return this.saveValidated(draft, id);
  }

  private async saveValidated(draft: ISupportCategoryDraft, id?: number): Promise<ISupportCategory> {
    const code = draft.code.trim().toUpperCase();
    const name = draft.name.trim();
    const email = draft.email ? draft.email.trim() : undefined;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Email không đúng định dạng.");

    if (!code) {
      throw new Error("Vui lòng nhập Mã Khách hàng.");
    }
    if (!/^[A-Z0-9_-]{3,20}$/i.test(code)) {
      throw new Error("Mã Khách hàng chỉ được chứa chữ cái, chữ số, dấu gạch ngang (từ 3 đến 20 ký tự).");
    }
    if (!name) {
      throw new Error("Vui lòng nhập Tên Khách hàng.");
    }
    if (name.length < 2 || name.length > 200) {
      throw new Error("Tên Khách hàng phải từ 2 đến 200 ký tự.");
    }
    if (!draft.region || !draft.region.trim()) {
      throw new Error("Vui lòng chọn Khu vực hợp lệ.");
    }
    if (!draft.serviceGroup || !draft.serviceGroup.trim()) {
      throw new Error("Vui lòng chọn Nhóm dịch vụ hợp lệ.");
    }

    const existingCategory = this.catalog.findCategoryByCode
      ? await this.catalog.findCategoryByCode(code)
      : (await this.catalog.listCategories()).find(
        (category) => category.code.toLowerCase() === code.toLowerCase(),
      );
    if (existingCategory && existingCategory.id !== id) {
      throw new Error(`Mã Khách hàng "${code}" đã tồn tại trên hệ thống. Vui lòng nhập mã khác!`);
    }
    const categories = email ? await this.catalog.listCategories() : [];
    if (email && categories.some((category) =>
      category.id !== id && category.email?.trim().toLowerCase() === email.toLowerCase(),
    )) {
      throw new Error(`Email "${email}" đã được sử dụng cho một khách hàng khác. Vui lòng nhập email khác.`);
    }

    const isActive = id === undefined ? (draft.isActive !== undefined ? draft.isActive : true) : draft.isActive;
    const currentCategory = id === undefined || existingCategory?.id === id
      ? existingCategory
      : (await this.catalog.listCategories()).find((category) => category.id === id);

    if (id !== undefined && currentCategory?.isActive !== false && isActive === false) {
      if (!this.catalog.hasActiveProjectsForCustomer || !this.catalog.hasOpenTickets) {
        throw new Error("Hệ thống chưa hỗ trợ kiểm tra liên kết trước khi ngừng áp dụng Khách hàng.");
      }
      if (await this.catalog.hasActiveProjectsForCustomer(id)) {
        throw new Error("Không thể ngừng áp dụng Khách hàng vì vẫn còn Dự án đang hoặc sắp có hiệu lực.");
      }
      if (await this.catalog.hasOpenTickets({ customerId: id })) {
        throw new Error("Không thể ngừng áp dụng Khách hàng vì vẫn còn Ticket đang mở.");
      }
    }

    return this.catalog.saveCategory(
      {
        ...draft,
        code,
        name,
        phone: draft.phone ? draft.phone.trim() : undefined,
        email,
        region: draft.region.trim(),
        serviceGroup: draft.serviceGroup.trim(),
        isActive,
      },
      id
    );
  }
}
