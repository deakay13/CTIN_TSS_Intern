import { SPHttpClient } from "@microsoft/sp-http";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_CHANNELS_LIST_TITLE,
  ENV_TSS_TICKETS_LIST_TITLE,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import type { ITicketChannel, ITicketChannelDraft } from "../models/ITicketChannel";
import type { ITicketChannelRepository } from "./interfaces/ITicketChannelRepository";

interface ITicketChannelRow {
  readonly Id?: unknown;
  readonly Title?: unknown;
  readonly ChannelCode?: unknown;
  readonly IsActive?: unknown;
  readonly SortOrder?: unknown;
  readonly IsSystem?: unknown;
  readonly "@odata.etag"?: string;
  readonly __metadata?: { readonly etag?: string };
}

export class TicketChannelConcurrencyError extends Error {
  public constructor() {
    super("Dữ liệu đã được người khác cập nhật. Vui lòng tải lại và thử lại.");
    this.name = "TicketChannelConcurrencyError";
    Object.setPrototypeOf(this, TicketChannelConcurrencyError.prototype);
  }
}

export default class TicketChannelRepository extends ListRepository implements ITicketChannelRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async listAll(): Promise<readonly ITicketChannel[]> {
    const rows = await this.getAllItems<ITicketChannelRow>(this.listTitle, {
      select: ["Id", "Title", "ChannelCode", "IsActive", "SortOrder", "IsSystem"],
      orderBy: [{ field: "SortOrder", ascending: true }, { field: "Title", ascending: true }],
      top: 200,
    });
    return rows.map((row) => this.map(row));
  }

  public async listActive(): Promise<readonly ITicketChannel[]> {
    const rows = await this.getAllItems<ITicketChannelRow>(this.listTitle, {
      select: ["Id", "Title", "ChannelCode", "IsActive", "SortOrder", "IsSystem"],
      filter: "IsActive eq 1",
      orderBy: [{ field: "SortOrder", ascending: true }, { field: "Title", ascending: true }],
      top: 200,
    });
    return rows.map((row) => this.map(row));
  }

  public async findById(id: number): Promise<ITicketChannel | undefined> {
    const row = await this.getItemById<ITicketChannelRow>(this.listTitle, id, {
      select: ["Id", "Title", "ChannelCode", "IsActive", "SortOrder", "IsSystem"],
    });
    return row ? this.map(row) : undefined;
  }

  public async findByCode(code: string): Promise<ITicketChannel | undefined> {
    const normalized = code.trim();
    if (!normalized) return undefined;
    const result = await this.getItems<ITicketChannelRow>(this.listTitle, {
      select: ["Id", "Title", "ChannelCode", "IsActive", "SortOrder", "IsSystem"],
      filter: `ChannelCode eq '${normalized.replace(/'/g, "''")}'`,
      top: 2,
    });
    const row = result.items.find((item) => String(item.ChannelCode || "").toLocaleLowerCase() === normalized.toLocaleLowerCase());
    return row ? this.map(row) : undefined;
  }

  public async isReferenced(id: number): Promise<boolean> {
    const result = await this.getItems<{ Id?: unknown }>(this.ticketListTitle, {
      select: ["Id"],
      filter: `ChannelIdId eq ${id}`,
      top: 1,
    });
    return result.items.length > 0;
  }

  public async create(draft: ITicketChannelDraft): Promise<ITicketChannel> {
    const created = await this.addItem<ITicketChannelRow>(this.listTitle, this.toPayload(draft));
    const id = Number(created.Id);
    return (Number.isInteger(id) && id > 0 ? await this.findById(id) : undefined) || this.map(created);
  }

  public async update(id: number, draft: ITicketChannelDraft, expectedEtag?: string): Promise<ITicketChannel> {
    const entityType = await this.ensureListItemEntityType(this.listTitle);
    const response = await this.context.spHttpClient.post(
      this.buildListItemEndpoint(this.listTitle, id),
      SPHttpClient.configurations.v1,
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
          "IF-MATCH": expectedEtag || "*",
          "X-HTTP-Method": "MERGE",
        },
        body: JSON.stringify({ __metadata: { type: entityType }, ...this.toPayload(draft) }),
      },
    );
    if (!response.ok) {
      if (response.status === 412) throw new TicketChannelConcurrencyError();
      throw new Error(`Không thể cập nhật kênh tiếp nhận. Mã lỗi ${response.status}. ${await response.text()}`);
    }
    const updated = await this.findById(id);
    if (!updated) throw new Error("Đã cập nhật nhưng không thể tải lại kênh tiếp nhận.");
    return updated;
  }

  private get listTitle(): string {
    if (!ENV_TSS_TICKET_CHANNELS_LIST_TITLE) throw new Error("TSS_TICKET_CHANNELS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKET_CHANNELS_LIST_TITLE;
  }

  private get ticketListTitle(): string {
    if (!ENV_TSS_TICKETS_LIST_TITLE) throw new Error("TSS_TICKETS_LIST_TITLE is not configured.");
    return ENV_TSS_TICKETS_LIST_TITLE;
  }

  private map(row: ITicketChannelRow): ITicketChannel {
    const id = Number(row.Id);
    const code = String(row.ChannelCode || "").trim();
    const label = String(row.Title || "").trim();
    if (!Number.isInteger(id) || id <= 0 || !code || !label) {
      throw new Error("Dữ liệu kênh tiếp nhận trên SharePoint không hợp lệ.");
    }
    return {
      id,
      code,
      label,
      isActive: this.normalizeBoolean(row.IsActive),
      sortOrder: Number(row.SortOrder) || 0,
      isSystem: this.normalizeBoolean(row.IsSystem),
      etag: row["@odata.etag"] || row.__metadata?.etag,
    };
  }

  private toPayload(draft: ITicketChannelDraft): Record<string, unknown> {
    return {
      Title: draft.label,
      ChannelCode: draft.code,
      IsActive: draft.isActive,
      SortOrder: draft.sortOrder,
      IsSystem: draft.isSystem,
    };
  }
}
