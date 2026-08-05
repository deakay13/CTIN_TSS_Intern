import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import type { TicketActionType } from "./TicketActionPanel";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketActionMenuProps {
  isNewStatus: boolean;
  isAssigned: boolean;
  canTriage: boolean;
  canAssign: boolean;
  canChangeStatus: boolean;
  canResolve: boolean;
  canClose: boolean;
  onSelectAction(action: TicketActionType): void;
}

export const TicketActionMenu: React.FC<ITicketActionMenuProps> = ({
  isNewStatus,
  isAssigned,
  canTriage,
  canAssign,
  canChangeStatus,
  canResolve,
  canClose,
  onSelectAction,
}) => (
  <div className={styles.actionGrid}>
    {canTriage && (
      <ActionButton
        iconName="Tag"
        label={isNewStatus ? "Phân loại Ticket" : "Chỉnh lại phân loại"}
        onClick={() => onSelectAction("triage")}
        variant="full"
      />
    )}

    {canAssign && (
      <div title={isNewStatus ? "Cần hoàn tất phân loại Ticket trước khi phân công." : undefined}>
        <ActionButton
          aria-disabled={isNewStatus}
          disabled={isNewStatus}
          iconName="Contact"
          label={isAssigned ? "Phân công lại / Cập nhật" : "Phân công chuyên viên"}
          onClick={() => {
            if (!isNewStatus) onSelectAction("assign");
          }}
          variant={isNewStatus ? "ghost" : "full"}
        />
      </div>
    )}

    {canChangeStatus && (
      <ActionButton
        iconName="Sync"
        label="Cập nhật trạng thái"
        onClick={() => onSelectAction("status")}
        variant="full"
      />
    )}

    {canResolve && (
      <ActionButton
        iconName="CheckMark"
        label="Hoàn tất xử lý"
        onClick={() => onSelectAction("resolve")}
        variant="full"
      />
    )}

    {canClose && (
      <ActionButton
        iconName="Lock"
        label="Đóng phiếu yêu cầu"
        onClick={() => onSelectAction("close")}
        variant="full"
      />
    )}
  </div>
);
