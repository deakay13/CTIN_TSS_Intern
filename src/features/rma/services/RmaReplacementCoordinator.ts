import type {
  IRmaAuthorizationPort,
  IRmaAuthorizationResource,
  IRmaDeviceSnapshot,
  IRmaMdmPort,
  IRmaTicketPort,
} from "../contracts/IRmaIntegrationPorts";
import type { IRmaCaseRepository, IRmaEventRepository } from "../contracts/IRmaRepositories";
import { buildEventOperationKey, buildReplacementKey, type IRmaActor } from "../domain/RmaCommands";
import { RmaDomainError } from "../domain/RmaErrors";
import { RMA_PERMISSION_ACTION_CODES } from "../domain/RmaPermissions";
import { normalizeSupportAssetStatus } from "@features/supportCore";
import type { IRmaCase, IRmaEvent } from "../domain/RmaTypes";
import { assertRmaMilestones } from "../policies/RmaMilestonePolicy";
import { assertRmaTransition } from "../policies/RmaTransitionPolicy";
import {
  assertOldDeviceReplaced, assertReplacementDevice, assertReplacementLineage,
  assertReplacementMembership, replacementBusinessDate,
} from "../policies/RmaReplacementConsistencyPolicy";
import type { IRmaPostCommitEffects } from "./RmaCaseService";
import { rmaDiagnosticInfo, rmaDiagnosticWarn } from "./rmaDiagnostics";

export interface IRmaFinalizeReplacementCommand {
  readonly actor: IRmaActor;
  readonly rmaCaseId: number;
  readonly expectedVersion: string;
  readonly operationKey: string;
  readonly occurredAt: string;
}

const noPostCommitEffects: IRmaPostCommitEffects = { run: async () => undefined };

export class RmaReplacementCoordinator {
  public constructor(
    private readonly cases: IRmaCaseRepository,
    private readonly events: IRmaEventRepository,
    private readonly mdm: IRmaMdmPort,
    private readonly authorization: IRmaAuthorizationPort,
    private readonly tickets: IRmaTicketPort,
    private readonly effects: IRmaPostCommitEffects = noPostCommitEffects,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public async finalize(command: IRmaFinalizeReplacementCommand): Promise<IRmaCase> {
    let current = await this.requiredCase(command.rmaCaseId);
    const finalizedKey = buildEventOperationKey(command.operationKey, "ReplacementFinalized");
    const installationKey = buildEventOperationKey(command.operationKey, "InstallationVerified");
    const existingFinalized = await this.events.getByOperationKey(finalizedKey);

    if (
      current.status === "InstalledAndVerified" &&
      current.consistencyState === "Consistent" &&
      existingFinalized
    ) {
      await this.assertAllowed(command.actor.email, await this.resource(current));
      await this.reconcileCommittedReplacement(current);
      const finalized = existingFinalized.persistenceState === "Completed"
        ? existingFinalized
        : await this.events.markCompleted(existingFinalized.id, existingFinalized.version);
      const installation = await this.ensureInstallationEvent(current, command, installationKey);
      await this.runEffects(current, finalized, command.actor, finalizedKey);
      await this.runEffects(current, installation, command.actor, installationKey);
      return current;
    }

    this.assertVersion(current, command.expectedVersion);
    if (current.pendingOperationKey && current.pendingOperationKey !== command.operationKey) {
      throw new RmaDomainError(
        "RMA_OPERATION_PENDING",
        "Hồ sơ RMA đang có một thao tác khác chưa hoàn tất.",
        { rmaCaseId: current.id },
      );
    }
    if (current.status !== "GoodDeviceReceived" || current.outcomeType !== "Replacement") {
      throw new RmaDomainError("RMA_INVALID_TRANSITION", "RMA chưa sẵn sàng để lắp đặt thiết bị thay thế.");
    }
    assertRmaTransition({
      from: current.status,
      to: "InstalledAndVerified",
      outcome: current.outcomeType,
    });
    await this.assertAllowed(command.actor.email, await this.resource(current));

    const beginResult = await this.events.begin({
      code: `${current.code}-ReplacementFinalized`,
      rmaCaseId: current.id,
      ticketId: current.ticketId,
      eventType: "ReplacementFinalized",
      statusBefore: "GoodDeviceReceived",
      statusAfter: "InstalledAndVerified",
      actorId: command.actor.employeeId,
      actorEmailSnapshot: command.actor.email,
      actorDisplayNameSnapshot: command.actor.displayName,
      occurredAt: this.now().toISOString(),
      changesJson: JSON.stringify({ businessOccurredAt: command.occurredAt }),
      operationKey: finalizedKey,
      persistenceState: "Pending",
      attemptCount: 1,
    });
    let operationEvent = beginResult.event;
    let stage = "begin";
    const diagnosticContext = { rmaCaseId: current.id, ticketId: current.ticketId, projectId: current.projectId, operationKey: command.operationKey };
    rmaDiagnosticInfo("RMA_REPLACEMENT_STARTED", diagnosticContext);

    try {
      current = await this.cases.update(current.id, {
        consistencyState: "Pending",
        pendingOperationKey: command.operationKey,
        lastErrorCode: undefined,
      }, current.version);

      stage = "validate-scope";
      const ticketBefore = await this.tickets.getById(current.ticketId);
      const oldDevice = await this.mdm.getDeviceById(current.oldDeviceId);
      const project = await this.mdm.getProjectById(current.projectId);
      if (!ticketBefore || !oldDevice || !project) {
        throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Không tìm thấy Ticket, thiết bị cũ hoặc dự án.");
      }
      if (project.customerId !== current.customerId || project.deviceIds.indexOf(oldDevice.id) < 0) {
        throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Thiết bị cũ không còn thuộc đúng dự án của RMA.");
      }

      const normalizedSerial = this.mdm.normalizeSerial(current.newSerialCandidate || "");
      if (!normalizedSerial) {
        throw new RmaDomainError("RMA_REPLACEMENT_NEW_SERIAL_REQUIRED", "Cần số serial mới để lắp đặt thiết bị thay thế.");
      }
      const deviceCode = `RMA-${current.id}`;
      const installedAt = replacementBusinessDate(operationEvent);
      assertRmaMilestones({
        outcome: "Replacement",
        oldSerial: current.oldSerialSnapshot,
        newSerial: normalizedSerial,
        rmaCreatedAt: current.rmaCreatedAt,
        submittedToVendorAt: current.submittedToVendorAt,
        vendorProcessingAt: current.vendorProcessingAt,
        goodDeviceReceivedAt: current.goodDeviceReceivedAt,
        customerInstalledAt: installedAt,
      }, this.now().toISOString().slice(0, 10));
      stage = "validate-serial";
      const serialOwner = await this.mdm.findByNormalizedSerial(normalizedSerial);
      if (serialOwner && serialOwner.code !== deviceCode) {
        throw new RmaDomainError(
          "RMA_NEW_SERIAL_DUPLICATE",
          "Số serial mới đã thuộc một thiết bị khác.",
          { existingDeviceId: serialOwner.id },
        );
      }

      stage = "replacement-device";
      const ensuredDevice = await this.mdm.ensureReplacementDevice({
        rmaCaseId: current.id,
        deviceCode,
        deviceName: oldDevice.name,
        normalizedSerial,
        sourceDeviceId: oldDevice.id,
        partNumber: oldDevice.partNumber,
        installationLocation: oldDevice.installationLocation,
        vendorId: current.vendorId,
        status: "Operating",
        warrantyStartAt: undefined,
        warrantyEndAt: undefined,
      });
      const newDevice = ensuredDevice.value;
      assertReplacementDevice(newDevice, current.id, normalizedSerial);

      stage = "project-membership";
      const membership = await this.mdm.ensureProjectDeviceMembership({
        projectId: current.projectId,
        deviceId: newDevice.id,
      });
      assertReplacementMembership(membership.value, current, newDevice.id, project.deviceIds);

      stage = "replacement-lineage";
      const lineage = await this.mdm.ensureReplacementLineage({
        replacementKey: buildReplacementKey(current.id),
        rmaCaseId: current.id,
        ticketId: current.ticketId,
        oldDeviceId: current.oldDeviceId,
        newDeviceId: newDevice.id,
        ownerId: current.ownerId,
        replacementAt: installedAt,
        receiveDate: this.requiredDate(current.goodDeviceReceivedAt, "GoodDeviceReceivedAt"),
        rmaCreatedDate: current.rmaCreatedAt,
        rmaCaseNumber: current.vendorRmaNumber || current.code,
        newSerial: newDevice.serialNumber,
      });
      assertReplacementLineage(lineage.value, current, newDevice.id);
      stage = "old-device-status";
      const replaced = await this.mdm.ensureOldDeviceReplaced(oldDevice.id);
      assertOldDeviceReplaced(replaced.value, oldDevice.id);

      stage = "verify-resolution";
      await this.verifyResolution(current, newDevice.id, normalizedSerial);

      stage = "commit-case";
      current = await this.cases.update(current.id, {
        newDeviceId: newDevice.id,
        newDeviceCode: newDevice.code,
        newSerialCandidate: normalizedSerial,
        customerInstalledAt: installedAt,
        status: "InstalledAndVerified",
        consistencyState: "Consistent",
        pendingOperationKey: undefined,
        lastErrorCode: undefined,
      }, current.version);

      stage = "complete-events";
      operationEvent = operationEvent.persistenceState === "Completed"
        ? operationEvent
        : await this.events.markCompleted(operationEvent.id, operationEvent.version);
      const installationEvent = await this.ensureInstallationEvent(current, command, installationKey);
      await this.runEffects(current, operationEvent, command.actor, finalizedKey);
      await this.runEffects(current, installationEvent, command.actor, installationKey);
      rmaDiagnosticInfo("RMA_REPLACEMENT_COMPLETED", { ...diagnosticContext, newDeviceId: newDevice.id });
      return current;
    } catch (error) {
      rmaDiagnosticWarn("RMA_REPLACEMENT_FAILED", { ...diagnosticContext, stage }, error);
      const domainError = error instanceof RmaDomainError
        ? error
        : new RmaDomainError("RMA_OPERATION_FAILED", "Không thể hoàn tất thay thế thiết bị.");
      try {
        const latest = await this.cases.getById(command.rmaCaseId);
        if (latest && latest.consistencyState !== "Consistent" && latest.pendingOperationKey === command.operationKey) {
          await this.cases.update(latest.id, {
            consistencyState: "Failed",
            pendingOperationKey: command.operationKey,
            lastErrorCode: domainError.code,
          }, latest.version);
        }
      } catch { /* keep the original domain error */ }
      try {
        if (operationEvent.persistenceState !== "Completed") {
          operationEvent = await this.events.markFailed(
            operationEvent.id,
            operationEvent.version,
            domainError.code,
          );
        }
      } catch { /* keep the original domain error */ }
      throw domainError;
    }
  }

  private async ensureInstallationEvent(
    rmaCase: IRmaCase,
    command: IRmaFinalizeReplacementCommand,
    operationKey: string,
  ): Promise<IRmaEvent> {
    const existing = await this.events.getByOperationKey(operationKey);
    if (existing?.persistenceState === "Completed") return existing;
    const result = existing
      ? { event: existing }
      : await this.events.begin({
          code: `${rmaCase.code}-InstallationVerified`,
          rmaCaseId: rmaCase.id,
          ticketId: rmaCase.ticketId,
          eventType: "InstallationVerified",
          statusBefore: "GoodDeviceReceived",
          statusAfter: "InstalledAndVerified",
          actorId: command.actor.employeeId,
          actorEmailSnapshot: command.actor.email,
          actorDisplayNameSnapshot: command.actor.displayName,
          occurredAt: this.now().toISOString(),
          changesJson: JSON.stringify({ businessOccurredAt: rmaCase.customerInstalledAt }),
          operationKey,
          persistenceState: "Pending",
          attemptCount: 1,
        });
    return result.event.persistenceState === "Completed"
      ? result.event
      : this.events.markCompleted(result.event.id, result.event.version);
  }

  private async verifyResolution(
    rmaCase: IRmaCase,
    expectedDeviceId?: number,
    normalizedSerial?: string,
  ): Promise<void> {
    if (!expectedDeviceId || !normalizedSerial) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Thiếu dữ liệu xác minh thiết bị thay thế.");
    }
    const resolution = await this.mdm.resolveSerial(normalizedSerial);
    if (
      resolution.device?.id !== expectedDeviceId ||
      resolution.project?.id !== rmaCase.projectId ||
      resolution.customerId !== rmaCase.customerId ||
      resolution.device.projectIds.indexOf(rmaCase.projectId) < 0 ||
      normalizeSupportAssetStatus(resolution.device.status) !== "Operating"
    ) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Tra cứu ngược serial mới không khớp phạm vi RMA.");
    }
  }

  /**
   * A completed Case can still have a partial external write after a legacy
   * deployment or an interrupted post-commit step. Re-run the deterministic
   * MDM ensures and read-backs before treating an idempotent retry as done.
   */
  private async reconcileCommittedReplacement(rmaCase: IRmaCase): Promise<void> {
    const ticket = await this.tickets.getById(rmaCase.ticketId);
    const oldDevice = await this.mdm.getDeviceById(rmaCase.oldDeviceId);
    const project = await this.mdm.getProjectById(rmaCase.projectId);
    if (!ticket || !oldDevice || !project) {
      throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Không tìm thấy Ticket, thiết bị cũ hoặc dự án.");
    }
    if (project.customerId !== rmaCase.customerId || project.deviceIds.indexOf(oldDevice.id) < 0) {
      throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Thiết bị cũ không còn thuộc đúng dự án của RMA.");
    }

    const normalizedSerial = this.mdm.normalizeSerial(rmaCase.newSerialCandidate || "");
    const installedAt = this.requiredDate(rmaCase.customerInstalledAt, "CustomerInstalledAt");
    if (!normalizedSerial || !rmaCase.newDeviceId) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Thiếu dữ liệu xác minh thiết bị thay thế.");
    }

    const ensuredDevice = await this.mdm.ensureReplacementDevice({
      rmaCaseId: rmaCase.id,
      deviceCode: `RMA-${rmaCase.id}`,
      deviceName: oldDevice.name,
      normalizedSerial,
      sourceDeviceId: oldDevice.id,
      partNumber: oldDevice.partNumber,
      installationLocation: oldDevice.installationLocation,
      vendorId: rmaCase.vendorId,
      status: "Operating",
      warrantyStartAt: undefined,
      warrantyEndAt: undefined,
    });
    const newDevice = ensuredDevice.value;
    assertReplacementDevice(newDevice, rmaCase.id, normalizedSerial);
    if (newDevice.id !== rmaCase.newDeviceId) {
      throw new RmaDomainError("RMA_OPERATION_FAILED", "Thiết bị thay thế trong Case không khớp Device chuẩn.");
    }

    const membership = await this.mdm.ensureProjectDeviceMembership({
      projectId: rmaCase.projectId,
      deviceId: newDevice.id,
    });
    assertReplacementMembership(membership.value, rmaCase, newDevice.id, project.deviceIds);

    const lineage = await this.mdm.ensureReplacementLineage({
      replacementKey: buildReplacementKey(rmaCase.id),
      rmaCaseId: rmaCase.id,
      ticketId: rmaCase.ticketId,
      oldDeviceId: rmaCase.oldDeviceId,
      newDeviceId: newDevice.id,
      ownerId: rmaCase.ownerId,
      replacementAt: installedAt,
      receiveDate: this.requiredDate(rmaCase.goodDeviceReceivedAt, "GoodDeviceReceivedAt"),
      rmaCreatedDate: rmaCase.rmaCreatedAt,
      rmaCaseNumber: rmaCase.vendorRmaNumber || rmaCase.code,
      newSerial: newDevice.serialNumber,
    });
    assertReplacementLineage(lineage.value, rmaCase, newDevice.id);

    const replaced = await this.mdm.ensureOldDeviceReplaced(oldDevice.id);
    assertOldDeviceReplaced(replaced.value, oldDevice.id);
    await this.verifyResolution(rmaCase, newDevice.id, normalizedSerial);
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

  private async assertAllowed(actorEmail: string, resource: IRmaAuthorizationResource): Promise<void> {
    if (!await this.authorization.evaluate(actorEmail, RMA_PERMISSION_ACTION_CODES.transition, resource)) {
      throw new RmaDomainError("RMA_PERMISSION_DENIED", "Không có quyền hoàn tất thay thế thiết bị.");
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

  private requiredDate(value: string | undefined, field: string): string {
    if (!value) throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", `Thiếu mốc ${field}.`, { field });
    return value;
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
}
