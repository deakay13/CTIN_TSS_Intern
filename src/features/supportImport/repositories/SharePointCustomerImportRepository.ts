import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_CUSTOMERS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type {
  ICustomerImportChange,
  ICustomerImportExisting,
  ICustomerImportRepository,
  ICustomerImportValues,
} from "../models/ICustomerImport";

interface ICustomerItem {
  Id?: number;
  CustomerCode?: string;
  CustomerName?: string;
  CustomerPhone?: string;
  CustomerEmail?: string;
  Region?: string;
  ServiceGroup?: string;
  IsActive?: boolean | number;
}

const FIELD_NAMES: Record<ICustomerImportChange["field"], string> = {
  name: "CustomerName",
  phone: "CustomerPhone",
  email: "CustomerEmail",
  region: "Region",
  serviceGroup: "ServiceGroup",
};

export class SharePointCustomerImportRepository extends ListRepository implements ICustomerImportRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async listCustomers(): Promise<readonly ICustomerImportExisting[]> {
    const items = await this.getAllItems<ICustomerItem>(this.listTitle, {
      select: ["Id", "CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail", "Region", "ServiceGroup", "IsActive"],
      orderBy: [{ field: "CustomerCode", ascending: true }],
      top: 500,
    });
    return items.map((item) => ({
      id: Number(item.Id) || 0,
      code: String(item.CustomerCode || "").trim(),
      name: String(item.CustomerName || "").trim(),
      phone: String(item.CustomerPhone || "").trim(),
      email: String(item.CustomerEmail || "").trim(),
      region: String(item.Region || "").trim(),
      serviceGroup: String(item.ServiceGroup || "").trim(),
      isActive: item.IsActive === undefined ? true : this.normalizeBoolean(item.IsActive),
    }));
  }

  public async getRegionChoices(): Promise<readonly string[]> {
    try {
      const choices = await this.getFieldChoices(this.listTitle, "Region");
      return choices.length > 0 ? choices : ["Miền Bắc", "Miền Trung", "Miền Nam", "Toàn quốc"];
    } catch {
      return ["Miền Bắc", "Miền Trung", "Miền Nam", "Toàn quốc"];
    }
  }

  public async getServiceGroupChoices(): Promise<readonly string[]> {
    try {
      const choices = await this.getFieldChoices(this.listTitle, "ServiceGroup");
      return choices.length > 0 ? choices : ["Bảo hành", "Sau dự án", "Hỗ trợ"];
    } catch {
      return ["Bảo hành", "Sau dự án", "Hỗ trợ"];
    }
  }

  public async createCustomer(values: ICustomerImportValues): Promise<void> {
    await this.addItem(this.listTitle, {
      Title: values.name || values.code,
      CustomerCode: values.code,
      CustomerName: values.name,
      CustomerPhone: values.phone,
      CustomerEmail: values.email || null,
      Region: values.region,
      ServiceGroup: values.serviceGroup,
      IsActive: true,
    });
  }

  public async updateCustomer(id: number, changes: readonly ICustomerImportChange[]): Promise<void> {
    const payload = changes.reduce<Record<string, unknown>>((result, change) => {
      result[FIELD_NAMES[change.field]] = change.newValue;
      if (change.field === "name") result.Title = change.newValue;
      return result;
    }, {});
    if (Object.keys(payload).length > 0) await this.updateItem(this.listTitle, id, payload);
  }

  private get listTitle(): string {
    if (!ENV_TSS_CUSTOMERS_LIST_TITLE) throw new Error("TSS_CUSTOMERS_LIST_TITLE is not configured.");
    return ENV_TSS_CUSTOMERS_LIST_TITLE;
  }
}

export default SharePointCustomerImportRepository;
