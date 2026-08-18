import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

import type { IAssetRmaCase } from "../models/IAssetRmaCase";
import { AssetRmaMapper, ASSET_RMA_FIELDS, type IAssetRmaListItem } from "../helpers/AssetRmaMapper";
import { AssetRmaCommandRepository } from "./AssetRmaCommandRepository";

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
      select: Object.values(ASSET_RMA_FIELDS),
    });
    return item ? AssetRmaMapper.mapCase(item) : undefined;
  }

  public async getAllCases(): Promise<IAssetRmaCase[]> {
    let items: IAssetRmaListItem[] = [];
    try {
      items = await this.getAllItems<IAssetRmaListItem>(this.getConfiguredListTitle(), {
        select: Object.values(ASSET_RMA_FIELDS),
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
