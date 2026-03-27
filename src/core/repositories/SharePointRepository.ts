import type { WebPartContext } from "@microsoft/sp-webpart-base";

export default abstract class SharePointRepository {
  protected readonly context: WebPartContext;
  protected readonly targetSiteUrl?: string;

  protected constructor(context: WebPartContext, targetSiteUrl?: string) {
    this.context = context;
    this.targetSiteUrl = targetSiteUrl;
  }

  protected get webAbsoluteUrl(): string {
    const base =
      this.targetSiteUrl && this.targetSiteUrl.trim().length > 0
        ? this.targetSiteUrl.trim()
        : this.context.pageContext.web.absoluteUrl;
    return base.replace(/\/$/, "");
  }

  protected buildListItemsEndpoint(
    listTitle: string,
    params?: Record<string, string>,
  ): string {
    const sanitizedTitle = this.sanitizeListTitle(listTitle);
    const query = params ? `?${this.serializeQuery(params)}` : "";
    return `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedTitle}')/items${query}`;
  }

  protected buildListItemEndpoint(listTitle: string, itemId: number): string {
    const sanitizedTitle = this.sanitizeListTitle(listTitle);
    return `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedTitle}')/items(${itemId})`;
  }

  protected sanitizeListTitle(listTitle: string): string {
    return (listTitle ?? "").trim().replace(/'/g, "''");
  }

  protected serializeQuery(params: Record<string, string>): string {
    return Object.keys(params)
      .filter((key) => params[key] !== undefined && params[key] !== null)
      .map(
        (key) =>
          `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`,
      )
      .join("&");
  }

  protected toNumber(value: unknown): number | undefined {
    if (typeof value === "number" && !Number.isNaN(value)) {
      return value;
    }
    if (typeof value === "string" && value.trim().length > 0) {
      const parsed = Number(value);
      return Number.isNaN(parsed) ? undefined : parsed;
    }
    return undefined;
  }

  protected toLocalDate(value: Date): Date {
    const year = value.getFullYear();
    const month = value.getMonth();
    const day = value.getDate();
    return new Date(year, month, day, 0, 0, 0);
  }

  protected extractCollection<T = any>(payload: any): T[] {
    if (!payload) {
      return [];
    }
    if (Array.isArray(payload.value)) {
      return payload.value;
    }
    if (Array.isArray(payload?.d?.results)) {
      return payload.d.results;
    }
    if (Array.isArray(payload?.d)) {
      return payload.d;
    }
    return [];
  }

  protected resolveNextLink(payload: any): string | undefined {
    const rawNext =
      payload?.["@odata.nextLink"] ??
      payload?.["odata.nextLink"] ??
      payload?.d?.__next;
    if (!rawNext) {
      return undefined;
    }
    return this.ensureAbsoluteUrl(rawNext);
  }

  protected ensureAbsoluteUrl(url: string): string {
    if (!url) {
      return url;
    }
    const trimmed = url.trim();
    if (/^https?:\/\//i.test(trimmed)) {
      return trimmed;
    }
    if (trimmed.startsWith("/")) {
      try {
        const webUrl = this.webAbsoluteUrl;
        const urlObj = new URL(webUrl);
        const origin = urlObj.origin;
        const sitePath = urlObj.pathname.replace(/\/$/, "");
        if (
          sitePath &&
          (trimmed.startsWith(sitePath + "/") || trimmed === sitePath)
        ) {
          return `${origin}${trimmed}`;
        }
        return `${webUrl}${trimmed}`;
      } catch (e) {
        return `${this.webAbsoluteUrl}${trimmed}`;
      }
    }
    return `${this.webAbsoluteUrl}/${trimmed}`;
  }

  protected buildAttachmentListEndpoint(
    listTitle: string,
    itemId: number,
  ): string {
    const sanitizedTitle = this.sanitizeListTitle(listTitle);
    return `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedTitle}')/items(${itemId})/AttachmentFiles`;
  }

  protected sanitizeFileName(fileName: string): string {
    return (fileName ?? "").trim().replace(/'/g, "''");
  }

  protected buildAttachmentUploadEndpoint(
    listTitle: string,
    itemId: number,
    fileName: string,
  ): string {
    const sanitizedTitle = this.sanitizeListTitle(listTitle);
    const sanitizedFileName = this.sanitizeFileName(fileName);
    return `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedTitle}')/items(${itemId})/AttachmentFiles/add(FileName='${sanitizedFileName}')`;
  }

  protected buildAttachmentItemEndpoint(
    listTitle: string,
    itemId: number,
    fileName: string,
  ): string {
    const sanitizedTitle = this.sanitizeListTitle(listTitle);
    const sanitizedFileName = this.sanitizeFileName(fileName);
    return `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedTitle}')/items(${itemId})/AttachmentFiles('${sanitizedFileName}')`;
  }
}
