import type ListRepository from "@core/repositories/ListRepository";
import {
  ENV_TSS_CUSTOMERS_LIST_TITLE,
  ENV_TSS_SLA_DEFINITIONS_LIST_TITLE,
  ENV_TSS_SUPPORT_TEAMS_LIST_TITLE,
  ENV_TSS_DEVICES_LIST_TITLE,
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
    try {
      const devices = await repo.getAllItems<any>(ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices", {
        select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized"],
      });
      if (!devices || devices.length === 0) return undefined;

      const target = deviceNameOrCode.trim().toLowerCase();
      // 1. Exact match
      let match = devices.find(
        (d) =>
          (d.SerialNumberNormalized && String(d.SerialNumberNormalized).trim().toLowerCase() === target) ||
          (d.DeviceCode && String(d.DeviceCode).trim().toLowerCase() === target) ||
          (d.DeviceName && String(d.DeviceName).trim().toLowerCase() === target)
      );
      // 2. Substring/Partial match
      if (!match) {
        match = devices.find(
          (d) =>
            (d.SerialNumberNormalized && String(d.SerialNumberNormalized).trim().toLowerCase().includes(target)) ||
            (d.DeviceCode && String(d.DeviceCode).trim().toLowerCase().includes(target)) ||
            (d.DeviceName && String(d.DeviceName).trim().toLowerCase().includes(target)) ||
            target.includes(String(d.DeviceName || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : undefined;
    } catch {
      // ignore
    }
    return undefined;
  }

  public static async resolvePoId(repo: ListRepository, poNameOrCode: string): Promise<number | undefined> {
    if (!poNameOrCode) return undefined;
    const num = Number(poNameOrCode);
    if (!isNaN(num) && num > 0) return num;
    try {
      const pos = await repo.getAllItems<any>("TSS_ProjectPos", {
        select: ["Id", "POCode", "POName", "Title"],
      });
      if (!pos || pos.length === 0) return undefined;

      const target = poNameOrCode.trim().toLowerCase();
      let match = pos.find(
        (p) =>
          (p.POCode && String(p.POCode).trim().toLowerCase() === target) ||
          (p.POName && String(p.POName).trim().toLowerCase() === target) ||
          (p.Title && String(p.Title).trim().toLowerCase() === target)
      );
      if (!match) {
        match = pos.find(
          (p) =>
            (p.POCode && String(p.POCode).trim().toLowerCase().includes(target)) ||
            (p.POName && String(p.POName).trim().toLowerCase().includes(target)) ||
            (p.Title && String(p.Title).trim().toLowerCase().includes(target)) ||
            target.includes(String(p.POCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : undefined;
    } catch {
      return undefined;
    }
  }

  public static async resolveVendorId(repo: ListRepository, vendorNameOrCode: string): Promise<number | undefined> {
    if (!vendorNameOrCode) return undefined;
    const num = Number(vendorNameOrCode);
    if (!isNaN(num) && num > 0) return num;
    try {
      let vendors: any[] = [];
      try {
        vendors = await repo.getAllItems<any>("TSS_Vendor", {
          select: ["Id", "VendorID", "VendorCode", "VendorName", "Title"],
        });
      } catch {
        vendors = await repo.getAllItems<any>("TSS_Vendors", {
          select: ["Id", "VendorID", "VendorCode", "VendorName", "Title"],
        });
      }
      if (!vendors || vendors.length === 0) return undefined;

      const target = vendorNameOrCode.trim().toLowerCase();
      let match = vendors.find(
        (v) =>
          (v.VendorID && String(v.VendorID).trim().toLowerCase() === target) ||
          (v.VendorCode && String(v.VendorCode).trim().toLowerCase() === target) ||
          (v.VendorName && String(v.VendorName).trim().toLowerCase() === target) ||
          (v.Title && String(v.Title).trim().toLowerCase() === target)
      );
      if (!match) {
        match = vendors.find(
          (v) =>
            (v.VendorID && String(v.VendorID).trim().toLowerCase().includes(target)) ||
            (v.VendorCode && String(v.VendorCode).trim().toLowerCase().includes(target)) ||
            (v.VendorName && String(v.VendorName).trim().toLowerCase().includes(target)) ||
            (v.Title && String(v.Title).trim().toLowerCase().includes(target)) ||
            (v.VendorID && target.includes(String(v.VendorID).trim().toLowerCase()))
        );
      }
      return match ? match.Id : undefined;
    } catch {
      return undefined;
    }
  }
}
