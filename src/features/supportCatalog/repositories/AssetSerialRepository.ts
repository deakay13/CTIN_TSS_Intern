import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_DEVICES_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

export default class AssetSerialRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  private getConfiguredListTitle(): string {
    if (!ENV_TSS_DEVICES_LIST_TITLE) {
      throw new Error("TSS_DEVICES_LIST_TITLE is not configured.");
    }
    return ENV_TSS_DEVICES_LIST_TITLE;
  }

  private escapeODataLiteral(value: string): string {
    return value.replace(/'/g, "''");
  }

  public async checkSerialExists(serialNumber: string, excludeId?: number): Promise<boolean> {
    if (!serialNumber || !serialNumber.trim()) return false;
    const normalized = serialNumber.trim();
    const result = await this.getItems<any>(this.getConfiguredListTitle(), {
      select: ["Id", "SerialNumberNormalized"],
      filter: `SerialNumberNormalized eq '${this.escapeODataLiteral(normalized)}'`,
      top: 2,
    });
    return result.items.some((item) => Number(item.Id) !== excludeId);
  }

  public async findDuplicateSerials(serials: string[]): Promise<Set<string>> {
    const duplicates = new Set<string>();
    const validSerials = serials.map(s => s?.trim()).filter(s => !!s);
    if (validSerials.length === 0) return duplicates;

    const BATCH_SIZE = 40;
    for (let i = 0; i < validSerials.length; i += BATCH_SIZE) {
      const batch = validSerials.slice(i, i + BATCH_SIZE);
      const filterConditions = batch.map(s => `SerialNumberNormalized eq '${this.escapeODataLiteral(s)}'`).join(" or ");
      
      try {
        const items = await this.getAllItems<any>(this.getConfiguredListTitle(), {
          select: ["SerialNumberNormalized"],
          filter: filterConditions,
        });
        
        if (items && items.length > 0) {
          items.forEach(item => {
            if (item.SerialNumberNormalized) {
              duplicates.add(item.SerialNumberNormalized.toLowerCase());
            }
          });
        }
      } catch (err) {
        console.warn("[AssetRepository] Failed to fetch duplicate batch", err);
      }
    }
    return duplicates;
  }
}
