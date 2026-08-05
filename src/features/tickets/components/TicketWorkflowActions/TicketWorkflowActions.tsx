import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import type { TicketStatus } from "@features/supportCore";

import type { ITicket } from "../../models/ITicket";
import type {
  ITicketAssetOption,
  ITicketCategoryOption,
  ITicketTriageOption,
  ITicketTriageSelection,
} from "../../models/ITicketTriage";
import { TicketActionPanel, type TicketActionType } from "../TicketActionPanel/TicketActionPanel";
import styles from "./TicketWorkflowActions.module.scss";

export interface ITicketWorkflowActionsProps {
  ticket: ITicket;
  availableStatuses: readonly TicketStatus[];
  triageOptions?: readonly ITicketTriageOption[];
  categoryOptions?: readonly ITicketCategoryOption[];
  assetOptions?: readonly ITicketAssetOption[];
  isExecuting?: boolean;
  onTriage?(selection: ITicketTriageSelection): Promise<void> | void;
  onAssign?(assigneeEmail: string): Promise<void> | void;
  onChangeStatus?(status: TicketStatus): Promise<void> | void;
  onResolve?(resolutionSummary: string): Promise<void> | void;
  onClose?(closureEvidence: string): Promise<void> | void;
}

export const TicketWorkflowActions: React.FC<ITicketWorkflowActionsProps> = ({
  ticket,
  availableStatuses,
  triageOptions = [],
  categoryOptions = [],
  assetOptions = [],
  isExecuting,
  onTriage,
  onAssign,
  onChangeStatus,
  onResolve,
  onClose,
}) => {
  const [activeAction, setActiveAction] = React.useState<TicketActionType | undefined>();

  return (
    <section className={styles.actions} aria-label="Thao tác phiếu yêu cầu">
      <h2>Thao tác nhanh</h2>
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", margin: "12px 0 20px" }}>
        {onTriage && (
          <ActionButton
            disabled={isExecuting}
            iconName="Tag"
            label="Phân loại Ticket"
            onClick={() => setActiveAction("triage")}
            variant="full"
          />
        )}
        {onAssign && (
          <ActionButton
            disabled={isExecuting}
            iconName="Contact"
            label="Phân công chuyên viên"
            onClick={() => setActiveAction("assign")}
            variant="full"
          />
        )}
        {onChangeStatus && availableStatuses.length > 0 && (
          <ActionButton
            disabled={isExecuting}
            iconName="Sync"
            label="Đổi trạng thái"
            onClick={() => setActiveAction("status")}
            variant="full"
          />
        )}
        {onResolve && (
          <ActionButton
            disabled={isExecuting}
            iconName="Completed"
            label="Hoàn tất xử lý"
            onClick={() => setActiveAction("resolve")}
            variant="full"
          />
        )}
        {onClose && (
          <ActionButton
            disabled={isExecuting}
            iconName="Lock"
            label="Đóng phiếu"
            onClick={() => setActiveAction("close")}
            variant="full"
          />
        )}
      </div>

      <TicketActionPanel
        assetOptions={assetOptions}
        categoryOptions={categoryOptions}
        initialAction={activeAction}
        isOpen={Boolean(activeAction)}
        onAssign={onAssign ? (_: number | string, assigneeEmail: string) => onAssign(assigneeEmail) : undefined}
        onClose={() => setActiveAction(undefined)}
        onCloseTicket={onClose ? (_: number | string, closureEvidence: string) => onClose(closureEvidence) : undefined}
        onChangeStatus={onChangeStatus ? (_: number | string, status: TicketStatus) => onChangeStatus(status) : undefined}
        onResolve={onResolve ? (_: number | string, summary: string) => onResolve(summary) : undefined}
        onTriage={onTriage ? (_: number | string, selection: ITicketTriageSelection) => onTriage(selection) : undefined}
        ticket={ticket}
        triageOptions={triageOptions}
      />
    </section>
  );
};
