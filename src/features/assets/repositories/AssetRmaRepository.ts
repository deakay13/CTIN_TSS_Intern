import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { IAssetRmaCase } from "../models/IAssetRmaCase";
import { AssetRmaMapper, ASSET_RMA_FIELDS, type IAssetRmaListItem } from "../helpers/AssetRmaMapper";
import { AssetRmaCommandRepository } from "./AssetRmaCommandRepository";

const RMA_QUERY_SELECT = [
  ASSET_RMA_FIELDS.id,
  `${ASSET_RMA_FIELDS.ticket}/Id`,
  `${ASSET_RMA_FIELDS.asset}/Id`,
  `${ASSET_RMA_FIELDS.asset}/DeviceCode`,
  ASSET_RMA_FIELDS.replacementSerialNumber,
  ASSET_RMA_FIELDS.vendorCaseReference,
  ASSET_RMA_FIELDS.openedAt,
  ASSET_RMA_FIELDS.note,
  `${ASSET_RMA_FIELDS.owner}/Id`,
  `${ASSET_RMA_FIELDS.owner}/Title`,
  `${ASSET_RMA_FIELDS.owner}/FullName`,
  ASSET_RMA_FIELDS.receivedAt,
  ASSET_RMA_FIELDS.defectReceivedAt,
  ASSET_RMA_FIELDS.defectReturnedAt,
  ASSET_RMA_FIELDS.replacementAt, // Added ReplacementAt
];

export default class AssetRmaRepository extends ListRepository {
  private commandRepo: AssetRmaCommandRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.commandRepo = new AssetRmaCommandRepository(this);
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE) {
      throw new Error("TSS_DEVICE_REPLACEMENTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE;
  }

  public async getById(id: number): Promise<IAssetRmaCase | undefined> {
    const item = await this.getItemById<IAssetRmaListItem>(this.getConfiguredListTitle(), id, {
      select: RMA_QUERY_SELECT,
      expand: [ASSET_RMA_FIELDS.ticket, ASSET_RMA_FIELDS.asset, ASSET_RMA_FIELDS.owner],
    });
    return item ? AssetRmaMapper.mapCase(item) : undefined;
  }

  public async getAllCases(): Promise<IAssetRmaCase[]> {
    let items: IAssetRmaListItem[] = [];
    try {
      items = await this.getAllItems<IAssetRmaListItem>(this.getConfiguredListTitle(), {
        select: RMA_QUERY_SELECT,
        expand: [ASSET_RMA_FIELDS.ticket, ASSET_RMA_FIELDS.asset, ASSET_RMA_FIELDS.owner],
        top: 4000,
      });
    } catch (e) {
      console.warn("Failed to fetch all RMA cases", e);
      return [];
    }
    return items.map((i) => AssetRmaMapper.mapCase(i));
  }

  public async create(input: Omit<IAssetRmaCase, "id">): Promise<IAssetRmaCase> {
    return this.commandRepo.create(input);
  }

  public async update(id: number, changes: Partial<IAssetRmaCase>): Promise<IAssetRmaCase> {
    return this.commandRepo.update(id, changes);
  }
}
