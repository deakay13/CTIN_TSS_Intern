import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";

import { TicketCommunicationError } from "../contracts/TicketCommunicationContracts";

export abstract class SharePointCommunicationRepositoryBase extends ListRepository {
  protected constructor(context: WebPartContext, targetSiteUrl?: string) {
    super(context, targetSiteUrl);
  }

  protected async addWithoutRetry(listTitle: string, payload: Record<string, unknown>): Promise<number | undefined> {
    const entityType = await this.ensureListItemEntityType(listTitle);
    const response = await fetchWithRetryAndTimeout(this.context.spHttpClient, this.buildListItemsEndpoint(listTitle), "POST", {
      headers: {
        Accept: "application/json;odata=verbose",
        "Content-Type": "application/json;odata=verbose",
        "OData-Version": "3.0",
      },
      body: JSON.stringify({ __metadata: { type: entityType }, ...payload }),
    }, { maxRetries: 0 });
    const body = await response.text();
    if (!response.ok) throw new Error(`Communication SharePoint create failed (${response.status}).`);
    if (!body.trim()) return undefined;
    const parsed = JSON.parse(body);
    const id = Number(parsed?.d?.Id ?? parsed?.Id);
    return Number.isInteger(id) && id > 0 ? id : undefined;
  }

  protected async mergeWithEtag(listTitle: string, id: number, payload: Record<string, unknown>, expectedVersion: string): Promise<void> {
    if (!expectedVersion.trim()) throw this.concurrency();
    const entityType = await this.ensureListItemEntityType(listTitle);
    const response = await fetchWithRetryAndTimeout(this.context.spHttpClient, this.buildListItemEndpoint(listTitle, id), "POST", {
      headers: {
        Accept: "application/json;odata=verbose",
        "Content-Type": "application/json;odata=verbose",
        "OData-Version": "3.0",
        "IF-MATCH": expectedVersion,
        "X-HTTP-Method": "MERGE",
      },
      body: JSON.stringify({ __metadata: { type: entityType }, ...payload }),
    }, { maxRetries: 0 });
    if (response.status === 412) throw this.concurrency();
    if (!response.ok) throw new Error(`Communication SharePoint update failed (${response.status}).`);
  }

  protected escape(value: string): string {
    return value.replace(/'/g, "''");
  }

  private concurrency(): TicketCommunicationError {
    return new TicketCommunicationError("TKT_COMM_CONCURRENCY_CONFLICT", "Dữ liệu trao đổi đã được người khác cập nhật.");
  }
}
