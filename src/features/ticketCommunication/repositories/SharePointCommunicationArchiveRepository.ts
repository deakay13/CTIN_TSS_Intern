import type { WebPartContext } from "@microsoft/sp-webpart-base";
import {
  ENV_TSS_TARGET_SITE_URL,
  ENV_TSS_TICKET_COMM_ARCHIVE_LIBRARY_TITLE,
} from "@config/EnvConfig";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";

import type {
  ICommunicationArchiveWriteResult,
  ITicketCommunicationArchivePort,
} from "../contracts/TicketCommunicationPorts";
import type { ICommunicationAttachmentReference, ICommunicationUploadInput } from "../contracts/TicketCommunicationContracts";
import { CommunicationArtifactPolicy } from "../policies/CommunicationArtifactPolicy";

export class SharePointCommunicationArchiveRepository extends ListRepository implements ITicketCommunicationArchivePort {
  private readonly artifactPolicy = new CommunicationArtifactPolicy();

  public constructor(context: WebPartContext, targetSiteUrl: string = ENV_TSS_TARGET_SITE_URL) {
    super(context, targetSiteUrl);
  }

  public async archiveOutbound(input: {
    readonly ticketCode: string;
    readonly threadKey: string;
    readonly messageKey: string;
    readonly bodyHtml: string;
    readonly attachments: readonly ICommunicationUploadInput[];
  }): Promise<ICommunicationArchiveWriteResult> {
    input.attachments.forEach((file) => this.artifactPolicy.assertUpload(file.fileName, file.size));
    const relativeFolder = this.artifactPolicy.buildMessagePath(input.ticketCode, input.threadKey, input.messageKey);
    const folder = `${this.libraryRoot()}/${relativeFolder}`;
    await this.ensureFolderPath(folder);
    const bodyContentUrl = await this.upload(folder, "body.html", new Blob([input.bodyHtml], { type: "text/html;charset=utf-8" }));
    const attachments: ICommunicationAttachmentReference[] = [];
    if (input.attachments.length) await this.ensureFolderPath(`${folder}/attachments`);
    for (const file of input.attachments) {
      const name = `${this.artifactPolicy.sanitizeFileName(file.attachmentKey)}-${this.artifactPolicy.sanitizeFileName(file.fileName)}`;
      try {
        const url = await this.upload(`${folder}/attachments`, name, file.content);
        attachments.push({
          attachmentKey: file.attachmentKey,
          fileName: file.fileName,
          contentType: file.contentType,
          size: file.size,
          url,
          archiveStatus: "Succeeded" as const,
        });
      } catch {
        attachments.push({
          attachmentKey: file.attachmentKey,
          fileName: file.fileName,
          contentType: file.contentType,
          size: file.size,
          archiveStatus: "Failed" as const,
          lastError: "Không thể lưu tệp đính kèm.",
        });
      }
    }
    const failed = attachments.some((item) => item.archiveStatus === "Failed");
    return { bodyContentUrl, attachments, warning: failed ? "Một số tệp đính kèm chưa được lưu trữ." : undefined };
  }

  public async resolveAuthorizedUrl(input: Parameters<ITicketCommunicationArchivePort["resolveAuthorizedUrl"]>[0]): Promise<string | undefined> {
    if (!input.actorEmail.trim() || !Number.isInteger(input.ticketId) || input.ticketId <= 0) return undefined;
    const value = input.url.trim();
    if (!value || value.startsWith("//")) return undefined;
    try {
      const site = new URL(this.webAbsoluteUrl);
      const expectedRoot = `${this.libraryRoot()}/${this.artifactPolicy.buildMessagePath(input.ticketCode, input.threadKey, input.messageKey)}/`;
      if (value.startsWith("/")) return value.startsWith(expectedRoot) && value.indexOf("?") < 0 && value.indexOf("#") < 0 ? value : undefined;
      const candidate = new URL(value);
      if (candidate.protocol !== "https:" || candidate.origin !== site.origin || candidate.search || candidate.hash) return undefined;
      if (!candidate.pathname.startsWith(expectedRoot)) return undefined;
      return candidate.toString();
    } catch {
      return undefined;
    }
  }

  private async ensureFolderPath(serverRelativePath: string): Promise<void> {
    const sitePath = new URL(this.webAbsoluteUrl).pathname.replace(/\/$/, "");
    const pathWithoutSite = serverRelativePath.startsWith(sitePath) ? serverRelativePath.slice(sitePath.length) : serverRelativePath;
    const segments = pathWithoutSite.split("/").filter(Boolean);
    let current = sitePath;
    for (const segment of segments) {
      current += `/${segment}`;
      const escaped = current.replace(/'/g, "''");
      const lookup = await fetchWithRetryAndTimeout(this.context.spHttpClient, `${this.webAbsoluteUrl}/_api/web/GetFolderByServerRelativeUrl('${escaped}')`, "GET", {
        headers: { Accept: "application/json;odata=nometadata" },
      }, { maxRetries: 0 });
      if (lookup.ok) continue;
      if (lookup.status !== 404) throw new Error(`Không thể kiểm tra thư mục archive (${lookup.status}).`);
      const create = await fetchWithRetryAndTimeout(this.context.spHttpClient, `${this.webAbsoluteUrl}/_api/web/folders/add('${escaped}')`, "POST", {
        headers: { Accept: "application/json;odata=nometadata" },
      }, { maxRetries: 0 });
      if (!create.ok && create.status !== 409) throw new Error(`Không thể tạo thư mục archive (${create.status}).`);
    }
  }

  private async upload(folder: string, fileName: string, content: Blob | ArrayBuffer): Promise<string> {
    const safeFolder = folder.replace(/'/g, "''");
    const safeFileName = fileName.replace(/'/g, "''");
    const endpoint = `${this.webAbsoluteUrl}/_api/web/GetFolderByServerRelativeUrl('${safeFolder}')/Files/add(url='${safeFileName}',overwrite=false)`;
    const response = await fetchWithRetryAndTimeout(this.context.spHttpClient, endpoint, "POST", {
      headers: { Accept: "application/json;odata=verbose", "Content-Type": "application/octet-stream" },
      body: content as unknown as string,
    }, { maxRetries: 0 });
    if (response.status === 409) return `${folder}/${fileName}`;
    if (!response.ok) throw new Error(`Không thể lưu artifact Communication (${response.status}).`);
    const body = await response.json();
    return String(body?.d?.ServerRelativeUrl ?? body?.ServerRelativeUrl ?? `${folder}/${fileName}`);
  }

  private libraryRoot(): string {
    const sitePath = new URL(this.webAbsoluteUrl).pathname.replace(/\/$/, "");
    return `${sitePath}/${this.libraryTitle()}`;
  }

  private libraryTitle(): string {
    if (!ENV_TSS_TICKET_COMM_ARCHIVE_LIBRARY_TITLE) throw new Error("Chưa cấu hình thư viện archive Communication.");
    return ENV_TSS_TICKET_COMM_ARCHIVE_LIBRARY_TITLE;
  }
}
