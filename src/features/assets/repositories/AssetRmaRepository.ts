import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import {
  ASSET_RMA_STATUSES,
  type AssetRmaStatus,
  type IAssetRmaCase,
} from "../models/IAssetRmaCase";

const ASSET_RMA_FIELDS = {
  id: "Id",
  ticketId: "TicketId",
  assetId: "AssetId",
  originalSerialNumber: "OriginalSerialNumber",
  replacementSerialNumber: "ReplacementSerialNumber",
  vendorCaseReference: "VendorCaseReference",
  status: "Status",
  openedAt: "OpenedAt",
} as const;

type IAssetRmaListItem = Record<string, string | number | undefined>;

export default class AssetRmaRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getById(id: number): Promise<IAssetRmaCase | undefined> {
    const item = await this.getItemById<IAssetRmaListItem>(this.getConfiguredListTitle(), id, {
      select: Object.values(ASSET_RMA_FIELDS),
    });
    return item ? this.mapCase(item) : undefined;
  }

  public async create(input: Omit<IAssetRmaCase, "id">): Promise<IAssetRmaCase> {
    const item = await this.addItem<IAssetRmaListItem>(
      this.getConfiguredListTitle(),
      this.toListItem(input),
    );
    return this.mapCase(item);
  }

  public async update(
    id: number,
    changes: Partial<IAssetRmaCase>,
  ): Promise<IAssetRmaCase> {
    await this.updateItem<IAssetRmaListItem>(
      this.getConfiguredListTitle(),
      id,
      this.toListItem(changes),
    );
    const updatedCase = await this.getById(id);
    if (!updatedCase) throw new Error(`Asset RMA case #${id} was not found after update.`);
    return updatedCase;
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE) {
      throw new Error("TSS_DEVICE_REPLACEMENTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE;
  }

  private toListItem(input: Partial<IAssetRmaCase>): Record<string, unknown> {
    const data: Record<string, unknown> = {};
    this.assign(data, ASSET_RMA_FIELDS.ticketId, input.ticketId);
    this.assign(data, ASSET_RMA_FIELDS.assetId, input.assetId);
    this.assign(data, ASSET_RMA_FIELDS.originalSerialNumber, input.originalSerialNumber);
    this.assign(data, ASSET_RMA_FIELDS.replacementSerialNumber, input.replacementSerialNumber);
    this.assign(data, ASSET_RMA_FIELDS.vendorCaseReference, input.vendorCaseReference);
    this.assign(data, ASSET_RMA_FIELDS.status, input.status);
    this.assign(data, ASSET_RMA_FIELDS.openedAt, input.openedAt?.toISOString());
    return data;
  }

  private assign(data: Record<string, unknown>, field: string, value: unknown): void {
    if (value !== undefined) data[field] = value;
  }

  private mapCase(item: IAssetRmaListItem): IAssetRmaCase {
    return {
      id: this.getRequiredNumber(item, ASSET_RMA_FIELDS.id),
      ticketId: this.getRequiredNumber(item, ASSET_RMA_FIELDS.ticketId),
      assetId: this.getRequiredNumber(item, ASSET_RMA_FIELDS.assetId),
      originalSerialNumber: this.getRequiredString(item, ASSET_RMA_FIELDS.originalSerialNumber),
      replacementSerialNumber: this.getOptionalString(item, ASSET_RMA_FIELDS.replacementSerialNumber),
      vendorCaseReference: this.getOptionalString(item, ASSET_RMA_FIELDS.vendorCaseReference),
      status: this.getStatus(item[ASSET_RMA_FIELDS.status]),
      openedAt: this.getRequiredDate(item, ASSET_RMA_FIELDS.openedAt),
    };
  }

  private getRequiredNumber(item: IAssetRmaListItem, field: string): number {
    const value = item[field];
    if (typeof value !== "number") throw new Error(`Asset RMA field '${field}' is required.`);
    return value;
  }

  private getRequiredString(item: IAssetRmaListItem, field: string): string {
    const value = item[field];
    if (typeof value !== "string" || !value.trim()) {
      throw new Error(`Asset RMA field '${field}' is required.`);
    }
    return value;
  }

  private getOptionalString(item: IAssetRmaListItem, field: string): string | undefined {
    const value = item[field];
    return typeof value === "string" && value.trim() ? value : undefined;
  }

  private getStatus(value: IAssetRmaListItem[string]): AssetRmaStatus {
    if (typeof value !== "string" || ASSET_RMA_STATUSES.indexOf(value as AssetRmaStatus) < 0) {
      throw new Error("Asset RMA case has an invalid Status value.");
    }
    return value as AssetRmaStatus;
  }

  private getRequiredDate(item: IAssetRmaListItem, field: string): Date {
    const value = item[field];
    const date = typeof value === "string" ? new Date(value) : undefined;
    if (!date || Number.isNaN(date.getTime())) {
      throw new Error(`Asset RMA field '${field}' is not a valid date.`);
    }
    return date;
  }
}
