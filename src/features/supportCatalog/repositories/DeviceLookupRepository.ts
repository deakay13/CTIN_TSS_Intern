import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_DEVICES_LIST_TITLE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";

export default class DeviceLookupRepository extends ListRepository {
  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAssetOptions(): Promise<{ value: string; label: string; serial?: string; name?: string; code?: string; projectId?: string | number }[]> {
    try {
      const items = await this.getAllItems<any>(ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices", {
        select: ["Id", "DeviceCode", "DeviceName", "Title", "SerialNumberNormalized"],
      });
      if (items && items.length > 0) {
        return items.map((item) => {
          const code = item.DeviceCode || item.Title;
          const name = item.DeviceName || item.Title;
          const serial = item.SerialNumberNormalized || "";
          if (!code && !name) return null;
          const labelParts = [];
          if (code) labelParts.push(code);
          if (name && name !== code) labelParts.push(name);
          const label = labelParts.join(" - ");
          return {
            value: String(item.Id),
            label,
            subtitle: serial ? `SN: ${serial}` : undefined,
            code,
            serial,
            name,
            projectId: item.SupportProjectIdId || item.ProjectIdId || item.SupportProjectId || item.ProjectId || item.Project,
          };
        }).filter(Boolean) as any[];
      }
    } catch {
      // ignore
    }
    return [];
  }

  public async getDeviceOptions(): Promise<{ value: string; label: string }[]> {
    return this.getAssetOptions();
  }

  public async findDeviceIdsBySerialNumbers(
    serialNumbers: readonly string[],
  ): Promise<readonly { id: number; serialNumber: string }[]> {
    const uniqueSerials = Array.from(new Set(
      serialNumbers.map((serialNumber) => serialNumber.trim()).filter(Boolean),
    ));
    const matches = new Map<string, { id: number; serialNumber: string }>();
    const batchSize = 40;
    const listTitle = ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices";

    for (let offset = 0; offset < uniqueSerials.length; offset += batchSize) {
      const batch = uniqueSerials.slice(offset, offset + batchSize);
      const result = await this.getItems<any>(listTitle, {
        select: ["Id", "SerialNumberNormalized"],
        filter: `(${batch.map((serialNumber) => `SerialNumberNormalized eq '${serialNumber.replace(/'/g, "''")}'`).join(" or ")})`,
        top: batch.length,
      });
      result.items.forEach((item) => {
        const id = Number(item.Id);
        const serialNumber = String(item.SerialNumberNormalized || "").trim();
        if (Number.isInteger(id) && id > 0 && serialNumber) {
          matches.set(serialNumber.toLowerCase(), { id, serialNumber });
        }
      });
    }

    return Array.from(matches.values());
  }

  public normalizeSearchText(value: string): string {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .trim();
  }

  public async searchDeviceOptions(keyword: string, selectedIds: readonly string[] = [], nextLink?: string): Promise<{ options: { value: string; label: string; subtitle?: string; serial?: string }[]; nextLink?: string }> {
    let items: any[];
    let responseNextLink: string | undefined;
    if (nextLink) {
      const page = await this.getItemsByUrl<any>(nextLink);
      items = page.items;
      responseNextLink = page.nextLink;
    } else {
      const normalizedKeyword = keyword.trim().replace(/'/g, "''");
      const validSelectedIds = selectedIds
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0);

      let selectedItems: any[] = [];
      if (validSelectedIds.length > 0) {
        // Chunk validSelectedIds to avoid URL length limit (400 Bad Request)
        const chunkSize = 40;
        const chunks: number[][] = [];
        for (let i = 0; i < validSelectedIds.length; i += chunkSize) {
          chunks.push(validSelectedIds.slice(i, i + chunkSize));
        }
        const chunkPromises = chunks.map((chunk) => {
          const chunkFilter = `(${chunk.map((id) => `Id eq ${id}`).join(" or ")})`;
          return this.getItems<any>(ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices", {
            select: ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized"],
            filter: chunkFilter,
            top: 50,
          }).then((p) => p.items);
        });
        const chunkResults = await Promise.all(chunkPromises);
        selectedItems = chunkResults.flat();
      }

      let searchItems: any[] = [];
      const listTitle = ENV_TSS_DEVICES_LIST_TITLE || "TSS_Devices";
      const select = ["Id", "DeviceCode", "DeviceName", "SerialNumberNormalized"];
      const orderBy = [{ field: "DeviceCode", ascending: true }];
      if (normalizedKeyword) {
        // TSS_Devices exceeds the list-view threshold. A contains filter cannot
        // use SharePoint indexes, so search each indexed column by prefix instead.
        const searchPages = await Promise.all([
          "DeviceCode",
          "DeviceName",
          "SerialNumberNormalized",
        ].map((field) => this.getItems<any>(listTitle, {
          select,
          filter: `startswith(${field},'${normalizedKeyword}')`,
          top: 50,
          orderBy,
        })));
        const searchMap = new Map<number, any>();
        searchPages.forEach((page) => page.items.forEach((item) => searchMap.set(item.Id, item)));
        searchItems = Array.from(searchMap.values())
          .sort((left, right) => String(left.DeviceCode || left.Title || "").localeCompare(String(right.DeviceCode || right.Title || "")))
          .slice(0, 50);
      } else {
        const page = await this.getItems<any>(listTitle, {
          select,
          top: 50,
          orderBy,
        });
        searchItems = page.items;
        responseNextLink = page.nextLink;
      }

      // Merge searchItems and selectedItems
      const mergedMap = new Map<number, any>();
      selectedItems.forEach((item) => mergedMap.set(item.Id, item));
      searchItems.forEach((item) => mergedMap.set(item.Id, item));
      items = Array.from(mergedMap.values());
    }

    const options = items
      .map((item) => {
        const code = item.DeviceCode || item.Title;
        const name = item.DeviceName || item.Title;
        const serial = item.SerialNumberNormalized || "";
        if (!code && !name) return null;
        return {
          value: String(item.Id),
          label: code && name && code !== name ? `${code} - ${name}` : code || name,
          subtitle: serial ? `SN: ${serial}` : undefined,
          serial,
        };
      })
      .filter(Boolean) as { value: string; label: string; subtitle?: string; serial?: string }[];
    return { options, nextLink: responseNextLink };
  }
}
