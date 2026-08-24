import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_CUSTOMERS_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import ProjectLookupRepository from "./ProjectLookupRepository";

export default class CustomerLookupRepository extends ListRepository {
  private projectLookup: ProjectLookupRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.projectLookup = new ProjectLookupRepository(context);
  }

  public async getCustomerOptions(): Promise<{ value: string; label: string; code?: string; name?: string; phone?: string; email?: string; id?: number | string }[]> {
    try {
      const custItems = await this.getAllItems<any>(ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers", {
        select: ["Id", "Title", "CustomerCode", "CustomerName", "CustomerPhone", "CustomerEmail", "IsActive"],
      });
      if (custItems && custItems.length > 0) {
        return custItems
          .filter((item) => item.IsActive !== false && item.IsActive !== "Inactive" && item.IsActive !== "Ngưng hoạt động")
          .map((item) => {
            const code = item.CustomerCode || item.Title;
            const name = item.CustomerName || item.Title;
            const key = code;
            return { 
              value: key, 
              label: code && code !== name ? `${code} - ${name}` : name || code,
              code: code,
              name: name,
              phone: item.CustomerPhone || "",
              email: item.CustomerEmail || "",
              id: item.Id,
            };
          });
      }

      // Fallback: extract unique customers from TSS_Projects if TSS_Customers is empty
      const projectOpts = await this.projectLookup.getProjectOptions();
      const uniqueCustomersMap = new Map<string, { value: string; label: string; code?: string; name?: string; phone?: string; email?: string; id?: number | string }>();

      projectOpts.forEach((p) => {
        const custCode = p.customerCode || (p.customerId ? String(p.customerId) : "");
        if (!custCode) return;

        const code = String(custCode).trim();
        const name = p.customerName || code;
        const label = code && code !== name ? `${code} - ${name}` : name || code;

        const normKey = String(code).toLowerCase();
        if (!uniqueCustomersMap.has(normKey)) {
          uniqueCustomersMap.set(normKey, {
            value: code,
            label,
            code,
            name,
            phone: "",
            email: "",
            id: p.customerId,
          });
        }
      });

      return Array.from(uniqueCustomersMap.values());
    } catch (error) {
      console.error("[TSS Customers Fetch Error]:", error);
    }
    return [];
  }
}
