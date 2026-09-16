import { SPHttpClient } from "@microsoft/sp-http";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import SharePointRepository from "./SharePointRepository";
import { MAX_SHAREPOINT_PAGE_SIZE } from "../config/AppConfig";
import { fetchWithRetryAndTimeout } from "../helper/httpHelper";
import type {
  IListGetItemOptions,
  IListOrderBy,
  IListQueryOptions,
  IListQueryResult,
  ISharePointAttachment,
  IUserInfo,
} from "../models";

export default class ListRepository extends SharePointRepository {
  protected cache: Map<string, any> = new Map();
  private listEntityTypeCache: Map<string, string> | undefined = new Map();

  public constructor(context: WebPartContext, targetSiteUrl?: string) {
    super(context, targetSiteUrl);
  }

  // ========= PUBLIC API =========

  public clearCache(): void {
    this.cache.clear();
  }

  // ---- Query items ----

  public async getItems<T = any>(
    listTitle: string,
    options: IListQueryOptions = {},
    signal?: AbortSignal,
  ): Promise<IListQueryResult<T>> {
    const params = this.buildQueryParams(options);
    const endpoint = this.buildListItemsEndpoint(listTitle, params);
    return this.fetchCollection<T>(endpoint, signal);
  }

  public async getAllItems<T = any>(
    listTitle: string,
    options: IListQueryOptions = {},
    signal?: AbortSignal,
  ): Promise<T[]> {
    let result = await this.getItems<T>(listTitle, options, signal);
    const allItems: T[] = [...result.items];

    while (result.nextLink) {
      result = await this.getItemsByUrl<T>(result.nextLink, signal);
      allItems.push(...result.items);
    }

    return allItems;
  }

  public async getItemsByUrl<T = any>(
    nextLink: string,
    signal?: AbortSignal,
  ): Promise<IListQueryResult<T>> {
    const endpoint = this.ensureAbsoluteUrl(nextLink);
    return this.fetchCollection<T>(endpoint, signal);
  }

  public async getItemById<T = any>(
    listTitle: string,
    itemId: number,
    options: IListGetItemOptions = {},
    signal?: AbortSignal,
  ): Promise<T | undefined> {
    const params = this.buildGetItemParams(options);
    const query = Object.keys(params).length
      ? `?${this.serializeQuery(params)}`
      : "";
    const endpoint = `${this.buildListItemEndpoint(listTitle, itemId)}${query}`;
    const errorMsg = `Không thể tải mục ${itemId} trong danh sách ${listTitle}`;

    const payload = await this.fetchData(endpoint, errorMsg, signal);
    return this.extractItem<T>(payload);
  }

  // ---- CRUD items ----

  public async addItem<T = any>(
    listTitle: string,
    itemData: Record<string, unknown>,
  ): Promise<T> {
    const entityTypeName = await this.ensureListItemEntityType(listTitle);
    const body = this.buildRequestBody(entityTypeName, itemData);
    const endpoint = this.buildListItemsEndpoint(listTitle);
    const errorMsg = `Không thể tạo mục mới trong danh sách ${listTitle}`;

    return this.postData<T>(endpoint, body, errorMsg);
  }

  public async updateItem<T = any>(
    listTitle: string,
    itemId: number,
    itemData: Record<string, unknown>,
  ): Promise<T> {
    const entityTypeName = await this.ensureListItemEntityType(listTitle);
    const body = this.buildRequestBody(entityTypeName, itemData);
    const endpoint = this.buildListItemEndpoint(listTitle, itemId);
    const errorMsg = `Không thể cập nhật mục ${itemId} trong danh sách ${listTitle}`;

    return this.postData<T>(
      endpoint,
      body,
      errorMsg,
      {
        "IF-MATCH": "*",
        "X-HTTP-Method": "MERGE",
      },
      itemId,
    );
  }

  public async deleteItem(listTitle: string, itemId: number): Promise<void> {
    const endpoint = this.buildListItemEndpoint(listTitle, itemId);
    const errorMsg = `Không thể xóa mục ${itemId} trong danh sách ${listTitle}`;

    await this.postData(endpoint, undefined, errorMsg, {
      "IF-MATCH": "*",
      "X-HTTP-Method": "DELETE",
    });
  }

  // ---- Attachments ----

  public async getAttachments(
    listTitle: string,
    itemId: number,
  ): Promise<ISharePointAttachment[]> {
    const endpoint = this.buildAttachmentListEndpoint(listTitle, itemId);
    const errorMsg = `Không thể tải tập tin đính kèm cho mục ${itemId} trong danh sách ${listTitle}`;

    const payload = await this.fetchData(endpoint, errorMsg);
    const files = this.extractCollection<any>(payload);

    return files
      .map((file) => this.mapAttachment(file))
      .filter(
        (attachment): attachment is ISharePointAttachment => !!attachment,
      );
  }

  public async uploadAttachment(
    listTitle: string,
    itemId: number,
    fileName: string,
    fileContent: Blob | ArrayBuffer,
  ): Promise<ISharePointAttachment> {
    const endpoint = this.buildAttachmentUploadEndpoint(
      listTitle,
      itemId,
      fileName,
    );
    const errorMsg = `Không thể upload tập tin đính kèm '${fileName}' cho mục ${itemId} trong danh sách ${listTitle}`;

    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      endpoint,
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/octet-stream",
          "OData-Version": "3.0",
        },
        body: fileContent as any,
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`${errorMsg}. Mã lỗi ${response.status}. ${errorText}`);
    }

    const payload = await response.json();
    const file = this.extractItem<any>(payload);
    const attachment = this.mapAttachment(file);

    if (!attachment) {
      throw new Error(
        `Upload thành công nhưng không lấy được thông tin tập tin đính kèm '${fileName}'.`,
      );
    }

    return attachment;
  }

  public async deleteAttachment(
    listTitle: string,
    itemId: number,
    fileName: string,
  ): Promise<void> {
    const endpoint = this.buildAttachmentItemEndpoint(
      listTitle,
      itemId,
      fileName,
    );
    const errorMsg = `Không thể xóa tập tin đính kèm '${fileName}' cho mục ${itemId} trong danh sách ${listTitle}`;

    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      endpoint,
      "POST",
      {
        headers: {
          "IF-MATCH": "*",
          "X-HTTP-Method": "DELETE",
        },
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`${errorMsg}. Mã lỗi ${response.status}. ${errorText}`);
    }
  }

  public async getFieldChoices(
    listTitle: string,
    fieldName: string,
  ): Promise<string[]> {
    const cacheKey = `choices::${listTitle}::${fieldName}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    const sanitizedTitle = this.sanitizeListTitle(listTitle);
    const sanitizedField = fieldName.replace(/'/g, "''");
    const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedTitle}')/fields?$filter=InternalName eq '${sanitizedField}'&$select=Choices,TypeAsString`;
    const errorMsg = `Không thể tải danh sách lựa chọn cho cột ${fieldName} trong danh sách ${listTitle}`;

    const payload = await this.fetchData(endpoint, errorMsg);
    const fields = this.extractCollection<any>(payload);

    const choices: string[] =
      fields[0]?.Choices?.results ?? fields[0]?.Choices ?? [];

    if (choices.length > 0) {
      this.cache.set(cacheKey, choices);
      return choices;
    }

    // Fallback: field is not Choice type — scan existing items for unique values
    const items = await this.getAllItems<any>(listTitle, {
      select: [fieldName],
      filter: "IsDeleted ne 1",
    });

    const uniqueValues = Array.from(
      new Set(
        items
          .map((item: any) => item[fieldName])
          .filter((v: any): v is string => typeof v === "string" && v.length > 0),
      ),
    ).sort();

    this.cache.set(cacheKey, uniqueValues);
    return uniqueValues;
  }

  /**
   * Resolve a user login (email) to the correct userId on the TARGET site.
   * Required for Person/Group fields when writing cross-site.
   */
  public async ensureUser(loginName: string): Promise<number> {
    const endpoint = `${this.webAbsoluteUrl}/_api/web/ensureuser`;
    
    // Thử với tên đăng nhập nguyên bản trước
    let response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      endpoint,
      "POST",
      {
        headers: {
          Accept: "application/json;odata=verbose",
          "Content-Type": "application/json;odata=verbose",
          "OData-Version": "3.0",
        },
        body: JSON.stringify({ logonName: loginName }),
      },
    );

    // Nếu thất bại và là định dạng email bình thường, thử format mặc định của SPO
    if (!response.ok && !loginName.includes('|') && loginName.includes('@')) {
      const claimsLoginName = `i:0#.f|membership|${loginName}`;
      response = await fetchWithRetryAndTimeout(
        this.context.spHttpClient,
        endpoint,
        "POST",
        {
          headers: {
            Accept: "application/json;odata=verbose",
            "Content-Type": "application/json;odata=verbose",
            "OData-Version": "3.0",
          },
          body: JSON.stringify({ logonName: claimsLoginName }),
        },
      );
    }

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Không thể xác thực người dùng ("${loginName}"). Mọi chức năng gán Thành viên/Người phụ trách đều thất bại nếu hệ thống không tìm thấy User ID. Chi tiết lỗi hệ thống SP: Status ${response.status}. ${errorText}`,
      );
    }

    const json = await response.json();
    const userId = json?.d?.Id ?? json?.Id;
    if (!userId) {
      throw new Error(
        `Xác thực thành công nhưng không trả về User ID cho ("${loginName}"). Phản hồi: ${JSON.stringify(json)}`,
      );
    }
    return userId;
  }

  // ========= PROTECTED HELPERS =========

  protected mapUser(user: any): IUserInfo | undefined {
    if (!user) {
      return undefined;
    }
    const id = this.toNumber(user.Id ?? user.ID);
    const title = this.extractTitle(user);
    return {
      id: id ?? user.Id,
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

  protected normalizeBooleanToString(value: any): string {
    return this.normalizeBoolean(value) ? "True" : "False";
  }

  protected createFirstPageCacheKey(
    listTitle: string,
    options: Record<string, any>,
  ): string {
    const keys = [listTitle];

    const sortedKeys = Object.keys(options).sort();

    for (const key of sortedKeys) {
      const value = options[key];
      keys.push(value ?? "");
    }

    return keys.join("::");
  }

  // ========= PRIVATE HELPERS =========

  public async ensureListItemEntityType(listTitle: string): Promise<string> {
    if (this.listEntityTypeCache && this.listEntityTypeCache.has(listTitle)) {
      return this.listEntityTypeCache.get(listTitle) as string;
    }

    const sanitizedTitle = this.sanitizeListTitle(listTitle);
    const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedTitle}')?$select=ListItemEntityTypeFullName`;
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      endpoint,
      "GET"
    );
    if (!response.ok) {
      // Check if this is a 404 - list doesn't exist
      if (response.status === 404) {
        throw new Error(
          `Danh sách "${listTitle}" không tồn tại trên SharePoint. Vui lòng kiểm tra lại hoặc liên hệ quản trị viên để tạo danh sách.`,
        );
      }
      throw new Error(
        `Không thể lấy thông tin ListItemEntityTypeFullName cho danh sách ${listTitle}. Mã lỗi: ${response.status}.`,
      );
    }

    const json = await response.json();

    // Handle both OData v3 (json.d.ListItemEntityTypeFullName) and v4 (json.ListItemEntityTypeFullName) formats
    const entityTypeName =
      json?.d?.ListItemEntityTypeFullName || json?.ListItemEntityTypeFullName;
    if (!entityTypeName) {
      throw new Error(
        `Danh sách "${listTitle}" không trả về ListItemEntityTypeFullName. Danh sách này có thể chưa tồn tại hoặc chưa được cấu hình đúng.`,
      );
    }

    if (this.listEntityTypeCache) {
      this.listEntityTypeCache.set(listTitle, entityTypeName);
    }
    return entityTypeName;
  }

  private async fetchCollection<T>(
    endpoint: string,
    signal?: AbortSignal,
  ): Promise<IListQueryResult<T>> {
    const errorMsg = "Không thể tải dữ liệu danh sách";
    const payload = await this.fetchData(endpoint, errorMsg, signal);
    const items = this.extractCollection<T>(payload);
    const nextLink = this.resolveNextLink(payload);

    return { items, nextLink };
  }

  private async fetchData(endpoint: string, errorMsg: string, signal?: AbortSignal): Promise<any> {
    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      endpoint,
      "GET",
      undefined,
      undefined,
      signal,
    );
    if (!response.ok) {
      const errorText = await response.text();
      const queryString = endpoint.split("?")[1] ?? "";
      // eslint-disable-next-line no-console
      console.error("[SP_LIST_QUERY_FAILED]", JSON.stringify({
        status: response.status,
        statusText: response.statusText,
        errorText,
        endpointLength: endpoint.length,
        queryStringLength: queryString.length,
        filterLength: (new URLSearchParams(queryString).get("$filter") || "").length,
        endpoint: endpoint.length > 2000 ? `${endpoint.slice(0, 2000)}…(truncated, total ${endpoint.length} chars)` : endpoint,
      }, null, 2));
      throw new Error(`${errorMsg}. Mã lỗi ${response.status}. ${errorText}`);
    }
    return response.json();
  }

  private async postData<T = any>(
    endpoint: string,
    body: any,
    errorMsg: string,
    additionalHeaders?: Record<string, string>,
    itemId?: number,
  ): Promise<T> {
    const headers: Record<string, string> = {
      Accept: "application/json;odata=verbose",
      "Content-Type": "application/json;odata=verbose",
      "OData-Version": "3.0",
      ...additionalHeaders,
    };

    const response = await fetchWithRetryAndTimeout(
      this.context.spHttpClient,
      endpoint,
      "POST",
      {
        headers,
        body: body ? JSON.stringify(body) : undefined,
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`${errorMsg}. Mã lỗi ${response.status}. ${errorText}`);
    }

    const responseText = await response.text();
    if (!responseText || responseText.trim() === "") {
      if (itemId !== undefined) {
        return { Id: itemId } as unknown as T;
      }
      return {} as T;
    }

    try {
      const result = JSON.parse(responseText);
      return result?.d ?? result;
    } catch (error) {
      if (itemId !== undefined) {
        console.error(
          `Failed to parse response as JSON for item ${itemId}:`,
          error,
        );
        return { Id: itemId } as unknown as T;
      }
      throw error;
    }
  }

  private buildRequestBody(
    entityTypeName: string,
    itemData: Record<string, unknown>,
  ): any {
    return {
      __metadata: { type: entityTypeName },
      ...itemData,
    };
  }

  private buildQueryParams(options: IListQueryOptions): Record<string, string> {
    const params = this.buildSelectExpandParams(options);

    const keywordFilter = this.buildKeywordFilter(
      options.keyword,
      options.keywordFields,
    );
    const mergedFilter = this.mergeFilters(options.filter, keywordFilter);
    if (mergedFilter) {
      params["$filter"] = mergedFilter;
    }

    const orderBy = this.buildOrderBy(options.orderBy);
    if (orderBy) {
      params["$orderby"] = orderBy;
    }

    if (options.top && options.top > 0) {
      params["$top"] = String(options.top);
    } else {
      // Default: request max items per page to minimize pagination round-trips
      params["$top"] = String(MAX_SHAREPOINT_PAGE_SIZE);
    }

    if (options.params) {
      for (const key of Object.keys(options.params)) {
        const value = options.params[key];
        if (value !== undefined && value !== null) {
          params[key] = value;
        }
      }
    }

    return params;
  }

  private buildGetItemParams(
    options: IListGetItemOptions,
  ): Record<string, string> {
    return this.buildSelectExpandParams(options);
  }

  private buildSelectExpandParams(options: {
    select?: string[];
    expand?: string[];
  }): Record<string, string> {
    const params: Record<string, string> = {};
    if (options.select?.length) {
      params["$select"] = options.select.join(",");
    }
    if (options.expand?.length) {
      params["$expand"] = options.expand.join(",");
    }
    return params;
  }

  private buildOrderBy(orderBy?: IListOrderBy[]): string | undefined {
    if (!orderBy || orderBy.length === 0) {
      return undefined;
    }
    return orderBy
      .filter((item) => !!item?.field)
      .map(
        (item) => `${item.field} ${item.ascending === false ? "desc" : "asc"}`,
      )
      .join(",");
  }

  private buildKeywordFilter(
    keyword?: string,
    fields: string[] = ["Title"],
  ): string | undefined {
    // Don't lowercase - preserves Vietnamese diacritics and SharePoint handles case-insensitively
    const normalized = keyword?.trim();
    if (!normalized) {
      return undefined;
    }

    const sanitized = normalized.replace(/'/g, "''");
    const clauses = fields
      .filter((field) => !!field)
      .map((field) => `substringof('${sanitized}', ${field})`);

    return clauses.length ? `(${clauses.join(" or ")})` : undefined;
  }

  private mergeFilters(filterA?: string, filterB?: string): string | undefined {
    if (filterA && filterB) {
      return `(${filterA}) and (${filterB})`;
    }
    return filterA ?? filterB;
  }

  private extractItem<T>(payload: any): T | undefined {
    if (!payload) return undefined;

    if (payload.value) {
      return Array.isArray(payload.value) && payload.value.length > 0
        ? (payload.value[0] as T)
        : (payload.value as T);
    }

    if (payload.d) {
      return Array.isArray(payload.d.results) && payload.d.results.length > 0
        ? (payload.d.results[0] as T)
        : (payload.d as T);
    }

    return payload as T;
  }

  private mapAttachment(file: any): ISharePointAttachment | undefined {
    const fileName: string | undefined =
      file?.FileNameAsPath?.DecodedUrl ?? file?.FileName ?? file?.Name;
    const serverRelative: string | undefined =
      file?.ServerRelativeUrl ??
      file?.ServerRelativePath?.DecodedUrl ??
      file?.FileRef;

    if (!fileName || !serverRelative) {
      console.warn("Missing required attachment fields:", {
        fileName,
        serverRelative,
      });
      return undefined;
    }

    const absoluteUrl = this.ensureAbsoluteUrl(serverRelative);
    const lengthNumeric = this.toNumber(file?.Length);
    const uniqueId = file?.UniqueId ?? file?.FileUniqueId ?? file?.Id;

    return {
      fileName,
      serverRelativeUrl: serverRelative,
      absoluteUrl,
      length: lengthNumeric,
      uniqueId,
    };
  }
}
