import type ListRepository from "@core/repositories/ListRepository";
import type { IAssetRmaCase } from "../models/IAssetRmaCase";
import { AssetRmaMapper, type IAssetRmaListItem } from "../helpers/AssetRmaMapper";
import { ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE } from "@config/EnvConfig";

export class AssetRmaCommandRepository {
  public constructor(private readonly repo: ListRepository) {}

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE) {
      throw new Error("TSS_DEVICE_REPLACEMENTS_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICE_REPLACEMENTS_LIST_TITLE;
  }

  public async create(input: Omit<IAssetRmaCase, "id">): Promise<IAssetRmaCase> {
    if (!Number.isInteger(input.assetId) || input.assetId <= 0) {
      throw new Error("Thiết bị RMA không hợp lệ.");
    }
    if (!input.replacementSerialNumber?.trim()) {
      throw new Error("Số Serial thay thế là bắt buộc.");
    }
    if (!input.replacementAt) {
      throw new Error("Ngày thay thế là bắt buộc.");
    }
    if (!input.owner) {
      throw new Error("Người phụ trách là bắt buộc.");
    }
    if (!input.receivedAt) {
      throw new Error("Ngày nhận thiết bị mới là bắt buộc.");
    }
    const item = await this.repo.addItem<IAssetRmaListItem>(
      this.getConfiguredListTitle(),
      AssetRmaMapper.toListItem(input),
    );
    return AssetRmaMapper.mapCase(item);
  }

  public async update(
    id: number,
    changes: Partial<IAssetRmaCase>,
  ): Promise<IAssetRmaCase> {
    await this.repo.updateItem<IAssetRmaListItem>(
      this.getConfiguredListTitle(),
      id,
      AssetRmaMapper.toListItem(changes),
    );
    const updatedItem = await this.repo.getItemById<IAssetRmaListItem>(this.getConfiguredListTitle(), id);
    if (!updatedItem) throw new Error(`Asset RMA case #${id} was not found after update.`);
    return AssetRmaMapper.mapCase(updatedItem);
  }
}
