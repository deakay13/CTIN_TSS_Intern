import type ListRepository from "@core/repositories/ListRepository";
import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
} from "@config/EnvConfig";

export class SupportProjectLookupHelper {
  public static async resolveCustomerId(repo: ListRepository, customerNameOrCode: string): Promise<number | undefined> {
    if (!customerNameOrCode) return undefined;
    const num = Number(customerNameOrCode);
    if (!isNaN(num) && num > 0) return num;

    try {
      const customers = await repo.getAllItems<any>(ENV_TSS_CUSTOMERS_LIST_TITLE || "TSS_Customers", {
        select: ["Id", "CustomerCode", "CustomerName", "Title"],
      });
      if (!customers || customers.length === 0) return undefined;

      const target = customerNameOrCode.trim().toLowerCase();
      // 1. Exact match
      let match = customers.find(
        (c) =>
          (c.CustomerCode && String(c.CustomerCode).trim().toLowerCase() === target) ||
          (c.CustomerName && String(c.CustomerName).trim().toLowerCase() === target) ||
          (c.Title && String(c.Title).trim().toLowerCase() === target)
      );
      // 2. Substring/Partial match
      if (!match) {
        match = customers.find(
          (c) =>
            (c.CustomerCode && String(c.CustomerCode).trim().toLowerCase().includes(target)) ||
            (c.CustomerName && String(c.CustomerName).trim().toLowerCase().includes(target)) ||
            (c.Title && String(c.Title).trim().toLowerCase().includes(target)) ||
            target.includes(String(c.CustomerName || "").trim().toLowerCase()) ||
            target.includes(String(c.CustomerCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : customers[0].Id;
    } catch {
      // ignore
    }
    return undefined;
  }

  public static async resolveDeviceId(repo: ListRepository, deviceNameOrCode: string): Promise<number | undefined> {
    if (!deviceNameOrCode) return undefined;
    const num = Number(deviceNameOrCode);
    if (!isNaN(num) && num > 0) return num;
    return undefined; // Usually handled by dropdown directly
  }

  public static async resolvePoId(repo: ListRepository, poNameOrCode: string): Promise<number | undefined> {
    if (!poNameOrCode) return undefined;
    const num = Number(poNameOrCode);
    if (!isNaN(num) && num > 0) return num;
    return undefined; // Usually handled by dropdown directly
  }
}
