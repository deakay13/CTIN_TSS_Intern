import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { SPHttpClient } from "@microsoft/sp-http";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import SharePointRepository from "../../../repositories/SharePointRepository";
import { fetchWithRetryAndTimeout } from "../../../helper/httpHelper";
import { IAuditVersion } from "../../models/IAuditVersion";
import { IAuditRepository } from "../IAuditRepository";

export class SharePointAuditRepository
  extends SharePointRepository
  implements IAuditRepository
{
  private customSpHttpClient?: SPHttpClient;

  public constructor(
    contextOrHttpClient: WebPartContext | SPHttpClient,
    targetSiteUrl: string = ENV_TSS_TARGET_SITE_URL
  ) {
    const resolvedSiteUrl = targetSiteUrl || ENV_TSS_TARGET_SITE_URL;
    if (
      contextOrHttpClient &&
      typeof (contextOrHttpClient as WebPartContext).spHttpClient === "object"
    ) {
      super(contextOrHttpClient as WebPartContext, resolvedSiteUrl);
    } else {
      super(
        {
          pageContext: {
            web: {
              absoluteUrl: resolvedSiteUrl,
            },
          },
        } as WebPartContext,
        resolvedSiteUrl
      );
      this.customSpHttpClient = contextOrHttpClient as SPHttpClient;
    }
  }

  private get httpClient(): SPHttpClient {
    return this.customSpHttpClient ?? this.context.spHttpClient;
  }

  public async getVersions(
    listName: string,
    itemId: number
  ): Promise<IAuditVersion[]> {
    if (!listName || itemId <= 0) {
      console.warn(
        "[TSS_AUDIT_INVALID_ARGS]",
        JSON.stringify({ listName, itemId }, null, 2)
      );
      return [];
    }

    const sanitizedTitle = this.sanitizeListTitle(listName);
    const endpoint = `${this.webAbsoluteUrl}/_api/web/lists/getByTitle('${sanitizedTitle}')/items(${itemId})/versions?$select=VersionLabel,Created,Editor/Title,Editor/EMail,FieldValuesAsText&$expand=Editor&$orderby=VersionLabel desc`;

    console.log(
      "[TSS_AUDIT_FETCH_START]",
      JSON.stringify(
        {
          action: "FETCH_VERSIONS_START",
          timestamp: new Date().toISOString(),
          listName,
          sanitizedTitle,
          itemId,
          webAbsoluteUrl: this.webAbsoluteUrl,
          endpoint,
        },
        null,
        2
      )
    );

    let response;
    try {
      response = await fetchWithRetryAndTimeout(
        this.httpClient,
        endpoint,
        "GET"
      );
    } catch (err: any) {
      console.error(
        "[TSS_AUDIT_FETCH_ERROR]",
        JSON.stringify(
          {
            action: "FETCH_VERSIONS_FAILED",
            timestamp: new Date().toISOString(),
            listName,
            itemId,
            error: err?.message || String(err),
          },
          null,
          2
        )
      );
      throw new Error(
        `Lỗi kết nối khi tải lịch sử phiên bản cho mục ${itemId} trong danh sách "${listName}": ${err?.message || err}`
      );
    }

    if (response.status === 404) {
      console.warn(
        "[TSS_AUDIT_FETCH_404]",
        JSON.stringify(
          {
            action: "FETCH_VERSIONS_404",
            timestamp: new Date().toISOString(),
            listName,
            itemId,
            endpoint,
          },
          null,
          2
        )
      );
      return [];
    }

    if (response.status === 403) {
      throw new Error(
        `Không có quyền truy cập lịch sử phiên bản của mục ${itemId} trong danh sách "${listName}".`
      );
    }

    if (!response.ok) {
      const errorText = await response.text();
      console.error(
        "[TSS_AUDIT_HTTP_ERROR]",
        JSON.stringify(
          {
            action: "FETCH_VERSIONS_HTTP_ERROR",
            timestamp: new Date().toISOString(),
            status: response.status,
            errorText,
          },
          null,
          2
        )
      );
      throw new Error(
        `Không thể tải lịch sử phiên bản cho mục ${itemId} trong danh sách "${listName}". Mã lỗi: ${response.status}. ${errorText}`
      );
    }

    const json = await response.json();
    console.log(
      "[TSS_AUDIT_RESPONSE_JSON]",
      JSON.stringify(
        {
          action: "FETCH_VERSIONS_SUCCESS",
          timestamp: new Date().toISOString(),
          listName,
          itemId,
          status: response.status,
          rawJson: json,
        },
        null,
        2
      )
    );

    const rawItems: any[] = this.extractCollection<any>(json);
    const mapped = rawItems.map((item: any) => this.mapVersion(item));

    console.log(
      "[TSS_AUDIT_MAPPED_RESULT]",
      JSON.stringify(
        {
          action: "MAP_VERSIONS_SUCCESS",
          timestamp: new Date().toISOString(),
          totalMapped: mapped.length,
          mappedVersions: mapped,
        },
        null,
        2
      )
    );

    return mapped;
  }

  private mapVersion(item: any): IAuditVersion {
    const versionLabel: string = item.VersionLabel ?? String(item.ID ?? "");
    const created: Date = item.Created ? new Date(item.Created) : new Date();
    const createdByName: string =
      item.Editor?.LookupValue ??
      item.Editor?.Title ??
      item.Editor?.title ??
      item.Editor?.Name ??
      "";
    const createdByEmail: string =
      item.Editor?.EMail ?? item.Editor?.Email ?? item.Editor?.eMail ?? "";

    const rawFields = item.FieldValuesAsText ?? {};
    const fields: Record<string, string | null> = {};

    if (typeof rawFields === "object" && rawFields !== null) {
      for (const key of Object.keys(rawFields)) {
        if (!key.startsWith("__") && !key.startsWith("odata.")) {
          const val = rawFields[key];
          fields[key] = val !== undefined && val !== null ? String(val) : null;
        }
      }
    }

    return {
      versionLabel,
      created,
      createdByName,
      createdByEmail,
      fields,
    };
  }
}
