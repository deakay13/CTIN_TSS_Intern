import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { InlineAlert } from "@core/ui/InlineAlert";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import type { ITicketResolutionContent, ITicketWorklogInput, TktStatus } from "../../contracts/ITicketContracts";
import type { ITicketWorkflowFormGateway } from "../../contracts/ITicketDependencyGateways";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import type { TicketManualMilestone } from "../TicketActionPanel/TicketMilestoneForm";
import type { ITicketScopeCorrectionValues } from "../TicketActionPanel/TicketScopeCorrectionForm";
import type { IUpdateTicketMetadataValues } from "../TicketActionPanel/TicketMetadataEditForm";

import type { ITicket } from "../../models/ITicket";
import type {
  ITicketAssetOption,
  ITicketCategoryOption,
  ITicketTriageOption,
  ITicketTriageSelection,
} from "../../models/ITicketTriage";
import type { ITriageFormValues } from "../../viewmodels/useTicketTriageVM";
import type { IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import { TicketActionPanel, type ITicketAssignmentSubmissionResult, type TicketActionType } from "../TicketActionPanel/TicketActionPanel";
import { getTicketStatusAction, getTicketStatusActionLabel, type TicketStatusAction } from "../TicketActionPanel/TicketStatusAction";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import styles from "../../styles/TicketWorkflowActions.module.scss";

export interface ITicketWorkflowActionsProps {
  ticket: ITicket;
  availableStatuses: readonly TktStatus[];
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  triageOptions?: readonly ITicketTriageOption[];
  categoryOptions?: readonly ITicketCategoryOption[];
  assetOptions?: readonly ITicketAssetOption[];
  capabilities?: Readonly<Record<string, boolean>>;
  isExecuting?: boolean;
  onTriage?(selection: ITicketTriageSelection): Promise<void> | void;
  onSubmitTriage?(values: ITriageFormValues, expectedVersion?: string): Promise<void> | void;
  onAssign?(assigneeEmail: string): Promise<void> | void;
  onSubmitAssignment?(values: IAssignmentFormValues, expectedVersion?: string): Promise<ITicketAssignmentSubmissionResult | string | void> | ITicketAssignmentSubmissionResult | string | void;
  onChangeStatus?(status: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string): Promise<void> | void;
  onResolve?(content: ITicketResolutionContent, expectedVersion?: string, closureFormResponseId?: number): Promise<void> | void;
  onUpdateResolutionContent?(content: ITicketResolutionContent, expectedVersion?: string): Promise<void> | void;
  onClose?(closureNote: string, content: ITicketResolutionContent, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onApprove?(note?: string, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onReject?(reason: string, expectedVersion?: string): Promise<void> | void;
  onReopen?(reason: string, expectedVersion?: string): Promise<void> | void;
  onCancel?(reason: string, expectedVersion?: string): Promise<void> | void;
  onEscalate?(reason: string, expectedVersion?: string, formResponseId?: number): Promise<void> | void;
  onWorklog?(input: ITicketWorklogInput, expectedVersion?: string): Promise<string | void> | string | void;
  onCorrectWorklog?(sourceActivityId: number, input: ITicketWorklogInput, reason: string): Promise<string | void> | string | void;
  onRetryWorklogAttachments?(activityId: number, attachments: readonly import("../../contracts/ITicketContracts").IWorklogAttachmentInput[]): Promise<string | void> | string | void;
  onMilestone?(milestone: TicketManualMilestone, expectedVersion?: string): Promise<void> | void;
  onCorrectScope?(values: ITicketScopeCorrectionValues, expectedVersion?: string): Promise<void> | void;
  onUpdateMetadata?(values: IUpdateTicketMetadataValues, expectedVersion?: string): Promise<void> | void;
  closureFormGateway?: ITicketWorkflowFormGateway;
  extraActions?: React.ReactNode;
}

export const TicketWorkflowActions: React.FC<ITicketWorkflowActionsProps> = ({
  ticket,
  catalogAdapter,
  routingAdapter,
  triageOptions = [],
  categoryOptions = [],
  assetOptions = [],
  capabilities,
  isExecuting,
  onTriage,
  onSubmitTriage,
  onAssign,
  onSubmitAssignment,
  onChangeStatus,
  onResolve,
  onUpdateResolutionContent,
  onClose,
  onApprove,
  onReject,
  onReopen,
  onCancel,
  onEscalate,
  onWorklog,
  onMilestone,
  onCorrectScope,
  onUpdateMetadata,
  closureFormGateway,
  extraActions,
}) => {
  const isMobile = useIsMobile(768);
  const [activeAction, setActiveAction] = React.useState<TicketActionType | undefined>();
  const [statusError, setStatusError] = React.useState<string | undefined>();
  const [isRunningStatus, setIsRunningStatus] = React.useState(false);
  const statusSubmissionRef = React.useRef(false);
  // A direct consumer that did not receive the canonical capability snapshot
  // must not gain a mutation action merely because it supplied a handler.
  const can = (name: string): boolean => Boolean(capabilities?.[name]);
  const statusAction = getTicketStatusAction(ticket, capabilities, Boolean(onChangeStatus));
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "tickets:detail:" + ticket.id + ":worklog",
      label: "Ghi nhật ký xử lý",
      iconName: "AddNotes",
      intent: "primary",
      visible: Boolean(onWorklog && can("canWorklog")),
      disabled: Boolean(isExecuting),
      onInvoke: () => setActiveAction("worklog"),
      ariaLabel: "Mở form ghi nhật ký xử lý",
    },
  ], [capabilities, isExecuting, onWorklog, ticket.id]);
  useRegisterMobileActions("tickets:detail:" + ticket.id, mobileActions);

  const runStatusAction = async (action: TicketStatusAction): Promise<void> => {
    if (action === "wait") {
      setStatusError(undefined);
      setActiveAction("status");
      return;
    }
    if (!onChangeStatus || statusSubmissionRef.current) return;
    statusSubmissionRef.current = true;
    setIsRunningStatus(true);
    setStatusError(undefined);
    try {
      await onChangeStatus("InProgress", undefined, undefined, ticket.version);
    } catch (error) {
      setStatusError(toTicketUserMessage(error, "Không thể cập nhật trạng thái phiếu yêu cầu."));
    } finally {
      statusSubmissionRef.current = false;
      setIsRunningStatus(false);
    }
  };

  const hasVisibleActionButtons = Boolean(
    ((onTriage || onSubmitTriage) && can("canTriage")) ||
    ((onAssign || onSubmitAssignment) && can("canAssign")) ||
    statusAction ||
    (onResolve && can("canResolve")) ||
    (onClose && can("canClose")) ||
    (onApprove && can("canApprove")) ||
    (onReject && can("canReject")) ||
    (onReopen && can("canReopen")) ||
    (onCancel && can("canCancel")) ||
    (onEscalate && can("canEscalate")) ||
    (onWorklog && can("canWorklog") && !isMobile) ||
    (onUpdateResolutionContent && can("canUpdateResolutionContent")) ||
    (onMilestone && can("canMilestone")) ||
    (onUpdateMetadata && (ticket.status === "New" || (ticket.status as string) === "Triage" || ticket.status === "Triaged" || ticket.status === "Assigned")) ||
    (onCorrectScope && can("canCorrectScope") && ticket.status !== "New" && (ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope")) ||
    extraActions
  );

  if (!hasVisibleActionButtons && !statusError && !activeAction) {
    return null;
  }

  return (
    <>
      {(hasVisibleActionButtons || statusError) && (
        <section className={styles.actions} aria-label="Thao tác phiếu yêu cầu">
          {hasVisibleActionButtons && <h3>Thao tác nhanh</h3>}
          {statusError && <InlineAlert type="error" message={statusError} />}
          {hasVisibleActionButtons && (
            <div className={styles.buttonGroup}>
              {(onTriage || onSubmitTriage) && can("canTriage") && (
          <ActionButton
            disabled={isExecuting}
            iconName="Tag"
            label={ticket.status === "New" ? "Phân loại phiếu" : "Điều chỉnh phân loại"}
            onClick={() => setActiveAction("triage")}
            variant="full"
          />
        )}
        {(onAssign || onSubmitAssignment) && can("canAssign") && (
          <ActionButton
            disabled={isExecuting}
            iconName="Contact"
            label={ticket.assigneeEmail ? "Cập nhật phân bổ" : "Phân công và thực hiện"}
            onClick={() => setActiveAction("assign")}
            variant="full"
          />
        )}
        {statusAction && (
          <ActionButton
            disabled={isExecuting || isRunningStatus}
            iconName="Sync"
            label={isRunningStatus ? "Đang xử lý..." : getTicketStatusActionLabel(statusAction)}
            loading={isRunningStatus}
            onClick={() => void runStatusAction(statusAction)}
            variant="full"
          />
        )}
        {onResolve && can("canResolve") && (
          <ActionButton
            disabled={isExecuting}
            iconName="Completed"
            label="Hoàn tất xử lý"
            onClick={() => setActiveAction("resolve")}
            variant="full"
          />
        )}
        {onClose && can("canClose") && (
          <ActionButton
            disabled={isExecuting}
            iconName="Lock"
            label="Đóng phiếu"
            onClick={() => setActiveAction("close")}
            variant="full"
          />
        )}
        {onApprove && can("canApprove") && (
          <ActionButton disabled={isExecuting} iconName="Completed" label="Phê duyệt đóng phiếu" onClick={() => setActiveAction("approve")} variant="full" />
        )}
        {onReject && can("canReject") && (
          <ActionButton disabled={isExecuting} iconName="Error" label="Từ chối phê duyệt" onClick={() => setActiveAction("reject")} variant="ghost" />
        )}
        {onReopen && can("canReopen") && (
          <ActionButton disabled={isExecuting} iconName="Revise" label="Mở lại phiếu" onClick={() => setActiveAction("reopen")} variant="full" />
        )}
        {onCancel && can("canCancel") && (
          <ActionButton disabled={isExecuting} iconName="Cancel" label="Hủy phiếu" onClick={() => setActiveAction("cancel")} variant="ghost" />
        )}
        {onEscalate && can("canEscalate") && (
          <ActionButton disabled={isExecuting} iconName="ChevronUp" label="Chuyển cấp" onClick={() => setActiveAction("escalate")} variant="full" />
        )}
        {onWorklog && can("canWorklog") && !isMobile && (
          <ActionButton disabled={isExecuting} iconName="AddNotes" label="Ghi nhật ký xử lý" onClick={() => setActiveAction("worklog")} variant="full" />
        )}
        {onUpdateResolutionContent && can("canUpdateResolutionContent") && (
          <ActionButton disabled={isExecuting} iconName="EditNote" label="Cập nhật nội dung xử lý" onClick={() => setActiveAction("resolutionContent")} variant="full" />
        )}
        {onMilestone && can("canMilestone") && (
          <ActionButton disabled={isExecuting} iconName="Completed" label="Ghi nhận mốc SLA" onClick={() => setActiveAction("milestone")} variant="full" />
        )}
        {onUpdateMetadata && (ticket.status === "New" || (ticket.status as string) === "Triage" || ticket.status === "Triaged" || ticket.status === "Assigned") && (
          <ActionButton disabled={isExecuting} iconName="Edit" label="Chỉnh sửa thông tin phiếu" onClick={() => setActiveAction("editMetadata")} variant="full" />
        )}
        {onCorrectScope && can("canCorrectScope") && ticket.status !== "New" && (ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope") && (
          <ActionButton disabled={isExecuting} iconName="Edit" label="Hiệu chỉnh phạm vi" onClick={() => setActiveAction("correctScope")} variant="full" />
        )}
        {extraActions}
      </div>
    )}
  </section>
)}

  <TicketActionPanel
    assetOptions={assetOptions}
    catalogAdapter={catalogAdapter}
    routingAdapter={routingAdapter}
    capabilities={capabilities}
    categoryOptions={categoryOptions}
    canAssign={can("canAssign")}
    canChangeStatus={can("canWork") || can("canWait")}
    canClose={can("canClose")}
    canApprove={can("canApprove")}
    canReject={can("canReject")}
    canReopen={can("canReopen")}
    canCancel={can("canCancel")}
    canWorklog={can("canWorklog")}
    canMilestone={can("canMilestone")}
    canResolve={can("canResolve")}
    canTriage={can("canTriage")}
    canCorrectScope={can("canCorrectScope")}
    initialAction={activeAction}
    isOpen={Boolean(activeAction)}
    onAssign={onAssign ? (_: number | string, assigneeEmail: string) => onAssign(assigneeEmail) : undefined}
    onClose={() => setActiveAction(undefined)}
    onCloseTicket={onClose ? (_: number | string, closureNote: string, content: ITicketResolutionContent, expectedVersion?: string, formResponseId?: number) => onClose(closureNote, content, expectedVersion, formResponseId) : undefined}
    onApprove={onApprove ? (_: number | string, note?: string, expectedVersion?: string, formResponseId?: number) => onApprove(note, expectedVersion, formResponseId) : undefined}
    onReject={onReject ? (_: number | string, reason: string, expectedVersion?: string) => onReject(reason, expectedVersion) : undefined}
    onReopen={onReopen ? (_: number | string, reason: string, expectedVersion?: string) => onReopen(reason, expectedVersion) : undefined}
    onCancel={onCancel ? (_: number | string, reason: string, expectedVersion?: string) => onCancel(reason, expectedVersion) : undefined}
    onEscalate={onEscalate ? (_: number | string, reason: string, expectedVersion?: string, formResponseId?: number) => onEscalate(reason, expectedVersion, formResponseId) : undefined}
    onWorklog={onWorklog ? (_: number | string, input: ITicketWorklogInput, expectedVersion?: string) => onWorklog(input, expectedVersion) : undefined}
    onMilestone={onMilestone ? (_: number | string, milestone: TicketManualMilestone, expectedVersion?: string) => onMilestone(milestone, expectedVersion) : undefined}
    onChangeStatus={onChangeStatus ? (_: number | string, status: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string) => onChangeStatus(status, note, waitingReason, expectedVersion) : undefined}
    onResolve={onResolve ? (_: number | string, content: ITicketResolutionContent, expectedVersion?: string, closureFormResponseId?: number) => onResolve(content, expectedVersion, closureFormResponseId) : undefined}
    onUpdateResolutionContent={onUpdateResolutionContent ? (_: number | string, content: ITicketResolutionContent, expectedVersion?: string) => onUpdateResolutionContent(content, expectedVersion) : undefined}
    closureFormGateway={closureFormGateway}
    onTriage={onTriage ? (_: number | string, selection: ITicketTriageSelection) => onTriage(selection) : undefined}
    onSubmitTriage={onSubmitTriage ? (_: number | string, values: ITriageFormValues, expectedVersion?: string) => onSubmitTriage(values, expectedVersion) : undefined}
    onSubmitAssignment={onSubmitAssignment ? (_: number | string, values: IAssignmentFormValues, expectedVersion?: string) => onSubmitAssignment(values, expectedVersion) : undefined}
    onCorrectScope={onCorrectScope ? (_: number | string, values: ITicketScopeCorrectionValues, expectedVersion?: string) => onCorrectScope(values, expectedVersion) : undefined}
    onUpdateMetadata={onUpdateMetadata ? (_: number | string, values: IUpdateTicketMetadataValues, expectedVersion?: string) => onUpdateMetadata(values, expectedVersion) : undefined}
    ticket={ticket}
    triageOptions={triageOptions}
  />
</>
);
};
