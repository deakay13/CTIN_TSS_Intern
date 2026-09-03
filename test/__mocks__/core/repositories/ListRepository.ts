import type { IListQueryOptions } from "../../../../src/core/models/IListQuery";

export default class ListRepository {
  protected context: any;
  protected targetSiteUrl?: string;
  protected cache: Map<string, any> = new Map();

  public constructor(context: any, targetSiteUrl?: string) {
    this.context = context;
    this.targetSiteUrl = targetSiteUrl;
  }

  public clearCache(): void {
    this.cache.clear();
  }

  protected get webAbsoluteUrl(): string {
    return (this.targetSiteUrl || this.context?.pageContext?.web?.absoluteUrl || "https://mock.sharepoint.com").replace(/\/$/, "");
  }

  public async getItems<T = any>(
    _listTitle: string,
    _options: IListQueryOptions = {},
    _signal?: AbortSignal,
  ): Promise<{ items: T[]; nextLink?: string }> {
    return { items: [] };
  }

  public async getItemsByUrl<T = any>(
    _nextLink: string,
    _signal?: AbortSignal,
  ): Promise<{ items: T[]; nextLink?: string }> {
    return { items: [] };
  }

  public async getFieldChoices(
    _listTitle: string,
    _fieldName: string,
  ): Promise<string[]> {
    return [];
  }

  public async getAllItems<T = any>(): Promise<T[]> {
    return [];
  }

  public async getItemById<T = any>(): Promise<T | undefined> {
    return undefined;
  }

  public async addItem<T = any>(
    _listTitle: string,
    _itemData: Record<string, any>
  ): Promise<T> {
    return {} as T;
  }

  public async updateItem<T = any>(
    _listTitle: string,
    _itemId: number,
    _itemData: Record<string, any>
  ): Promise<T> {
    return {} as T;
  }

  public async deleteItem(): Promise<void> {}

  public buildListItemsEndpoint(
    listTitle: string,
    params?: Record<string, string>,
  ): string {
    const query = params
      ? `?${Object.keys(params)
        .map((key) =>
          `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
        .join("&")}`
      : "";
    return `https://mock.sharepoint.com/_api/web/lists/getByTitle('${listTitle}')/items${query}`;
  }

  public buildListItemEndpoint(listTitle: string, itemId: number): string {
    return `${this.buildListItemsEndpoint(listTitle)}(${itemId})`;
  }

  public async ensureListItemEntityType(
    _listTitle: string,
  ): Promise<string> {
    return "SP.Data.TSS_x005f_ReportSummaryListItem";
  }

  protected mapUser(user: any): any {
    if (!user) return undefined;
    const id = user.Id ?? user.ID ?? 0;
    const title = user.Title ?? user.Name ?? "";
    return {
      id,
      title,
      displayName: user.DisplayName ?? title,
      email: user.EMail ?? user.Email ?? undefined,
    };
  }

  protected extractTitle(obj: any): string {
    if (!obj) return "";
    if (typeof obj === "string") return obj;
    if (typeof obj === "object") {
      return obj.Title ?? obj.Name ?? obj.title ?? obj.name ?? "";
    }
    return String(obj);
  }

  protected normalizeBoolean(value: any): boolean {
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return value === 1;
    if (typeof value === "string") {
      return value === "1" || value.toLowerCase() === "true";
    }
    return false;
  }

  protected toNumber(value: unknown): number | undefined {
    if (typeof value === "number" && !Number.isNaN(value)) return value;
    if (typeof value === "string" && value.trim().length > 0) {
      const parsed = Number(value);
      return Number.isNaN(parsed) ? undefined : parsed;
    }
    return undefined;
  }
}
