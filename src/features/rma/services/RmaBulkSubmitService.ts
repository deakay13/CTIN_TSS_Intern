import type { IRmaActor } from "../domain/RmaCommands";
import { RmaDomainError, type RmaErrorCode } from "../domain/RmaErrors";
import type { IRmaCase } from "../domain/RmaTypes";
import type { RmaWorkflowService } from "./RmaWorkflowService";

export type RmaBulkSubmitItemResult =
  | { readonly rmaCaseId: number; readonly code: string; readonly kind: "submitted" }
  | { readonly rmaCaseId: number; readonly code: string; readonly kind: "failed"; readonly errorCode: RmaErrorCode; readonly message: string };

export interface IRmaBulkSubmitProgress {
  readonly completed: number;
  readonly total: number;
}

type SubmitWorkflow = Pick<RmaWorkflowService, "submitToVendor">;

export class RmaBulkSubmitService {
  public constructor(private readonly workflow: SubmitWorkflow) {}

  public async submitMany(
    actor: IRmaActor,
    items: readonly IRmaCase[],
    operationKeys: Readonly<Record<number, string>>,
    occurredAt: string,
    onProgress?: (progress: IRmaBulkSubmitProgress) => void,
  ): Promise<readonly RmaBulkSubmitItemResult[]> {
    const results: RmaBulkSubmitItemResult[] = [];
    for (const item of items) {
      try {
        await this.workflow.submitToVendor({
          actor,
          rmaCaseId: item.id,
          expectedVersion: item.version,
          operationKey: operationKeys[item.id],
          occurredAt,
        });
        results.push({ rmaCaseId: item.id, code: item.code, kind: "submitted" });
      } catch (error) {
        const safe = error instanceof RmaDomainError
          ? error
          : new RmaDomainError("RMA_OPERATION_FAILED", "Không thể gửi hồ sơ RMA này sang hãng.");
        results.push({ rmaCaseId: item.id, code: item.code, kind: "failed", errorCode: safe.code, message: safe.message });
      }
      onProgress?.({ completed: results.length, total: items.length });
    }
    return results;
  }
}
