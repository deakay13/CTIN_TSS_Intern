import type {
  IRmaBulkCreateCommand,
  IRmaBulkCreateResult,
  RmaBulkCreateItemResult,
} from "../domain/RmaCommands";
import { RMA_BULK_CREATE_LIMIT } from "../domain/RmaCommands";
import { RmaDomainError } from "../domain/RmaErrors";
import type { RmaCaseService } from "./RmaCaseService";

export interface IRmaBulkCreateProgress {
  readonly completed: number;
  readonly total: number;
  readonly deviceId: number;
}

type BulkCaseService = Pick<RmaCaseService, "prepareCreate" | "createWithResult">;

// ponytail: fixed worker count, not adaptive to SharePoint throttling responses; revisit if 429s show up in rmaDiagnostics
const BULK_CREATE_CONCURRENCY = 4;

export class RmaBulkCreateService {
  public constructor(private readonly caseService: BulkCaseService) {}

  public async createMany(
    command: IRmaBulkCreateCommand,
    onProgress?: (progress: IRmaBulkCreateProgress) => void,
  ): Promise<IRmaBulkCreateResult> {
    this.validate(command);
    const prepared = await this.caseService.prepareCreate(command.ticketId, command.actor);
    if (!prepared.eligible) {
      throw new RmaDomainError(
        prepared.disabledReason || "RMA_OPERATION_FAILED",
        "Ticket không còn đủ điều kiện tạo RMA.",
      );
    }

    const results: RmaBulkCreateItemResult[] = new Array(command.items.length);
    let completed = 0;
    let nextIndex = 0;
    const runNext = async (): Promise<void> => {
      const index = nextIndex++;
      if (index >= command.items.length) return;
      const item = command.items[index];
      try {
        const created = await this.caseService.createWithResult({
          actor: command.actor,
          ticketId: command.ticketId,
          oldDeviceId: item.oldDeviceId,
          ownerId: command.ownerId,
          vendorId: item.vendorId,
          rmaCreatedAt: command.rmaCreatedAt,
          outcomeType: command.outcomeType,
          openOperationKey: item.openOperationKey,
          vendorSrNumber: item.vendorSrNumber,
          vendorRmaNumber: item.vendorRmaNumber,
          notes: command.notes,
        });
        results[index] = {
          deviceId: item.oldDeviceId,
          kind: created.alreadyCreated ? "already-created" : "created",
          rmaCase: created.rmaCase,
        };
      } catch (error) {
        const domainError = error instanceof RmaDomainError
          ? error
          : new RmaDomainError("RMA_OPERATION_FAILED", "Không thể tạo hồ sơ RMA cho thiết bị này.");
        results[index] = {
          deviceId: item.oldDeviceId,
          kind: "failed",
          errorCode: domainError.code,
          message: domainError.message,
        };
      }
      completed += 1;
      onProgress?.({ completed, total: command.items.length, deviceId: item.oldDeviceId });
      await runNext();
    };

    const workerCount = Math.min(BULK_CREATE_CONCURRENCY, command.items.length);
    await Promise.all(Array.from({ length: workerCount }, () => runNext()));

    const failedCount = results.filter((item) => item.kind === "failed").length;
    return { items: results, createdCount: results.length - failedCount, failedCount };
  }

  private validate(command: IRmaBulkCreateCommand): void {
    if (!command.ticketId || !command.ownerId || !command.rmaCreatedAt || command.items.length === 0) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Thiếu thông tin bắt buộc để tạo nhiều RMA.");
    }
    if (command.items.length > RMA_BULK_CREATE_LIMIT) {
      throw new RmaDomainError("RMA_BULK_LIMIT_EXCEEDED", `Chỉ được tạo tối đa ${RMA_BULK_CREATE_LIMIT} RMA mỗi lần.`);
    }
    const deviceIds = new Set<number>();
    const operationKeys = new Set<string>();
    command.items.forEach((item) => {
      if (deviceIds.has(item.oldDeviceId)) {
        throw new RmaDomainError("RMA_DUPLICATE_DEVICE_SELECTION", "Danh sách có thiết bị bị chọn trùng.");
      }
      if (!item.openOperationKey.trim() || operationKeys.has(item.openOperationKey)) {
        throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Khóa thao tác của mỗi thiết bị phải riêng biệt.");
      }
      deviceIds.add(item.oldDeviceId);
      operationKeys.add(item.openOperationKey);
    });
  }
}
