import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";
import ListRepository from "@core/repositories/ListRepository";
import { RmaDomainError } from "@features/rma/domain/RmaErrors";
import { rmaDiagnosticInfo, rmaDiagnosticWarn } from "@features/rma/services/rmaDiagnostics";

/** Conditional MDM writes. Ambiguous creates are reconciled by the adapter's business key. */
export class RmaMdmWriteRepository extends ListRepository {
  public async addItem<T = unknown>(listTitle: string, payload: Record<string, unknown>): Promise<T> {
    const response = await this.write(listTitle, payload);
    const body = await response.json();
    return (body?.d ?? body) as T;
  }

  protected async mergeWithEtag(
    listTitle: string,
    id: number,
    payload: Record<string, unknown>,
    expectedEtag: string,
  ): Promise<void> {
    if (!expectedEtag || expectedEtag === "*") {
      throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Thiếu ETag MDM để cập nhật an toàn.");
    }
    await this.write(listTitle, payload, id, expectedEtag);
  }

  private async write(
    listTitle: string,
    payload: Record<string, unknown>,
    id?: number,
    expectedEtag?: string,
  ): Promise<Awaited<ReturnType<typeof fetchWithRetryAndTimeout>>> {
    const context = { listTitle, itemId: id, fieldNames: Object.keys(payload), operation: id ? "merge" : "create" };
    let status: number | undefined;
    let requestId: string | undefined;
    try {
      const entityType = await this.ensureListItemEntityType(listTitle);
      const response = await fetchWithRetryAndTimeout(
        this.context.spHttpClient,
        id ? this.buildListItemEndpoint(listTitle, id) : this.buildListItemsEndpoint(listTitle),
        "POST",
        {
          headers: {
            Accept: "application/json;odata=verbose",
            "Content-Type": "application/json;odata=verbose",
            "OData-Version": "3.0",
            ...(expectedEtag ? { "IF-MATCH": expectedEtag, "X-HTTP-Method": "MERGE" } : {}),
          },
          body: JSON.stringify({ __metadata: { type: entityType }, ...payload }),
        },
        { maxRetries: 0 },
      );
      status = response.status;
      requestId = response.headers?.get("SPRequestGuid") || response.headers?.get("request-id") || undefined;
      if (status === 412) throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Dữ liệu MDM đã được cập nhật.");
      if (!response.ok) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không thể lưu dữ liệu MDM.");
      rmaDiagnosticInfo("RMA_SHAREPOINT_WRITE_COMPLETED", { ...context, status, requestId });
      return response;
    } catch (error) {
      rmaDiagnosticWarn("RMA_SHAREPOINT_WRITE_FAILED", { ...context, status, requestId }, error);
      throw error;
    }
  }
}
