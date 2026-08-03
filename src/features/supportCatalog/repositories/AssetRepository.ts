import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DEVICES_LIST_TITLE,
  ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import { ASSET_STATUSES, type AssetStatus, type IAsset } from "../models/IAsset";
import type { IDeviceReplacement, IDeviceReplacementDraft } from "../models/IDeviceReplacement";
import type { IAssetDraft } from "../models/ISupportCatalogManagement";

export default class AssetRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll(): Promise<IAsset[]> {
    let items: any[] = [];
    try {
      items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
        select: [
          "Id",
          "DeviceCode",
          "DeviceName",
          "DeviceType",
          "TechnologyGroup",
          "ProjectId/ProjectCode",
          "ProjectIdId",
          "SerialNumberNormalized",
          "VendorId/VendorName",
          "VendorId/VendorID",
          "VendorIdId",
          "PartNumber",
          "InstallationLocation",
          "SupportStartAt",
          "SupportEndAt",
          "Status",
        ],
        expand: ["ProjectId", "VendorId"],
        orderBy: [{ field: "DeviceCode", ascending: true }],
      });
    } catch {
      try {
        items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
          expand: ["ProjectId", "VendorId"],
          orderBy: [{ field: "DeviceCode", ascending: true }],
        });
      } catch {
        try {
          items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
            expand: ["ProjectId"],
            orderBy: [{ field: "DeviceCode", ascending: true }],
          });
        } catch {
          items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
            orderBy: [{ field: "DeviceCode", ascending: true }],
          });
        }
      }
    }
    return items.map((item) => this.mapAsset(item));
  }

  public async getDeviceTypeChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "DeviceType");
      return choices && choices.length > 0 ? choices : ["Switch", "Router", "Firewall", "Server"];
    } catch {
      return ["Switch", "Router", "Firewall", "Server"];
    }
  }

  public async getTechGroupChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "TechnologyGroup");
      return choices && choices.length > 0 ? choices : ["Mạng & Viễn thông", "Bảo mật & ANTT", "Hạ tầng Cloud"];
    } catch {
      return ["Mạng & Viễn thông", "Bảo mật & ANTT", "Hạ tầng Cloud"];
    }
  }

  public async getStatusChoices(): Promise<string[]> {
    try {
      const choices = await this.getFieldChoices(this.getConfiguredListTitle(), "Status");
      return choices && choices.length > 0 ? choices : ["Operating", "Replaced", "Returned", "Retired"];
    } catch {
      return ["Operating", "Replaced", "Returned", "Retired"];
    }
  }

  public async getById(id: number): Promise<IAsset | undefined> {
    const item = await this.getItemById<any>(this.getConfiguredListTitle(), id);
    return item ? this.mapAsset(item) : undefined;
  }

  public async create(draft: IAssetDraft): Promise<IAsset> {
    const basePayload: Record<string, any> = {
      DeviceCode: draft.assetCode,
      DeviceName: draft.assetName || draft.assetCode,
      DeviceType: draft.assetType || "Switch",
      TechnologyGroup: draft.techGroup || undefined,
      SerialNumberNormalized: draft.serialNumber || undefined,
      PartNumber: draft.partNumber || "PN-GENERIC",
      InstallationLocation: draft.installationLocation || undefined,
      SupportStartAt: draft.warrantyStartAt?.toISOString(),
      SupportEndAt: draft.warrantyEndAt?.toISOString(),
      Status: draft.status,
    };

    if (draft.supportProjectId && typeof draft.supportProjectId === "number") {
      basePayload.ProjectIdId = draft.supportProjectId;
    }

    let vendorId = draft.vendorId;
    if (!vendorId && draft.vendorName) {
      vendorId = await this.resolveVendorId(draft.vendorName);
    }

    const vendorCandidates: Record<string, any>[] = [];
    if (vendorId) {
      vendorCandidates.push({ VendorIdId: vendorId });
      vendorCandidates.push({ VendorId: vendorId });
      vendorCandidates.push({ VendorIDId: vendorId });
      vendorCandidates.push({ VendorID: vendorId });
      vendorCandidates.push({ Vendor_x0020_IDId: vendorId });
      vendorCandidates.push({ Vendor_x0020_Id: vendorId });
      vendorCandidates.push({ HangId: vendorId });
      vendorCandidates.push({ HangSanXuatId: vendorId });
      vendorCandidates.push({ Hang_x0020_san_x0020_xuatId: vendorId });
      vendorCandidates.push({ ManufacturerId: vendorId });
    }
    if (draft.vendorName) {
      vendorCandidates.push({ VendorName: draft.vendorName });
      vendorCandidates.push({ Vendor_x0020_Name: draft.vendorName });
      vendorCandidates.push({ Vendor: draft.vendorName });
      vendorCandidates.push({ Hang: draft.vendorName });
      vendorCandidates.push({ HangSanXuat: draft.vendorName });
      vendorCandidates.push({ Manufacturer: draft.vendorName });
    }
    vendorCandidates.push({});

    let created: any = null;
    let lastError: any = null;

    for (const vCandidate of vendorCandidates) {
      try {
        const payload = { ...basePayload, ...vCandidate };
        created = await this.addItem<any>(this.getConfiguredListTitle(), payload);
        if (created) break;
      } catch (err: any) {
        lastError = err;
      }
    }

    if (!created) {
      throw lastError || new Error("Không thể tạo mục mới trong danh sách TSS_Devices.");
    }

    const fullAsset = await this.getById(created.Id);
    return fullAsset || this.mapAsset(created);
  }

  public async update(id: number, draft: IAssetDraft): Promise<IAsset> {
    const basePayload: Record<string, any> = {
      DeviceCode: draft.assetCode,
      DeviceName: draft.assetName || draft.assetCode,
      DeviceType: draft.assetType || "Switch",
      TechnologyGroup: draft.techGroup || undefined,
      SerialNumberNormalized: draft.serialNumber || undefined,
      PartNumber: draft.partNumber || "PN-GENERIC",
      InstallationLocation: draft.installationLocation || undefined,
      SupportStartAt: draft.warrantyStartAt?.toISOString(),
      SupportEndAt: draft.warrantyEndAt?.toISOString(),
      Status: draft.status,
    };

    if (draft.supportProjectId && typeof draft.supportProjectId === "number") {
      basePayload.ProjectIdId = draft.supportProjectId;
    }

    let vendorId = draft.vendorId;
    if (!vendorId && draft.vendorName) {
      vendorId = await this.resolveVendorId(draft.vendorName);
    }

    const vendorCandidates: Record<string, any>[] = [];
    if (vendorId) {
      vendorCandidates.push({ VendorIdId: vendorId });
      vendorCandidates.push({ VendorId: vendorId });
      vendorCandidates.push({ VendorIDId: vendorId });
      vendorCandidates.push({ VendorID: vendorId });
      vendorCandidates.push({ Vendor_x0020_IDId: vendorId });
      vendorCandidates.push({ Vendor_x0020_Id: vendorId });
      vendorCandidates.push({ HangId: vendorId });
      vendorCandidates.push({ HangSanXuatId: vendorId });
      vendorCandidates.push({ Hang_x0020_san_x0020_xuatId: vendorId });
      vendorCandidates.push({ ManufacturerId: vendorId });
    }
    if (draft.vendorName) {
      vendorCandidates.push({ VendorName: draft.vendorName });
      vendorCandidates.push({ Vendor_x0020_Name: draft.vendorName });
      vendorCandidates.push({ Vendor: draft.vendorName });
      vendorCandidates.push({ Hang: draft.vendorName });
      vendorCandidates.push({ HangSanXuat: draft.vendorName });
      vendorCandidates.push({ Manufacturer: draft.vendorName });
    }
    vendorCandidates.push({});

    let updatedSuccess = false;
    let lastError: any = null;

    for (const vCandidate of vendorCandidates) {
      try {
        const payload = { ...basePayload, ...vCandidate };
        await this.updateItem(this.getConfiguredListTitle(), id, payload);
        updatedSuccess = true;
        break;
      } catch (err: any) {
        lastError = err;
      }
    }

    if (!updatedSuccess) {
      throw lastError || new Error(`Không thể cập nhật thiết bị #${id}.`);
    }

    const updated = await this.getById(id);
    return updated || { id, ...draft };
  }

  public async getVendorOptions(): Promise<{ value: string; label: string; id: number; vendorName?: string; vendorCode?: string }[]> {
    try {
      let items: any[] = [];
      try {
        items = await this.getAllItems<any>("TSS_Vendor");
      } catch {
        items = await this.getAllItems<any>("TSS_Vendors");
      }
      if (items && items.length > 0) {
        return items
          .filter((item) => item.IsActive !== false && item.IsActive !== "Inactive" && item.IsActive !== "Ngưng áp dụng")
          .map((item) => {
            const vName = item.VendorName || item.VendorID || item.VendorCode || String(item.Id);
            const vCode = item.VendorID || item.VendorCode || item.VendorName;
            return {
              value: vName,
              label: vCode && vCode !== vName ? `${vName} (${vCode})` : vName,
              id: item.Id,
              vendorName: item.VendorName || vName,
              vendorCode: vCode,
            };
          });
      }
    } catch {
      // ignore
    }
    return [];
  }

  public async getTicketOptions(): Promise<{ value: string; label: string; id: number; ticketCode: string }[]> {
    try {
      let items: any[] = [];
      const listTitle = ENV_TSS_TICKETS_LIST_TITLE || "TSS_Tickets";
      try {
        items = await this.getAllItems<any>(listTitle, {
          select: ["Id", "TicketCode", "TicketNumber", "Summary"],
          orderBy: [{ field: "Id", ascending: false }],
        });
      } catch {
        try {
          items = await this.getAllItems<any>(listTitle, {
            orderBy: [{ field: "Id", ascending: false }],
          });
        } catch {
          items = await this.getAllItems<any>(listTitle);
        }
      }
      if (items && items.length > 0) {
        return items.map((item) => {
          const code = item.TicketCode || item.TicketNumber || (typeof item.Id === "number" ? `TSS-${item.Id}` : "");
          const summary = item.Summary ? ` - ${item.Summary}` : "";
          return {
            value: String(item.Id),
            label: code ? `${code}${summary}` : `Ticket #${item.Id}`,
            id: typeof item.Id === "number" ? item.Id : 0,
            ticketCode: code || (typeof item.Id === "number" ? String(item.Id) : ""),
          };
        });
      }
    } catch {
      // ignore
    }
    return [];
  }

  public async getReplacements(): Promise<IDeviceReplacement[]> {
    const listTitle = ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE || "TSS_DeviceReplacements";
    let items: any[] = [];
    try {
      items = await this.getAllItems<any>(listTitle, {
        select: [
          "Id",
          "OldDeviceId/DeviceCode",
          "OldDeviceId/AssetCode",
          "OldDeviceId/SerialNumberNormalized",
          "OldDeviceId/SerialNumber",
          "OldDeviceId/Title",
          "OldDeviceIdId",
          "TicketId/TicketCode",
          "TicketId/TicketNumber",
          "TicketIdId",
          "NewSerial",
          "ReplacementAt",
          "RmaCaseNo",
          "Note",
        ],
        expand: ["OldDeviceId", "TicketId"],
        orderBy: [{ field: "Created", ascending: false }],
      });
    } catch {
      try {
        items = await this.getAllItems<any>(listTitle, {
          expand: ["OldDeviceId", "TicketId"],
          orderBy: [{ field: "Created", ascending: false }],
        });
      } catch {
        try {
          items = await this.getAllItems<any>(listTitle, {
            expand: ["OldDeviceId"],
            orderBy: [{ field: "Created", ascending: false }],
          });
        } catch {
          try {
            items = await this.getAllItems<any>(listTitle);
          } catch {
            items = [];
          }
        }
      }
    }

    return items.map((item) => {
      const oldDevObj = item.OldDeviceId || item.OldDevice;
      const oldDeviceId =
        typeof item.OldDeviceIdId === "number"
          ? item.OldDeviceIdId
          : typeof item.OldDeviceId === "number"
          ? item.OldDeviceId
          : typeof oldDevObj === "object" && oldDevObj
          ? oldDevObj.Id || 0
          : 0;

      const assetCode =
        typeof item.AssetCode === "string" && item.AssetCode.trim()
          ? item.AssetCode
          : typeof oldDevObj === "object" && oldDevObj
          ? oldDevObj.DeviceCode || oldDevObj.AssetCode || oldDevObj.Title || ""
          : "";

      const oldSerialNumber =
        typeof item.OldSerialNumber === "string" && item.OldSerialNumber.trim()
          ? item.OldSerialNumber
          : typeof oldDevObj === "object" && oldDevObj
          ? oldDevObj.SerialNumberNormalized || oldDevObj.SerialNumber || ""
          : "";

      const tObj = item.TicketId || item.TicketID || item.Ticket;
      let ticketDisplay = "";
      if (typeof tObj === "object" && tObj !== null) {
        ticketDisplay = tObj.TicketCode || tObj.TicketNumber || (typeof tObj.Id === "number" ? String(tObj.Id) : "");
      } else if (typeof item.TicketCode === "string" && item.TicketCode.trim()) {
        ticketDisplay = item.TicketCode.trim();
      } else if (typeof item.TicketId === "string" && item.TicketId.trim()) {
        ticketDisplay = item.TicketId.trim();
      } else if (typeof item.TicketIdId === "number") {
        ticketDisplay = String(item.TicketIdId);
      }

      const replacementDate = item.ReplacementAt ? new Date(item.ReplacementAt) : new Date();
      const dateStr = !isNaN(replacementDate.getTime())
        ? replacementDate.toISOString().slice(0, 10)
        : String(item.ReplacementAt || "");

      const cleanNote = typeof item.Note === "string"
        ? item.Note.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim()
        : undefined;

      return {
        id: typeof item.Id === "number" ? item.Id : Date.now(),
        oldDeviceId,
        assetCode,
        oldSerialNumber,
        newSerial: typeof item.NewSerial === "string" ? item.NewSerial : "",
        replacementAt: dateStr,
        rmaCaseNo: typeof item.RmaCaseNo === "string" ? item.RmaCaseNo : undefined,
        ticketId: ticketDisplay || (typeof item.TicketIdId === "number" ? String(item.TicketIdId) : undefined),
        note: cleanNote,
      };
    });
  }

  public async createReplacement(draft: IDeviceReplacementDraft): Promise<IDeviceReplacement> {
    const listTitle = ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE || "TSS_DeviceReplacements";
    const replaceDate =
      typeof draft.replacementAt === "string"
        ? new Date(draft.replacementAt)
        : draft.replacementAt;

    const isoDate = !isNaN(replaceDate.getTime()) ? replaceDate.toISOString() : new Date().toISOString();

    const basePayload: Record<string, any> = {
      NewSerial: draft.newSerial,
      ReplacementAt: isoDate,
      RmaCaseNo: draft.rmaCaseNo || undefined,
      Note: draft.note || undefined,
    };

    let ticketIdNum: number | undefined;
    if (draft.ticketId) {
      const parsed = Number(draft.ticketId);
      if (!isNaN(parsed) && parsed > 0) {
        ticketIdNum = parsed;
      }
    }

    const devId = draft.oldDeviceId;
    const lookupCandidates: Record<string, any>[] = [
      { OldDeviceIdId: devId, ...(ticketIdNum ? { TicketIdId: ticketIdNum } : {}) },
      { OldDeviceId: devId, ...(ticketIdNum ? { TicketIdId: ticketIdNum } : {}) },
      { OldDeviceIdId: devId, ...(ticketIdNum ? { TicketId: ticketIdNum } : {}) },
      { OldDeviceId: devId, ...(ticketIdNum ? { TicketId: ticketIdNum } : {}) },
      { DeviceIdId: devId, ...(ticketIdNum ? { TicketIdId: ticketIdNum } : {}) },
      { DeviceId: devId, ...(ticketIdNum ? { TicketId: ticketIdNum } : {}) },
      { OldDeviceIdId: devId },
      { OldDeviceId: devId },
      {},
    ];

    let created: any = null;
    let lastError: any = null;

    for (const candidate of lookupCandidates) {
      try {
        const payload = { ...basePayload, ...candidate };
        created = await this.addItem<any>(listTitle, payload);
        if (created) break;
      } catch (err: any) {
        lastError = err;
      }
    }

    if (!created) {
      throw lastError || new Error("Không thể ghi nhận thông tin đổi Serial vào TSS_DeviceReplacements.");
    }

    return {
      id: created.Id || Date.now(),
      oldDeviceId: draft.oldDeviceId,
      assetCode: draft.assetCode,
      oldSerialNumber: draft.oldSerialNumber,
      newSerial: draft.newSerial,
      replacementAt: typeof draft.replacementAt === "string" ? draft.replacementAt : draft.replacementAt.toISOString().slice(0, 10),
      rmaCaseNo: draft.rmaCaseNo,
      ticketId: draft.ticketId,
      note: draft.note,
    };
  }

  private async resolveVendorId(vendorNameOrCode: string): Promise<number | undefined> {
    if (!vendorNameOrCode) return undefined;
    const num = Number(vendorNameOrCode);
    if (!isNaN(num) && num > 0) return num;

    const target = vendorNameOrCode.trim().toLowerCase();
    try {
      let vendors: any[] = [];
      try {
        vendors = await this.getAllItems<any>("TSS_Vendor");
      } catch {
        vendors = await this.getAllItems<any>("TSS_Vendors");
      }
      if (!vendors || vendors.length === 0) return undefined;

      let match = vendors.find(
        (v) =>
          (v.VendorID && String(v.VendorID).trim().toLowerCase() === target) ||
          (v.VendorCode && String(v.VendorCode).trim().toLowerCase() === target) ||
          (v.VendorName && String(v.VendorName).trim().toLowerCase() === target)
      );
      if (!match) {
        match = vendors.find(
          (v) =>
            (v.VendorID && String(v.VendorID).trim().toLowerCase().includes(target)) ||
            (v.VendorCode && String(v.VendorCode).trim().toLowerCase().includes(target)) ||
            (v.VendorName && String(v.VendorName).trim().toLowerCase().includes(target)) ||
            target.includes(String(v.VendorName || "").trim().toLowerCase()) ||
            target.includes(String(v.VendorID || "").trim().toLowerCase()) ||
            target.includes(String(v.VendorCode || "").trim().toLowerCase())
        );
      }
      return match ? match.Id : undefined;
    } catch {
      // ignore
    }
    return undefined;
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICES_LIST_TITLE) {
      throw new Error("TSS_DEVICES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICES_LIST_TITLE;
  }

  private mapAsset(item: any): IAsset {
    const projObj = item.ProjectId || item.Project || item.SupportProject;
    const supportProjectId =
      typeof item.ProjectIdId === "number"
        ? item.ProjectIdId
        : typeof item.ProjectId === "number"
        ? item.ProjectId
        : typeof item.Project === "number"
        ? item.Project
        : typeof item.SupportProjectId === "number"
        ? item.SupportProjectId
        : typeof projObj === "object" && projObj
        ? projObj.Id || 0
        : 0;

    const custObj = item.CustomerId || item.Customer;
    const customerName = typeof custObj === "object" && custObj ? custObj.Title || custObj.CustomerName : undefined;

    const vendorObj = item.VendorId || item.VendorID || item.Vendor || item.Vendor_x0020_ID || item.Hang || item.HangSanXuat || item.Manufacturer;
    let vendorName = "";
    if (typeof vendorObj === "object" && vendorObj && vendorObj !== null) {
      vendorName = vendorObj.VendorName || vendorObj.VendorID || vendorObj.VendorCode || vendorObj.Title || (typeof vendorObj.Id === "number" ? `Hãng #${vendorObj.Id}` : "");
    } else if (typeof item.VendorName === "string" && item.VendorName.trim()) {
      vendorName = item.VendorName.trim();
    } else if (typeof item.Vendor_x0020_Name === "string" && item.Vendor_x0020_Name.trim()) {
      vendorName = item.Vendor_x0020_Name.trim();
    } else if (typeof item.Vendor === "string" && item.Vendor.trim()) {
      vendorName = item.Vendor.trim();
    } else if (typeof item.Hang === "string" && item.Hang.trim()) {
      vendorName = item.Hang.trim();
    } else if (typeof item.HangSanXuat === "string" && item.HangSanXuat.trim()) {
      vendorName = item.HangSanXuat.trim();
    } else {
      const vId =
        typeof item.VendorIdId === "number"
          ? item.VendorIdId
          : typeof item.VendorIDId === "number"
          ? item.VendorIDId
          : typeof item.VendorId === "number"
          ? item.VendorId
          : typeof item.Vendor_x0020_IDId === "number"
          ? item.Vendor_x0020_IDId
          : typeof item.HangId === "number"
          ? item.HangId
          : typeof item.HangSanXuatId === "number"
          ? item.HangSanXuatId
          : typeof item.ManufacturerId === "number"
          ? item.ManufacturerId
          : undefined;
      vendorName = vId ? `Hãng #${vId}` : "";
    }
    const vendorId =
      typeof item.VendorIdId === "number"
        ? item.VendorIdId
        : typeof item.VendorIDId === "number"
        ? item.VendorIDId
        : typeof item.VendorId === "number"
        ? item.VendorId
        : typeof item.VendorId === "object" && item.VendorId
        ? item.VendorId.Id
        : typeof item.Vendor_x0020_IDId === "number"
        ? item.Vendor_x0020_IDId
        : typeof item.HangId === "number"
        ? item.HangId
        : typeof item.HangSanXuatId === "number"
        ? item.HangSanXuatId
        : typeof item.ManufacturerId === "number"
        ? item.ManufacturerId
        : typeof vendorObj === "object" && vendorObj
        ? vendorObj.Id
        : undefined;

    return {
      id: typeof item.Id === "number" ? item.Id : 0,
      assetCode: typeof item.DeviceCode === "string" ? item.DeviceCode : "",
      assetName: typeof item.DeviceName === "string" ? item.DeviceName : item.DeviceCode || "Thiết bị",
      assetType: typeof item.DeviceType === "string" ? item.DeviceType : "Switch",
      techGroup: typeof item.TechnologyGroup === "string" ? item.TechnologyGroup : undefined,
      supportProjectId,
      customerName,
      serialNumber: typeof item.SerialNumberNormalized === "string" ? item.SerialNumberNormalized : "",
      vendorName,
      vendorId,
      partNumber: typeof item.PartNumber === "string" ? item.PartNumber : "PN-GENERIC",
      installationLocation: typeof item.InstallationLocation === "string" ? item.InstallationLocation : undefined,
      warrantyStartAt: this.getOptionalDate(item, "SupportStartAt"),
      warrantyEndAt: this.getOptionalDate(item, "SupportEndAt"),
      status: this.getStatus(item.Status),
    };
  }

  private getStatus(value: any): AssetStatus {
    if (typeof value !== "string" || ASSET_STATUSES.indexOf(value as AssetStatus) < 0) {
      return "Operating";
    }
    return value as AssetStatus;
  }

  private getOptionalDate(item: any, field: string): Date | undefined {
    const value = item[field];
    if (!value) return undefined;
    const d = new Date(value);
    return isNaN(d.getTime()) ? undefined : d;
  }
}
