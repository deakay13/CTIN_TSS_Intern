import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";

import type {
  IRmaAuthorizationPort,
  IRmaCommunicationEvidenceCandidate,
  IRmaVendorCommunicationPort,
  IRmaVendorCommunicationSummary,
  IRmaTicketPort,
  IRmaTicketSnapshot,
  IRmaMdmPort,
  IRmaDeviceSnapshot,
  IRmaProjectSnapshot,
} from "../contracts/IRmaIntegrationPorts";
import type { IRmaAttachmentRepository, IRmaEventRepository } from "../contracts/IRmaRepositories";
import type { IRmaActor } from "../domain/RmaCommands";
import { RMA_PERMISSION_ACTION_CODES, type RmaPermissionActionCode } from "../domain/RmaPermissions";
import type { IRmaCase, IRmaCasePatch, IRmaEvent, IRmaEvidenceAttachment, RmaOutcome, RmaStatus } from "../domain/RmaTypes";
import { getAllowedReopenTargets } from "../policies/RmaTransitionPolicy";
import { rmaOperationWarningMessage } from "../domain/RmaOperationWarnings";
import type { RmaCaseService } from "../services/RmaCaseService";
import type { RmaReplacementCoordinator } from "../services/RmaReplacementCoordinator";
import type { RmaWorkflowService } from "../services/RmaWorkflowService";

export type RmaCommunicationState = "loading" | "available" | "empty" | "forbidden" | "unavailable";

export interface IRmaActionDescriptor {
  readonly key: string;
  readonly label: string;
  readonly iconName: string;
  readonly requiresConfirmation: boolean;
  readonly disabledReason?: string;
  readonly reopenTargets?: readonly RmaStatus[];
}

export interface IRmaActionSubmission {
  readonly key: string;
  readonly operationKey: string;
  readonly occurredAt: string;
  readonly reason?: string;
  readonly outcomeType?: Exclude<RmaOutcome, "Pending">;
  readonly newSerialCandidate?: string;
  readonly patch?: IRmaCasePatch;
  readonly communicationReferenceKeys?: readonly string[];
  readonly targetStatus?: RmaStatus;
}

export interface IRmaDetailVMOptions {
  readonly rmaCaseId: number;
  readonly actor: IRmaActor;
  readonly caseService: Pick<RmaCaseService, "getById">;
  readonly events: Pick<IRmaEventRepository, "listPage">;
  readonly attachments: Pick<IRmaAttachmentRepository, "list">;
  readonly authorization: IRmaAuthorizationPort;
  readonly communication: IRmaVendorCommunicationPort;
  readonly tickets?: Pick<IRmaTicketPort, "getById">;
  readonly mdm?: Pick<IRmaMdmPort, "getDeviceById" | "getProjectById">;
  readonly workflow: RmaWorkflowService;
  readonly replacement: RmaReplacementCoordinator;
  readonly getOperationWarnings?: (rmaCaseId: number) => readonly string[];
}

const actionCatalog: Readonly<Record<string, Omit<IRmaActionDescriptor, "key"> & { permission: RmaPermissionActionCode }>> = {
  submit: { label: "Gửi hãng", iconName: "Send", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.transition },
  processing: { label: "Hãng đang xử lý", iconName: "Processing", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.transition },
  receiveGood: { label: "Nhận thiết bị tốt", iconName: "InboxCheck", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.transition },
  install: { label: "Lắp đặt & xác minh", iconName: "Repair", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.transition },
  completeRepair: { label: "Lắp đặt, xác minh & hoàn tất", iconName: "Completed", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.transition },
  receiveDefective: { label: "Nhận thiết bị lỗi", iconName: "ReturnToSession", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.transition },
  returnDefective: { label: "Trả thiết bị lỗi", iconName: "DeliveryTruck", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.transition },
  reject: { label: "Hãng từ chối", iconName: "Blocked", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.transition },
  cancel: { label: "Hủy RMA", iconName: "Cancel", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.cancel },
  reopen: { label: "Mở lại", iconName: "Refresh", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.reopen },
  correct: { label: "Hiệu chỉnh", iconName: "Edit", requiresConfirmation: true, permission: RMA_PERMISSION_ACTION_CODES.correct },
};

const actionKeysForCase = (rmaCase: IRmaCase): string[] => {
  switch (rmaCase.status) {
    case "Draft": return ["submit", "cancel", "correct"];
    case "SubmittedToVendor": return ["processing", "reject", "cancel", "correct"];
    case "VendorProcessing": return ["receiveGood", "reject", "cancel", "correct"];
    case "GoodDeviceReceived": return rmaCase.outcomeType === "Replacement" ? ["install", "correct"] : ["completeRepair", "correct"];
    case "InstalledAndVerified": return ["receiveDefective", "correct"];
    case "DefectiveDeviceReceived": return ["returnDefective", "correct"];
    case "Closed": case "VendorRejected": case "Cancelled": return ["reopen", "correct"];
    default: return ["correct"];
  }
};

export const useRmaDetailVM = (options: IRmaDetailVMOptions) => {
  const actor = React.useMemo(
    () => options.actor,
    [options.actor.email, options.actor.displayName, options.actor.employeeId],
  );
  const [state, setState] = React.useState<"loading" | "ready" | "error">("loading");
  const [rmaCase, setRmaCase] = React.useState<IRmaCase>();
  const [timeline, setTimeline] = React.useState<readonly IRmaEvent[]>([]);
  const [attachments, setAttachments] = React.useState<readonly IRmaEvidenceAttachment[]>([]);
  const [ticket, setTicket] = React.useState<IRmaTicketSnapshot>();
  const [device, setDevice] = React.useState<IRmaDeviceSnapshot>();
  const [project, setProject] = React.useState<IRmaProjectSnapshot>();
  const [actions, setActions] = React.useState<readonly IRmaActionDescriptor[]>([]);
  const [error, setError] = React.useState<string>();
  const [mutationKey, setMutationKey] = React.useState<string>();
  const [dialogDrafts, setDialogDrafts] = React.useState<Readonly<Record<string, unknown>>>({});
  const [communicationState, setCommunicationState] = React.useState<RmaCommunicationState>("loading");
  const [communicationSummary, setCommunicationSummary] = React.useState<IRmaVendorCommunicationSummary>();
  const [evidenceCandidates, setEvidenceCandidates] = React.useState<readonly IRmaCommunicationEvidenceCandidate[]>([]);
  const [selectedEvidenceKeys, setSelectedEvidenceKeys] = React.useState<readonly string[]>([]);
  const requestRef = React.useRef(0);

  const loadCommunication = React.useCallback(async (target: IRmaCase): Promise<void> => {
    setCommunicationState("loading"); setCommunicationSummary(undefined);
    try {
      const result = await options.communication.getLinkedThread({
        rmaCaseId: target.id, ticketId: target.ticketId, actorEmail: actor.email,
      });
      if (result.state === "Forbidden") { setCommunicationState("forbidden"); return; }
      if (result.state === "Unavailable") { setCommunicationState("unavailable"); return; }
      if (!("summary" in result) || !result.summary) { setCommunicationState("empty"); return; }
      setCommunicationSummary(result.summary); setCommunicationState("available");
    } catch (_caught) {
      setCommunicationState("unavailable");
    }
  }, [actor, options.communication]);

  const load = React.useCallback(async (): Promise<void> => {
    const requestId = ++requestRef.current;
    setState("loading"); setError(undefined);
    try {
      const [current, eventPage, files] = await Promise.all([
        options.caseService.getById(options.rmaCaseId, actor),
        options.events.listPage(options.rmaCaseId, undefined, 50),
        options.attachments.list(options.rmaCaseId),
      ]);
      if (requestId !== requestRef.current) return;
      const resource = {
        ticketId: current.ticketId, customerId: current.customerId, projectId: current.projectId,
        projectKey: current.projectCode, customerKey: current.customerCode,
        ownerId: current.ownerId, ownerEmail: current.ownerEmail,
      };
      const keys = actionKeysForCase(current);
      const permissions = Array.from(new Set(keys.map((key) => actionCatalog[key].permission)));
      const decisions = await options.authorization.evaluateMany(actor.email, permissions, resource);
      if (requestId !== requestRef.current) return;
      const ticketSnapshot = options.tickets ? await options.tickets.getById(current.ticketId) : undefined;
      const [deviceResult, projectResult] = options.mdm
        ? await Promise.allSettled([options.mdm.getDeviceById(current.oldDeviceId), options.mdm.getProjectById(current.projectId)])
        : [];
      if (requestId !== requestRef.current) return;
      const terminalEvent = eventPage.items
        .filter((event) => event.eventType === "VendorRejected" || event.eventType === "Cancelled" || event.eventType === "Closed")
        .sort((left, right) => right.occurredAt.localeCompare(left.occurredAt) || right.id - left.id)[0];
      const reopenTargets = getAllowedReopenTargets(
        current.status,
        current.outcomeType,
        terminalEvent?.statusBefore,
      );
      setRmaCase(current); setTimeline(eventPage.items); setAttachments(files); setTicket(ticketSnapshot);
      setDevice(deviceResult?.status === "fulfilled" ? deviceResult.value : undefined);
      setProject(projectResult?.status === "fulfilled" ? projectResult.value : undefined);
      setActions(keys.filter((key) => decisions[actionCatalog[key].permission]).map((key) => ({
        key,
        ...actionCatalog[key],
        ...(key === "reopen" && reopenTargets.length > 0 ? { reopenTargets } : {}),
        ...(key === "reopen" && reopenTargets.length === 0
          ? { disabledReason: "Không xác định được trạng thái có thể mở lại từ lịch sử RMA." }
          : {}),
      })));
      setState("ready");
      void loadCommunication(current);
    } catch (caught) {
      if (requestId !== requestRef.current) return;
      setError(toSupportDataAccessMessage(caught, "Không thể tải hồ sơ RMA.", "RMA")); setState("error");
    }
  }, [actor, loadCommunication, options.attachments, options.authorization, options.caseService, options.events, options.mdm, options.rmaCaseId, options.tickets]);

  React.useEffect(() => { void load(); return () => { requestRef.current += 1; }; }, [load]);

  const setDialogDraft = React.useCallback((key: string, value: unknown): void => {
    setDialogDrafts((current) => ({ ...current, [key]: value }));
  }, []);

  const loadEvidence = React.useCallback(async (): Promise<void> => {
    if (!rmaCase) return;
    setSelectedEvidenceKeys([]);
    const candidates = await options.communication.listEvidenceCandidates({
      rmaCaseId: rmaCase.id, ticketId: rmaCase.ticketId, actorEmail: actor.email,
    });
    setEvidenceCandidates(candidates);
  }, [actor, options.communication, rmaCase]);

  const toggleEvidence = React.useCallback((referenceKey: string): void => {
    setSelectedEvidenceKeys((current) => current.indexOf(referenceKey) >= 0
      ? current.filter((key) => key !== referenceKey)
      : current.concat(referenceKey));
  }, []);

  const mutate = React.useCallback(async (key: string, action: () => Promise<IRmaCase>): Promise<boolean> => {
    if (mutationKey) return false;
    setMutationKey(key); setError(undefined);
    try {
      const updated = await action();
      setRmaCase(updated);
      // The committed Case is authoritative enough to close the dialog. Refresh the
      // timeline, permissions and related snapshots without extending the button wait.
      void load();
      return true;
    } catch (caught) {
      const message = toSupportDataAccessMessage(caught, "Không thể cập nhật hồ sơ RMA.", "RMA");
      // Reload the authoritative state so a failed external step exposes the
      // retryable consistency state without requiring a second manual reload.
      await load();
      setError(message);
      return false;
    } finally {
      setMutationKey(undefined);
    }
  }, [load, mutationKey]);

  const submitAction = React.useCallback(async (submission: IRmaActionSubmission): Promise<boolean> => {
    if (!rmaCase) return false;
    const base = {
      actor,
      rmaCaseId: rmaCase.id,
      expectedVersion: rmaCase.version,
      operationKey: submission.operationKey,
      occurredAt: submission.occurredAt,
      reason: submission.reason,
      communicationReferenceKeys: submission.communicationReferenceKeys,
    };
    return mutate(submission.key, async (): Promise<IRmaCase> => {
      switch (submission.key) {
        case "submit": return options.workflow.submitToVendor(base);
        case "processing": return options.workflow.startVendorProcessing(base);
        case "receiveGood": return options.workflow.receiveGoodDevice({
          ...base,
          outcomeType: submission.outcomeType || "Repair",
          newSerialCandidate: submission.newSerialCandidate,
        });
        case "install": return options.replacement.finalize(base);
        case "completeRepair": return options.workflow.completeRepair(base);
        case "receiveDefective": return options.workflow.receiveDefectiveDevice(base);
        case "returnDefective": return options.workflow.returnDefectiveDevice(base);
        case "reject": return options.workflow.rejectByVendor(base);
        case "cancel": return options.workflow.cancel(base);
        case "reopen": {
          if (!submission.targetStatus) throw new Error("Vui lòng chọn trạng thái sau khi mở lại RMA.");
          return options.workflow.reopen({ ...base, targetStatus: submission.targetStatus });
        }
        case "correct": return options.workflow.correct({
          actor,
          rmaCaseId: rmaCase.id,
          expectedVersion: rmaCase.version,
          operationKey: base.operationKey,
          reason: submission.reason || "",
          patch: submission.patch || {},
          communicationReferenceKeys: submission.communicationReferenceKeys,
        });
        default: throw new Error("Thao tác RMA không được hỗ trợ.");
      }
    });
  }, [actor, mutate, options.replacement, options.workflow, rmaCase]);

  const canReconcile = Boolean(
    rmaCase
      && rmaCase.consistencyState !== "Consistent"
      && rmaCase.pendingOperationKey
      && rmaCase.status === "GoodDeviceReceived"
      && rmaCase.outcomeType === "Replacement",
  );

  const reconcilePending = React.useCallback(async (): Promise<boolean> => {
    if (!rmaCase || !canReconcile || !rmaCase.pendingOperationKey) return false;
    return mutate("reconcile", () => options.replacement.finalize({
      actor,
      rmaCaseId: rmaCase.id,
      expectedVersion: rmaCase.version,
      operationKey: rmaCase.pendingOperationKey as string,
      occurredAt: new Date().toISOString(),
    }));
  }, [actor, canReconcile, mutate, options.replacement, rmaCase]);

  return {
    state, error, rmaCase, ticket, device, project, timeline, attachments, actions,
    operationWarnings: (options.getOperationWarnings?.(options.rmaCaseId) || []).map(rmaOperationWarningMessage),
    consistencyAlert: rmaCase && rmaCase.consistencyState !== "Consistent"
      ? { state: rmaCase.consistencyState, operationKey: rmaCase.pendingOperationKey, errorCode: rmaCase.lastErrorCode }
      : undefined,
    mutationKey, dialogDrafts, setDialogDraft, mutate, submitAction, reload: load,
    canReconcile, reconcilePending,
    communicationState, communicationSummary,
    retryCommunication: () => rmaCase ? loadCommunication(rmaCase) : Promise.resolve(),
    evidenceCandidates, selectedEvidenceKeys, loadEvidence, toggleEvidence,
  };
};
