import type {
  IRmaAuthorizationPort,
  IRmaAuthorizationResource,
  IRmaCommunicationEvidenceReference,
  IRmaMdmPort,
  IRmaTicketPort,
  IRmaVendorCommunicationPort,
} from "../contracts/IRmaIntegrationPorts";
import type { IRmaCaseRepository, IRmaEventRepository } from "../contracts/IRmaRepositories";
import { buildActiveDeviceKey, buildEventOperationKey, type IRmaActor } from "../domain/RmaCommands";
import { RmaDomainError } from "../domain/RmaErrors";
import { RMA_PERMISSION_ACTION_CODES, type RmaPermissionActionCode } from "../domain/RmaPermissions";
import type {
  IRmaCase,
  IRmaCasePatch,
  IRmaEvent,
  RmaEventType,
  RmaOutcome,
  RmaStatus,
} from "../domain/RmaTypes";
import { assertRmaBackfill, assertRmaMilestones } from "../policies/RmaMilestonePolicy";
import { assertRmaTransition, getAllowedReopenTargets } from "../policies/RmaTransitionPolicy";
import type { IRmaPostCommitEffects } from "./RmaCaseService";
import { rmaDiagnosticWarn } from "./rmaDiagnostics";

export interface IRmaWorkflowCommand {
  readonly actor: IRmaActor;
  readonly rmaCaseId: number;
  readonly expectedVersion: string;
  readonly operationKey: string;
  readonly occurredAt: string;
  readonly reason?: string;
  readonly communicationReferenceKeys?: readonly string[];
}

export interface IRmaReceiveGoodDeviceCommand extends IRmaWorkflowCommand {
  readonly outcomeType: Exclude<RmaOutcome, "Pending">;
  readonly newSerialCandidate?: string;
}

export interface IRmaReopenCommand extends IRmaWorkflowCommand {
  readonly targetStatus: RmaStatus;
}

export interface IRmaCorrectionCommand {
  readonly actor: IRmaActor;
  readonly rmaCaseId: number;
  readonly expectedVersion: string;
  readonly operationKey: string;
  readonly reason: string;
  readonly patch: IRmaCasePatch;
  readonly communicationReferenceKeys?: readonly string[];
}

export interface IRmaBackfillCommand {
  readonly actor: IRmaActor;
  readonly rmaCaseId: number;
  readonly expectedVersion: string;
  readonly operationKey: string;
  readonly reason: string;
  readonly targetStatus: Extract<
    RmaStatus,
    "Draft" | "SubmittedToVendor" | "VendorProcessing" | "GoodDeviceReceived"
      | "InstalledAndVerified" | "DefectiveDeviceReceived" | "Closed"
  >;
  readonly outcomeType?: Exclude<RmaOutcome, "Pending">;
  readonly submittedToVendorAt?: string;
  readonly vendorProcessingAt?: string;
  readonly goodDeviceReceivedAt?: string;
  readonly newSerialCandidate?: string;
  readonly customerInstalledAt?: string;
  readonly defectiveDeviceReceivedAt?: string;
  readonly defectiveDeviceReturnedAt?: string;
}

interface IRmaReplacementFinalizer {
  finalize(command: IRmaWorkflowCommand): Promise<IRmaCase>;
}

interface ISimpleOperation {
  readonly current: IRmaCase;
  readonly command: IRmaWorkflowCommand;
  readonly source: RmaStatus;
  readonly target: RmaStatus;
  readonly eventType: RmaEventType;
  readonly permission?: RmaPermissionActionCode;
  readonly outcome?: RmaOutcome;
  readonly patch: IRmaCasePatch;
}

const noPostCommitEffects: IRmaPostCommitEffects = { run: async () => undefined };

const CORRECTION_FIELDS: readonly (keyof IRmaCasePatch)[] = [
  "vendorSrNumber", "vendorRmaNumber", "notes", "vendorId",
  "oldDeviceId", "rmaCreatedAt", "submittedToVendorAt", "vendorProcessingAt",
  "goodDeviceReceivedAt", "customerInstalledAt", "defectiveDeviceReceivedAt",
  "defectiveDeviceReturnedAt", "outcomeType", "newSerialCandidate",
];

export class RmaWorkflowService {
  public constructor(
    private readonly cases: IRmaCaseRepository,
    private readonly events: IRmaEventRepository,
    private readonly authorization: IRmaAuthorizationPort,
    private readonly tickets: IRmaTicketPort,
    private readonly communication?: IRmaVendorCommunicationPort,
    private readonly effects: IRmaPostCommitEffects = noPostCommitEffects,
    private readonly now: () => Date = () => new Date(),
    private readonly mdm?: Pick<IRmaMdmPort, "getDeviceById" | "getProjectById" | "normalizeSerial">,
    private readonly replacement?: IRmaReplacementFinalizer,
  ) {}

  public async backfill(command: IRmaBackfillCommand): Promise<IRmaCase> {
    let current = await this.requiredCase(command.rmaCaseId);
    assertRmaBackfill({ targetStatus: command.targetStatus, canCorrect: true, reason: command.reason });
    await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.correct, await this.resource(current));
    const retryKeys = this.backfillEventKeys(command);
    const existingEvents = await Promise.all(retryKeys.map((key) => this.events.getByOperationKey(key)));
    if (!existingEvents.some(Boolean)) this.assertVersion(current, command.expectedVersion);
    if (command.targetStatus === "Draft") return current;

    const targetRank = this.backfillRank(command.targetStatus);
    const run = async (
      minimumRank: number,
      expectedStatus: RmaStatus,
      action: (version: string) => Promise<IRmaCase>,
    ): Promise<void> => {
      if (targetRank < minimumRank || current.status !== expectedStatus) return;
      current = await action(current.version);
    };

    await run(1, "Draft", (version) => this.submitToVendor({
      ...this.backfillBase(command, version, "submit", this.requiredBackfillDate(command.submittedToVendorAt, "ngày gửi hãng")),
    }));
    await run(2, "SubmittedToVendor", (version) => this.startVendorProcessing({
      ...this.backfillBase(command, version, "processing", this.requiredBackfillDate(command.vendorProcessingAt, "ngày hãng xử lý")),
    }));
    await run(3, "VendorProcessing", (version) => {
      if (!command.outcomeType) {
        throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Cần chọn kết quả sửa chữa hoặc thay thế khi nhập bù.");
      }
      return this.receiveGoodDevice({
        ...this.backfillBase(command, version, "receive-good", this.requiredBackfillDate(command.goodDeviceReceivedAt, "ngày nhận thiết bị tốt")),
        outcomeType: command.outcomeType,
        newSerialCandidate: command.newSerialCandidate,
      });
    });

    if (command.outcomeType === "Repair") {
      if (command.targetStatus !== "GoodDeviceReceived" && command.targetStatus !== "Closed") {
        throw new RmaDomainError("RMA_INVALID_TRANSITION", "Nhập bù Repair chỉ có thể dừng ở nhận thiết bị hoặc hoàn tất.");
      }
      await run(6, "GoodDeviceReceived", (version) => this.completeRepair({
        ...this.backfillBase(command, version, "complete-repair", this.requiredBackfillDate(command.customerInstalledAt, "ngày lắp đặt")),
      }));
    } else if (command.outcomeType === "Replacement") {
      if (targetRank >= 4 && current.status === "GoodDeviceReceived") {
        if (!this.replacement) {
          throw new RmaDomainError("RMA_OPERATION_FAILED", "Bộ điều phối thay thế chưa sẵn sàng cho nhập bù.");
        }
        current = await this.replacement.finalize({
          ...this.backfillBase(command, current.version, "install", this.requiredBackfillDate(command.customerInstalledAt, "ngày lắp đặt")),
        });
      }
      await run(5, "InstalledAndVerified", (version) => this.receiveDefectiveDevice({
        ...this.backfillBase(command, version, "receive-defective", this.requiredBackfillDate(command.defectiveDeviceReceivedAt, "ngày nhận thiết bị lỗi")),
      }));
      await run(6, "DefectiveDeviceReceived", (version) => this.returnDefectiveDevice({
        ...this.backfillBase(command, version, "return-defective", this.requiredBackfillDate(command.defectiveDeviceReturnedAt, "ngày trả thiết bị lỗi")),
      }));
    }

    if (current.status !== command.targetStatus) {
      throw new RmaDomainError(
        "RMA_INVALID_TRANSITION",
        `Nhập bù dừng ở ${current.status}, không khớp trạng thái đích ${command.targetStatus}.`,
      );
    }
    return current;
  }

  public async submitToVendor(command: IRmaWorkflowCommand): Promise<IRmaCase> {
    const current = await this.requiredCase(command.rmaCaseId);
    if (!current.vendorSrNumber && !current.vendorRmaNumber) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Cần có mã SR hoặc mã RMA của hãng.");
    }
    this.validateMilestones(current, { submittedToVendorAt: this.dateOnly(command.occurredAt) });
    return this.executeSimple({
      current,
      command,
      source: "Draft",
      target: "SubmittedToVendor",
      eventType: "SubmittedToVendor",
      patch: { submittedToVendorAt: this.dateOnly(command.occurredAt) },
    });
  }

  public async startVendorProcessing(command: IRmaWorkflowCommand): Promise<IRmaCase> {
    const normalizedReason = command.reason?.trim() || "";
    if (normalizedReason.length < 5 && !command.communicationReferenceKeys?.length) {
      throw new RmaDomainError(
        "RMA_REQUIRED_FIELD_MISSING",
        "Cần có ghi chú hoặc bằng chứng phản hồi của hãng.",
      );
    }
    const current = await this.requiredCase(command.rmaCaseId);
    this.validateMilestones(current, { vendorProcessingAt: this.dateOnly(command.occurredAt) });
    return this.executeSimple({
      current,
      command,
      source: "SubmittedToVendor",
      target: "VendorProcessing",
      eventType: "VendorProcessingStarted",
      patch: { vendorProcessingAt: this.dateOnly(command.occurredAt) },
    });
  }

  public async receiveGoodDevice(command: IRmaReceiveGoodDeviceCommand): Promise<IRmaCase> {
    const current = await this.requiredCase(command.rmaCaseId);
    const patch: IRmaCasePatch = {
      outcomeType: command.outcomeType,
      goodDeviceReceivedAt: this.dateOnly(command.occurredAt),
      newSerialCandidate: command.newSerialCandidate?.trim().toUpperCase() || undefined,
    };
    this.validateMilestones(current, patch);
    return this.executeSimple({
      current,
      command,
      source: "VendorProcessing",
      target: "GoodDeviceReceived",
      eventType: "GoodDeviceReceived",
      outcome: command.outcomeType,
      patch,
    });
  }

  public async receiveDefectiveDevice(command: IRmaWorkflowCommand): Promise<IRmaCase> {
    const current = await this.requiredCase(command.rmaCaseId);
    const patch = { defectiveDeviceReceivedAt: this.dateOnly(command.occurredAt) };
    this.validateMilestones(current, patch);
    return this.executeSimple({
      current,
      command,
      source: "InstalledAndVerified",
      target: "DefectiveDeviceReceived",
      eventType: "DefectiveDeviceReceived",
      outcome: "Replacement",
      patch,
    });
  }

  public async completeRepair(command: IRmaWorkflowCommand): Promise<IRmaCase> {
    const current = await this.requiredCase(command.rmaCaseId);
    const installationKey = buildEventOperationKey(command.operationKey, "InstallationVerified");
    const closedKey = buildEventOperationKey(command.operationKey, "Closed");
    const [existingInstallation, existingClosed] = await Promise.all([
      this.events.getByOperationKey(installationKey),
      this.events.getByOperationKey(closedKey),
    ]);
    if (
      current.status === "Closed"
      && current.outcomeType === "Repair"
      && (existingInstallation || existingClosed)
    ) {
      await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.transition, await this.resource(current));
      const evidence = this.eventEvidence(existingInstallation || existingClosed);
      const installation = await this.ensureCompletedEvent(
        current, command, "InstallationVerified", "GoodDeviceReceived", "Closed", evidence,
      );
      const closed = await this.ensureCompletedEvent(
        current, command, "Closed", "GoodDeviceReceived", "Closed", evidence,
      );
      await this.runEffects(current, installation, command.actor, installation.operationKey);
      await this.runEffects(current, closed, command.actor, closed.operationKey);
      return current;
    }
    this.assertVersion(current, command.expectedVersion);
    await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.transition, await this.resource(current));
    if (current.status !== "GoodDeviceReceived" || current.outcomeType !== "Repair") {
      throw new RmaDomainError("RMA_INVALID_TRANSITION", "Chỉ RMA Repair đã nhận thiết bị mới được xác nhận lắp đặt.");
    }
    const patch: IRmaCasePatch = {
      customerInstalledAt: this.dateOnly(command.occurredAt),
      status: "Closed",
      closedAt: this.eventTime(command.occurredAt),
      activeDeviceKey: undefined,
      pendingOperationKey: undefined,
      consistencyState: "Consistent",
    };
    this.validateMilestones(current, patch);
    const evidence = await this.resolveEvidence(current, command);
    const installation = await this.beginEvent(
      current,
      command,
      "InstallationVerified",
      "GoodDeviceReceived",
      "Closed",
      evidence,
    );
    const updated = await this.cases.update(current.id, patch, current.version);
    const completedInstallation = installation.persistenceState === "Completed"
      ? installation
      : await this.events.markCompleted(installation.id, installation.version);
    const closedEvent = await this.beginEvent(
      updated,
      command,
      "Closed",
      "GoodDeviceReceived",
      "Closed",
      evidence,
    );
    const completedClosed = closedEvent.persistenceState === "Completed"
      ? closedEvent
      : await this.events.markCompleted(closedEvent.id, closedEvent.version);
    await this.runEffects(updated, completedInstallation, command.actor, installation.operationKey);
    await this.runEffects(updated, completedClosed, command.actor, completedClosed.operationKey);
    return updated;
  }

  public async returnDefectiveDevice(command: IRmaWorkflowCommand): Promise<IRmaCase> {
    const current = await this.requiredCase(command.rmaCaseId);
    const returnedKey = buildEventOperationKey(command.operationKey, "DefectiveDeviceReturned");
    const closedKey = buildEventOperationKey(command.operationKey, "Closed");
    const [existingReturned, existingClosed] = await Promise.all([
      this.events.getByOperationKey(returnedKey),
      this.events.getByOperationKey(closedKey),
    ]);
    if (
      current.status === "Closed"
      && current.outcomeType === "Replacement"
      && (existingReturned || existingClosed)
    ) {
      await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.transition, await this.resource(current));
      const evidence = this.eventEvidence(existingReturned || existingClosed);
      const returned = await this.ensureCompletedEvent(
        current, command, "DefectiveDeviceReturned", "DefectiveDeviceReceived", "Closed", evidence,
      );
      const closed = await this.ensureCompletedEvent(
        current, command, "Closed", "DefectiveDeviceReceived", "Closed", evidence,
      );
      await this.runEffects(current, returned, command.actor, returned.operationKey);
      await this.runEffects(current, closed, command.actor, closed.operationKey);
      return current;
    }
    this.assertVersion(current, command.expectedVersion);
    await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.transition, await this.resource(current));
    assertRmaTransition({
      from: current.status,
      to: "Closed",
      outcome: current.outcomeType,
      defectiveDeviceReturnedAt: this.dateOnly(command.occurredAt),
    });
    if (!current.newDeviceId || !current.customerInstalledAt || !current.defectiveDeviceReceivedAt) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Chưa hoàn tất dữ liệu thiết bị thay thế và hàng lỗi.");
    }
    const patch: IRmaCasePatch = {
      defectiveDeviceReturnedAt: this.dateOnly(command.occurredAt),
      status: "Closed",
      closedAt: this.eventTime(command.occurredAt),
      activeDeviceKey: undefined,
    };
    this.validateMilestones(current, patch);
    const evidence = await this.resolveEvidence(current, command);
    const returned = await this.beginEvent(
      current,
      command,
      "DefectiveDeviceReturned",
      "DefectiveDeviceReceived",
      "Closed",
      evidence,
    );
    const updated = await this.cases.update(current.id, patch, current.version);
    const completedReturned = returned.persistenceState === "Completed"
      ? returned
      : await this.events.markCompleted(returned.id, returned.version);
    const closedEvent = await this.beginEvent(
      updated,
      command,
      "Closed",
      "DefectiveDeviceReceived",
      "Closed",
      evidence,
    );
    const completedClosed = closedEvent.persistenceState === "Completed"
      ? closedEvent
      : await this.events.markCompleted(closedEvent.id, closedEvent.version);
    await this.runEffects(updated, completedReturned, command.actor, completedReturned.operationKey);
    await this.runEffects(updated, completedClosed, command.actor, completedClosed.operationKey);
    return updated;
  }

  public async rejectByVendor(command: IRmaWorkflowCommand): Promise<IRmaCase> {
    if (!command.reason?.trim() || command.reason.trim().length < 5) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Cần nhập lý do hãng từ chối.");
    }
    const current = await this.requiredCase(command.rmaCaseId);
    this.validateMilestones(current, { vendorRejectedAt: this.eventTime(command.occurredAt) });
    return this.executeSimple({
      current,
      command,
      source: current.status,
      target: "VendorRejected",
      eventType: "VendorRejected",
      patch: {
        vendorRejectedAt: this.eventTime(command.occurredAt),
        vendorRejectedReason: command.reason.trim(),
        activeDeviceKey: undefined,
      },
    });
  }

  public async cancel(command: IRmaWorkflowCommand): Promise<IRmaCase> {
    if (!command.reason?.trim() || command.reason.trim().length < 5) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Cần nhập lý do hủy RMA.");
    }
    const current = await this.requiredCase(command.rmaCaseId);
    this.validateMilestones(current, { cancelledAt: this.eventTime(command.occurredAt) });
    return this.executeSimple({
      current,
      command,
      source: current.status,
      target: "Cancelled",
      eventType: "Cancelled",
      permission: RMA_PERMISSION_ACTION_CODES.cancel,
      patch: {
        cancelledAt: this.eventTime(command.occurredAt),
        cancelledReason: command.reason.trim(),
        activeDeviceKey: undefined,
      },
    });
  }

  public async reopen(command: IRmaReopenCommand): Promise<IRmaCase> {
    if (!command.reason?.trim() || command.reason.trim().length < 5) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Cần nhập lý do mở lại RMA.");
    }
    const current = await this.requiredCase(command.rmaCaseId);
    this.assertVersion(current, command.expectedVersion);
    await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.reopen, await this.resource(current));
    const history = await this.events.listPage(current.id, undefined, 200);
    const terminalEvent = history.items
      .filter((event) => event.eventType === "VendorRejected" || event.eventType === "Cancelled" || event.eventType === "Closed")
      .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt))[0];
    const allowed = getAllowedReopenTargets(current.status, current.outcomeType, terminalEvent?.statusBefore);
    if (allowed.indexOf(command.targetStatus) < 0) {
      throw new RmaDomainError("RMA_INVALID_TRANSITION", "Trạng thái mở lại RMA không hợp lệ.");
    }
    const active = await this.cases.getActiveByDeviceId(current.oldDeviceId);
    if (active && active.id !== current.id) {
      throw new RmaDomainError(
        "RMA_REOPEN_DEVICE_BUSY",
        "Thiết bị đang thuộc một hồ sơ RMA hoạt động khác.",
        { existingRmaCaseId: active.id },
      );
    }
    const evidence = await this.resolveEvidence(current, command);
    const event = await this.beginEvent(
      current,
      command,
      "Reopened",
      current.status,
      command.targetStatus,
      evidence,
    );
    const updated = await this.cases.update(current.id, {
      status: command.targetStatus,
      activeDeviceKey: buildActiveDeviceKey(current.oldDeviceId),
      vendorRejectedAt: undefined,
      vendorRejectedReason: undefined,
      cancelledAt: undefined,
      cancelledReason: undefined,
      closedAt: undefined,
    }, current.version);
    const completed = event.persistenceState === "Completed"
      ? event
      : await this.events.markCompleted(event.id, event.version);
    await this.runEffects(updated, completed, command.actor, completed.operationKey);
    return updated;
  }

  public async correct(command: IRmaCorrectionCommand): Promise<IRmaCase> {
    if (!command.reason?.trim() || command.reason.trim().length < 5) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Cần nhập lý do hiệu chỉnh RMA.");
    }
    const current = await this.requiredCase(command.rmaCaseId);
    await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.correct, await this.resource(current));
    const operationKey = buildEventOperationKey(command.operationKey, "Correction");
    const existing = await this.events.getByOperationKey(operationKey);
    if (existing?.persistenceState === "Completed") {
      await this.runEffects(current, existing, command.actor, operationKey);
      return current;
    }
    if (existing && this.patchMatches(current, command.patch)) {
      const completed = await this.events.markCompleted(existing.id, existing.version);
      await this.runEffects(current, completed, command.actor, operationKey);
      return current;
    }
    this.assertVersion(current, command.expectedVersion);
    const patch = await this.prepareCorrectionPatch(current, command.patch);
    this.validateMilestones(current, patch);
    const workflowCommand: IRmaWorkflowCommand = {
      actor: command.actor,
      rmaCaseId: command.rmaCaseId,
      expectedVersion: command.expectedVersion,
      operationKey: command.operationKey,
      occurredAt: this.now().toISOString(),
      reason: command.reason,
      communicationReferenceKeys: command.communicationReferenceKeys,
    };
    const evidence = await this.resolveEvidence(current, workflowCommand);
    const began = await this.events.begin({
      code: `${current.code}-Correction`,
      rmaCaseId: current.id,
      ticketId: current.ticketId,
      eventType: "Correction",
      statusBefore: current.status,
      statusAfter: current.status,
      actorId: command.actor.employeeId,
      actorEmailSnapshot: command.actor.email,
      actorDisplayNameSnapshot: command.actor.displayName,
      occurredAt: this.now().toISOString(),
      reason: command.reason.trim(),
      changesJson: JSON.stringify({ before: this.pickBefore(current, patch), after: patch }),
      evidenceJson: evidence.length ? JSON.stringify(evidence) : undefined,
      operationKey,
      persistenceState: "Pending",
      attemptCount: 1,
    });
    if (began.event.persistenceState === "Completed") return current;
    const updated = await this.cases.update(current.id, patch, current.version);
    const completed = await this.events.markCompleted(began.event.id, began.event.version);
    await this.runEffects(updated, completed, command.actor, operationKey);
    return updated;
  }

  private async prepareCorrectionPatch(current: IRmaCase, requested: IRmaCasePatch): Promise<IRmaCasePatch> {
    const requestedNewSerial = Object.prototype.hasOwnProperty.call(requested, "newSerialCandidate")
      ? this.mdm?.normalizeSerial(requested.newSerialCandidate || "") || undefined
      : current.newSerialCandidate;
    if (current.newDeviceId && requestedNewSerial !== current.newSerialCandidate) {
      throw new RmaDomainError(
        "RMA_INVALID_TRANSITION",
        "Không được đổi serial mới sau khi đã tạo thiết bị thay thế.",
      );
    }
    const normalizedRequested = Object.prototype.hasOwnProperty.call(requested, "newSerialCandidate")
      ? { ...requested, newSerialCandidate: requestedNewSerial }
      : requested;
    const keys = Object.keys(normalizedRequested) as (keyof IRmaCasePatch)[];
    if (!keys.length || keys.some((key) => CORRECTION_FIELDS.indexOf(key) < 0)) {
      throw new RmaDomainError(
        "RMA_INVALID_TRANSITION",
        "Hiệu chỉnh chỉ được thay đổi dữ liệu nghiệp vụ được cho phép và không được ghi trực tiếp trạng thái.",
      );
    }
    let patch: IRmaCasePatch = keys.reduce<IRmaCasePatch>((result, key) => {
      if (current[key as keyof IRmaCase] !== normalizedRequested[key]) {
        (result as Record<string, unknown>)[key] = normalizedRequested[key];
      }
      return result;
    }, {});
    if (!Object.keys(patch).length) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Hiệu chỉnh phải có ít nhất một thay đổi thực tế.");
    }
    if (Object.prototype.hasOwnProperty.call(patch, "oldDeviceId")) {
      const deviceId = patch.oldDeviceId;
      if (!deviceId || !Number.isInteger(deviceId) || !this.mdm) {
        throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Không thể xác minh thiết bị hiệu chỉnh.");
      }
      if (current.newDeviceId) {
        throw new RmaDomainError("RMA_INVALID_TRANSITION", "Không được đổi thiết bị gốc sau khi đã tạo thiết bị thay thế.");
      }
      const [device, project, active] = await Promise.all([
        this.mdm.getDeviceById(deviceId),
        this.mdm.getProjectById(current.projectId),
        this.cases.getActiveByDeviceId(deviceId),
      ]);
      if (!device || !project || project.customerId !== current.customerId || project.deviceIds.indexOf(deviceId) < 0) {
        throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Thiết bị hiệu chỉnh không thuộc đúng dự án RMA.");
      }
      if (current.activeDeviceKey && active && active.id !== current.id) {
        throw new RmaDomainError(
          "RMA_ACTIVE_CASE_EXISTS",
          "Thiết bị hiệu chỉnh đang thuộc một hồ sơ RMA hoạt động khác.",
          { existingRmaCaseId: active.id },
        );
      }
      patch = {
        ...patch,
        oldSerialSnapshot: this.mdm.normalizeSerial(device.serialNumber),
        activeDeviceKey: current.activeDeviceKey ? buildActiveDeviceKey(deviceId) : undefined,
      };
    }
    return patch;
  }

  private patchMatches(current: IRmaCase, patch: IRmaCasePatch): boolean {
    const keys = Object.keys(patch) as (keyof IRmaCasePatch)[];
    return keys.length > 0 && keys.every((key) => current[key as keyof IRmaCase] === patch[key]);
  }

  private async executeSimple(input: ISimpleOperation): Promise<IRmaCase> {
    const current = input.current;
    const operationKey = buildEventOperationKey(input.command.operationKey, input.eventType);
    const existingEvent = await this.events.getByOperationKey(operationKey);
    if (current.status === input.target && existingEvent) {
      const completed = existingEvent.persistenceState === "Completed"
        ? existingEvent
        : await this.events.markCompleted(existingEvent.id, existingEvent.version);
      await this.runEffects(current, completed, input.command.actor, operationKey);
      return current;
    }
    this.assertVersion(current, input.command.expectedVersion);
    await this.assertAllowed(
      input.command.actor.email,
      input.permission || RMA_PERMISSION_ACTION_CODES.transition,
      await this.resource(current),
    );
    assertRmaTransition({
      from: current.status,
      to: input.target,
      outcome: input.outcome || current.outcomeType,
      defectiveDeviceReturnedAt: input.patch.defectiveDeviceReturnedAt,
    });
    if (current.status !== input.source) {
      throw new RmaDomainError("RMA_INVALID_TRANSITION", "Trạng thái nguồn của thao tác RMA không hợp lệ.");
    }
    const evidence = await this.resolveEvidence(current, input.command);
    const event = existingEvent || await this.beginEvent(
      current,
      input.command,
      input.eventType,
      current.status,
      input.target,
      evidence,
    );
    try {
      const updated = await this.cases.update(current.id, { ...input.patch, status: input.target }, current.version);
      const completed = event.persistenceState === "Completed"
        ? event
        : await this.events.markCompleted(event.id, event.version);
      await this.runEffects(updated, completed, input.command.actor, operationKey);
      return updated;
    } catch (error) {
      if (event.persistenceState !== "Completed") {
        const code = error instanceof RmaDomainError ? error.code : "RMA_OPERATION_FAILED";
        try { await this.events.markFailed(event.id, event.version, code); } catch { /* retain original error */ }
      }
      throw error;
    }
  }

  private async beginEvent(
    rmaCase: IRmaCase,
    command: IRmaWorkflowCommand,
    eventType: RmaEventType,
    statusBefore: RmaStatus,
    statusAfter: RmaStatus,
    evidence: readonly IRmaCommunicationEvidenceReference[],
  ): Promise<IRmaEvent> {
    const operationKey = buildEventOperationKey(command.operationKey, eventType);
    const result = await this.events.begin({
      code: `${rmaCase.code}-${eventType}`,
      rmaCaseId: rmaCase.id,
      ticketId: rmaCase.ticketId,
      eventType,
      statusBefore,
      statusAfter,
      actorId: command.actor.employeeId,
      actorEmailSnapshot: command.actor.email,
      actorDisplayNameSnapshot: command.actor.displayName,
      occurredAt: this.now().toISOString(),
      reason: command.reason?.trim(),
      changesJson: JSON.stringify({ statusBefore, statusAfter, businessOccurredAt: command.occurredAt }),
      evidenceJson: evidence.length ? JSON.stringify(evidence) : undefined,
      operationKey,
      persistenceState: "Pending",
      attemptCount: 1,
    });
    return result.event;
  }

  private backfillBase(
    command: IRmaBackfillCommand,
    expectedVersion: string,
    step: string,
    occurredAt: string,
  ): IRmaWorkflowCommand {
    return {
      actor: command.actor,
      rmaCaseId: command.rmaCaseId,
      expectedVersion,
      operationKey: `${command.operationKey}:BACKFILL:${step}`,
      occurredAt,
      reason: command.reason.trim(),
    };
  }

  private backfillRank(status: IRmaBackfillCommand["targetStatus"]): number {
    return {
      Draft: 0,
      SubmittedToVendor: 1,
      VendorProcessing: 2,
      GoodDeviceReceived: 3,
      InstalledAndVerified: 4,
      DefectiveDeviceReceived: 5,
      Closed: 6,
    }[status];
  }

  private backfillEventKeys(command: IRmaBackfillCommand): readonly string[] {
    const key = (step: string, eventType: RmaEventType): string =>
      buildEventOperationKey(`${command.operationKey}:BACKFILL:${step}`, eventType);
    return [
      key("submit", "SubmittedToVendor"),
      key("processing", "VendorProcessingStarted"),
      key("receive-good", "GoodDeviceReceived"),
      key("complete-repair", "InstallationVerified"),
      key("complete-repair", "Closed"),
      key("install", "ReplacementFinalized"),
      key("install", "InstallationVerified"),
      key("receive-defective", "DefectiveDeviceReceived"),
      key("return-defective", "DefectiveDeviceReturned"),
      key("return-defective", "Closed"),
    ];
  }

  private requiredBackfillDate(value: string | undefined, label: string): string {
    if (!value) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", `Cần nhập ${label} khi nhập bù RMA.`);
    }
    return value;
  }

  private async ensureCompletedEvent(
    rmaCase: IRmaCase,
    command: IRmaWorkflowCommand,
    eventType: RmaEventType,
    statusBefore: RmaStatus,
    statusAfter: RmaStatus,
    evidence: readonly IRmaCommunicationEvidenceReference[],
  ): Promise<IRmaEvent> {
    const event = await this.beginEvent(rmaCase, command, eventType, statusBefore, statusAfter, evidence);
    return event.persistenceState === "Completed"
      ? event
      : this.events.markCompleted(event.id, event.version);
  }

  private eventEvidence(event?: IRmaEvent): readonly IRmaCommunicationEvidenceReference[] {
    if (!event?.evidenceJson) return [];
    try {
      const parsed = JSON.parse(event.evidenceJson) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is IRmaCommunicationEvidenceReference => {
        if (!item || typeof item !== "object") return false;
        const record = item as Record<string, unknown>;
        return record.source === "TicketCommunication"
          && typeof record.referenceKey === "string"
          && typeof record.threadKey === "string"
          && typeof record.messageKey === "string"
          && typeof record.label === "string"
          && typeof record.occurredAt === "string"
          && !("url" in record);
      });
    } catch (_caught) {
      return [];
    }
  }

  private async resolveEvidence(
    rmaCase: IRmaCase,
    command: Pick<IRmaWorkflowCommand, "actor" | "communicationReferenceKeys">,
  ): Promise<readonly IRmaCommunicationEvidenceReference[]> {
    const requested = Array.from(new Set(command.communicationReferenceKeys || []));
    if (!requested.length) return [];
    if (!this.communication) {
      throw new RmaDomainError("RMA_COMMUNICATION_UNAVAILABLE", "Tích hợp trao đổi với hãng chưa sẵn sàng.");
    }
    let resolved: readonly IRmaCommunicationEvidenceReference[];
    try {
      resolved = await this.communication.resolveEvidence({
        rmaCaseId: rmaCase.id,
        ticketId: rmaCase.ticketId,
        actorEmail: command.actor.email,
        referenceKeys: requested,
      });
    } catch {
      throw new RmaDomainError("RMA_COMMUNICATION_UNAVAILABLE", "Không thể xác minh bằng chứng trao đổi với hãng.");
    }
    const byKey = new Map(resolved.map((item) => [item.referenceKey, item]));
    if (requested.some((key) => !byKey.has(key)) || byKey.size !== requested.length) {
      throw new RmaDomainError("RMA_COMMUNICATION_REFERENCE_INVALID", "Bằng chứng trao đổi không hợp lệ cho RMA này.");
    }
    return requested.map((key) => {
      const item = byKey.get(key) as IRmaCommunicationEvidenceReference;
      return {
        referenceKey: item.referenceKey,
        source: "TicketCommunication" as const,
        threadKey: item.threadKey,
        messageKey: item.messageKey,
        attachmentKey: item.attachmentKey,
        label: item.label,
        occurredAt: item.occurredAt,
      };
    });
  }

  private validateMilestones(current: IRmaCase, patch: IRmaCasePatch): void {
    const merged = { ...current, ...patch };
    assertRmaMilestones({
      outcome: merged.outcomeType,
      oldSerial: merged.oldSerialSnapshot,
      newSerial: merged.newSerialCandidate,
      rmaCreatedAt: merged.rmaCreatedAt,
      submittedToVendorAt: merged.submittedToVendorAt,
      vendorProcessingAt: merged.vendorProcessingAt,
      goodDeviceReceivedAt: merged.goodDeviceReceivedAt,
      customerInstalledAt: merged.customerInstalledAt,
      defectiveDeviceReceivedAt: merged.defectiveDeviceReceivedAt,
      defectiveDeviceReturnedAt: merged.defectiveDeviceReturnedAt,
      vendorRejectedAt: merged.vendorRejectedAt,
      cancelledAt: merged.cancelledAt,
      closedAt: merged.closedAt,
    }, this.now().toISOString().slice(0, 10));
  }

  private async resource(rmaCase: IRmaCase): Promise<IRmaAuthorizationResource> {
    const ticket = await this.tickets.getById(rmaCase.ticketId);
    return {
      ticketId: rmaCase.ticketId,
      customerId: rmaCase.customerId,
      projectId: rmaCase.projectId,
      customerKey: rmaCase.customerCode || ticket?.customerCode,
      projectKey: rmaCase.projectCode || ticket?.projectCode,
      ownerId: rmaCase.ownerId,
      assignedTeamKey: ticket?.assignedTeamKey,
      regionKey: ticket?.regionKey,
      createdByEmail: ticket?.createdByEmail,
      primaryAssigneeEmail: ticket?.primaryAssigneeEmail || rmaCase.ownerEmail,
      participantEmails: ticket?.participantEmails,
    };
  }

  private async assertAllowed(
    actorEmail: string,
    action: RmaPermissionActionCode,
    resource: IRmaAuthorizationResource,
  ): Promise<void> {
    if (!await this.authorization.evaluate(actorEmail, action, resource)) {
      throw new RmaDomainError("RMA_PERMISSION_DENIED", "Không có quyền thực hiện thao tác RMA.");
    }
  }

  private async requiredCase(id: number): Promise<IRmaCase> {
    const rmaCase = await this.cases.getById(id);
    if (!rmaCase) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không tìm thấy hồ sơ RMA.", { rmaCaseId: id });
    return rmaCase;
  }

  private assertVersion(rmaCase: IRmaCase, expectedVersion: string): void {
    if (!expectedVersion || expectedVersion !== rmaCase.version) {
      throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Hồ sơ RMA đã được cập nhật.", { rmaCaseId: rmaCase.id });
    }
  }

  private async runEffects(
    rmaCase: IRmaCase,
    event: IRmaEvent,
    actor: IRmaActor,
    operationKey: string,
  ): Promise<void> {
    try { await this.effects.run({ rmaCase, event, actor, operationKey }); }
    catch (error) {
      rmaDiagnosticWarn("RMA_POST_COMMIT_FAILED", { rmaCaseId: rmaCase.id, eventId: event.id, operationKey }, error);
    }
  }

  private pickBefore(current: IRmaCase, patch: IRmaCasePatch): Record<string, unknown> {
    return Object.keys(patch).reduce((result, key) => {
      result[key] = (current as unknown as Record<string, unknown>)[key];
      return result;
    }, {} as Record<string, unknown>);
  }

  private dateOnly(value: string): string {
    return value.slice(0, 10);
  }

  private eventTime(value: string): string {
    return value.indexOf("T") >= 0 ? value : `${value.slice(0, 10)}T12:00:00.000Z`;
  }
}
