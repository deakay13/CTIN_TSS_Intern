import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import type { TicketActionType } from "./TicketActionPanel";
import { getTicketStatusActionLabel, type TicketStatusAction } from "./TicketStatusAction";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface ITicketActionMenuProps {
  isNewStatus: boolean;
  isAssigned: boolean;
  canTriage: boolean;
  canAssign: boolean;
  canCombineAssignmentAndScope?: boolean;
  statusAction?: TicketStatusAction;
  isStatusSubmitting?: boolean;
  canResolve: boolean;
  canClose: boolean;
  canApprove: boolean;
  canEscalate: boolean;
  canReject: boolean;
  canReopen: boolean;
  canCancel: boolean;
  canWorklog: boolean;
  canUpdateResolutionContent: boolean;
  canMilestone: boolean;
  canCorrectScope: boolean;
  canEditMetadata?: boolean;
  onSelectAction(action: TicketActionType): void;
  onRunStatusAction(action: TicketStatusAction): void;
}

export const TicketActionMenu: React.FC<ITicketActionMenuProps> = ({
  isNewStatus,
  isAssigned,
  canTriage,
  canAssign,
  canCombineAssignmentAndScope = false,
  statusAction,
  isStatusSubmitting = false,
  canResolve,
  canClose,
  canApprove,
  canEscalate,
  canReject,
  canReopen,
  canCancel,
  canWorklog,
  canUpdateResolutionContent,
  canMilestone,
  canCorrectScope,
  canEditMetadata,
  onSelectAction,
  onRunStatusAction,
}) => (
  <div className={styles.actionGrid}>
    {canTriage && (
      <ActionButton
        iconName="Tag"
        label={isNewStatus ? "Phân loại phiếu" : "Điều chỉnh phân loại"}
        onClick={() => onSelectAction("triage")}
        variant="full"
      />
    )}

    {canAssign && (
      <div title={isNewStatus ? "Cần hoàn tất phân loại phiếu trước khi phân công." : undefined}>
        <ActionButton
          aria-disabled={isNewStatus}
          disabled={isNewStatus}
          iconName="Contact"
          label={canCombineAssignmentAndScope
            ? "Cập nhật thông tin"
            : isAssigned ? "Cập nhật phân bổ" : "Phân công và thực hiện"}
          onClick={() => {
            if (!isNewStatus) onSelectAction("assign");
          }}
          variant={isNewStatus ? "ghost" : "full"}
        />
      </div>
    )}

    {statusAction && (
      <ActionButton
        disabled={isStatusSubmitting}
        iconName="Sync"
        label={isStatusSubmitting ? "Đang xử lý..." : getTicketStatusActionLabel(statusAction)}
        loading={isStatusSubmitting}
        onClick={() => onRunStatusAction(statusAction)}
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

    {canApprove && <ActionButton iconName="Completed" label="Phê duyệt đóng phiếu" onClick={() => onSelectAction("approve")} variant="full" />}
    {canEscalate && <ActionButton iconName="ChevronUp" label="Chuyển cấp" onClick={() => onSelectAction("escalate")} variant="full" />}
    {canReject && <ActionButton iconName="Error" label="Từ chối phê duyệt" onClick={() => onSelectAction("reject")} variant="ghost" />}
    {canReopen && <ActionButton iconName="Revise" label="Mở lại phiếu" onClick={() => onSelectAction("reopen")} variant="full" />}
    {canCancel && <ActionButton iconName="Cancel" label="Hủy phiếu" onClick={() => onSelectAction("cancel")} variant="ghost" />}
    {canWorklog && <ActionButton iconName="AddNotes" label="Ghi nhật ký xử lý" onClick={() => onSelectAction("worklog")} variant="full" />}
    {canUpdateResolutionContent && <ActionButton iconName="EditNote" label="Cập nhật nội dung xử lý" onClick={() => onSelectAction("resolutionContent")} variant="full" />}
    {canMilestone && <ActionButton iconName="Clock" label="Ghi nhận mốc SLA" onClick={() => onSelectAction("milestone")} variant="full" />}
    {canCorrectScope && !canCombineAssignmentAndScope && <ActionButton iconName="Edit" label="Hiệu chỉnh phạm vi" onClick={() => onSelectAction("correctScope")} variant="full" />}
    {canEditMetadata && <ActionButton iconName="Edit" label="Chỉnh sửa thông tin phiếu" onClick={() => onSelectAction("editMetadata")} variant="full" />}
  </div>
);
