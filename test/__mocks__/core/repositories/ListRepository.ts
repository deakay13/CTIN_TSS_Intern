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

  public async getItems<T = any>(
    _listTitle?: string,
    _options?: any,
    _signal?: AbortSignal,
  ): Promise<{ items: T[]; nextLink?: string }> {
    return { items: [] };
  }

  public async getItemsByUrl<T = any>(
    _nextLink?: string,
    _signal?: AbortSignal,
  ): Promise<{ items: T[]; nextLink?: string }> {
    return { items: [] };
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
