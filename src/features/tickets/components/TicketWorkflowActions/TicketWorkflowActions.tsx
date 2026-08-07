import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import type { TktStatus } from "../../contracts/ITicketContracts";
import type { ITicketClosureFormGateway } from "../../contracts/ITicketDependencyGateways";
import type { TicketManualMilestone } from "../TicketActionPanel/TicketMilestoneForm";

import type { ITicket } from "../../models/ITicket";
import type {
  ITicketAssetOption,
  ITicketCategoryOption,
  ITicketTriageOption,
  ITicketTriageSelection,
} from "../../models/ITicketTriage";
import type { ITriageFormValues } from "../../viewmodels/useTicketTriageVM";
import type { IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import { TicketActionPanel, type TicketActionType } from "../TicketActionPanel/TicketActionPanel";
import styles from "./TicketWorkflowActions.module.scss";

export interface ITicketWorkflowActionsProps {
  ticket: ITicket;
  availableStatuses: readonly TktStatus[];
  triageOptions?: readonly ITicketTriageOption[];
  categoryOptions?: readonly ITicketCategoryOption[];
  assetOptions?: readonly ITicketAssetOption[];
  capabilities?: Readonly<Record<string, boolean>>;
  isExecuting?: boolean;
  onTriage?(selection: ITicketTriageSelection): Promise<void> | void;
  onSubmitTriage?(values: ITriageFormValues, expectedVersion?: string): Promise<void> | void;
  onAssign?(assigneeEmail: string): Promise<void> | void;
  onSubmitAssignment?(values: IAssignmentFormValues, expectedVersion?: string): Promise<void> | void;
  onChangeStatus?(status: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string): Promise<void> | void;
  onResolve?(resolutionSummary: string, rootCauseCode?: string, expectedVersion?: string, closureFormResponseId?: number): Promise<void> | void;
  onClose?(closureEvidence: string, expectedVersion?: string): Promise<void> | void;
  onApprove?(note?: string, expectedVersion?: string): Promise<void> | void;
  onReject?(reason: string, expectedVersion?: string): Promise<void> | void;
  onReopen?(reason: string, expectedVersion?: string): Promise<void> | void;
  onCancel?(reason: string, expectedVersion?: string): Promise<void> | void;
  onWorklog?(content: string, durationMinutes: number, expectedVersion?: string): Promise<void> | void;
  onMilestone?(milestone: TicketManualMilestone, expectedVersion?: string): Promise<void> | void;
  closureFormGateway?: ITicketClosureFormGateway;
}

export const TicketWorkflowActions: React.FC<ITicketWorkflowActionsProps> = ({
  ticket,
  availableStatuses,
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
  onClose,
  onApprove,
  onReject,
  onReopen,
  onCancel,
  onWorklog,
  onMilestone,
  closureFormGateway,
}) => {
  const [activeAction, setActiveAction] = React.useState<TicketActionType | undefined>();
  const can = (name: string, fallback: boolean): boolean => capabilities ? Boolean(capabilities[name]) : fallback;

  return (
    <section className={styles.actions} aria-label="Thao tác phiếu yêu cầu">
      <h2>Thao tác nhanh</h2>
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", margin: "12px 0 20px" }}>
        {(onTriage || onSubmitTriage) && can("canTriage", can("canAssign", true)) && (
          <ActionButton
            disabled={isExecuting}
            iconName="Tag"
            label="Phân loại Ticket"
            onClick={() => setActiveAction("triage")}
            variant="full"
          />
        )}
        {(onAssign || onSubmitAssignment) && can("canAssign", true) && (
          <ActionButton
            disabled={isExecuting}
            iconName="Contact"
            label="Phân công chuyên viên"
            onClick={() => setActiveAction("assign")}
            variant="full"
          />
        )}
        {onChangeStatus && availableStatuses.length > 0 && (can("canWork", true) || can("canWait", true)) && (
          <ActionButton
            disabled={isExecuting}
            iconName="Sync"
            label="Đổi trạng thái"
            onClick={() => setActiveAction("status")}
            variant="full"
          />
        )}
        {onResolve && can("canResolve", true) && (
          <ActionButton
            disabled={isExecuting}
            iconName="Completed"
            label="Hoàn tất xử lý"
            onClick={() => setActiveAction("resolve")}
            variant="full"
          />
        )}
        {onClose && can("canClose", true) && (
          <ActionButton
            disabled={isExecuting}
            iconName="Lock"
            label="Đóng phiếu"
            onClick={() => setActiveAction("close")}
            variant="full"
          />
        )}
        {onApprove && can("canApprove", false) && (
          <ActionButton disabled={isExecuting} iconName="Completed" label="Phê duyệt đóng phiếu" onClick={() => setActiveAction("approve")} variant="full" />
        )}
        {onReject && can("canReject", false) && (
          <ActionButton disabled={isExecuting} iconName="Error" label="Từ chối phê duyệt" onClick={() => setActiveAction("reject")} variant="ghost" />
        )}
        {onReopen && can("canReopen", false) && (
          <ActionButton disabled={isExecuting} iconName="Revise" label="Mở lại Ticket" onClick={() => setActiveAction("reopen")} variant="full" />
        )}
        {onCancel && can("canCancel", false) && (
          <ActionButton disabled={isExecuting} iconName="Cancel" label="Hủy Ticket" onClick={() => setActiveAction("cancel")} variant="ghost" />
        )}
        {onWorklog && can("canWorklog", false) && (
          <ActionButton disabled={isExecuting} iconName="AddNotes" label="Ghi worklog" onClick={() => setActiveAction("worklog")} variant="full" />
        )}
        {onMilestone && can("canMilestone", false) && (
          <ActionButton disabled={isExecuting} iconName="Completed" label="Ghi nhận milestone SLA" onClick={() => setActiveAction("milestone")} variant="full" />
        )}
      </div>

      <TicketActionPanel
        assetOptions={assetOptions}
        categoryOptions={categoryOptions}
        canAssign={can("canAssign", true)}
        canChangeStatus={can("canWork", true) || can("canWait", true)}
        canClose={can("canClose", true)}
        canApprove={can("canApprove", false)}
        canReject={can("canReject", false)}
        canReopen={can("canReopen", false)}
        canCancel={can("canCancel", false)}
        canWorklog={can("canWorklog", false)}
        canMilestone={can("canMilestone", false)}
        canResolve={can("canResolve", true)}
        canTriage={can("canTriage", can("canAssign", true))}
        initialAction={activeAction}
        isOpen={Boolean(activeAction)}
        onAssign={onAssign ? (_: number | string, assigneeEmail: string) => onAssign(assigneeEmail) : undefined}
        onClose={() => setActiveAction(undefined)}
        onCloseTicket={onClose ? (_: number | string, closureEvidence: string, expectedVersion?: string) => onClose(closureEvidence, expectedVersion) : undefined}
        onApprove={onApprove ? (_: number | string, note?: string, expectedVersion?: string) => onApprove(note, expectedVersion) : undefined}
        onReject={onReject ? (_: number | string, reason: string, expectedVersion?: string) => onReject(reason, expectedVersion) : undefined}
        onReopen={onReopen ? (_: number | string, reason: string, expectedVersion?: string) => onReopen(reason, expectedVersion) : undefined}
        onCancel={onCancel ? (_: number | string, reason: string, expectedVersion?: string) => onCancel(reason, expectedVersion) : undefined}
        onWorklog={onWorklog ? (_: number | string, content: string, durationMinutes: number, expectedVersion?: string) => onWorklog(content, durationMinutes, expectedVersion) : undefined}
        onMilestone={onMilestone ? (_: number | string, milestone: TicketManualMilestone, expectedVersion?: string) => onMilestone(milestone, expectedVersion) : undefined}
        onChangeStatus={onChangeStatus ? (_: number | string, status: TktStatus, note?: string, waitingReason?: string, expectedVersion?: string) => onChangeStatus(status, note, waitingReason, expectedVersion) : undefined}
        onResolve={onResolve ? (_: number | string, summary: string, rootCauseCode?: string, expectedVersion?: string, closureFormResponseId?: number) => onResolve(summary, rootCauseCode, expectedVersion, closureFormResponseId) : undefined}
        closureFormGateway={closureFormGateway}
        onTriage={onTriage ? (_: number | string, selection: ITicketTriageSelection) => onTriage(selection) : undefined}
        onSubmitTriage={onSubmitTriage ? (_: number | string, values: ITriageFormValues, expectedVersion?: string) => onSubmitTriage(values, expectedVersion) : undefined}
        onSubmitAssignment={onSubmitAssignment ? (_: number | string, values: IAssignmentFormValues, expectedVersion?: string) => onSubmitAssignment(values, expectedVersion) : undefined}
        ticket={ticket}
        triageOptions={triageOptions}
      />
    </section>
  );
};
