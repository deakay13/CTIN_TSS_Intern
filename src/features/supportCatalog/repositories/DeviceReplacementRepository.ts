import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { IDeviceReplacement, IDeviceReplacementDraft } from "../models/IDeviceReplacement";

export default class DeviceReplacementRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getReplacements(): Promise<IDeviceReplacement[]> {
    const listTitle = ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE || "TSS_DeviceReplacements";
    let items: any[] = [];
    try {
      items = await this.getAllItems<any>(listTitle);
    } catch {
      items = [];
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
}
