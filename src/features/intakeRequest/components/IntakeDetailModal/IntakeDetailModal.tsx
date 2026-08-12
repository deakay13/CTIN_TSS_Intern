import * as React from "react";
import ActionButton from "@core/ui/buttons/ActionButton";
import SidePanel from "@core/ui/SidePanel/SidePanel";
import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { useIntakeAccess } from "../IntakeAccessContext";
import { IntakeDetailInfo } from "./IntakeDetailInfo";
import styles from "./IntakeDetailModal.module.scss";

export interface IIntakeDetailModalProps {
  isOpen: boolean;
  onClose(): void;
  item?: IIntakeRequest;
  onCreateTicket?(item: IIntakeRequest): void;
  onOpenConvert?(item: IIntakeRequest): void;
  onOpenReject?(item: IIntakeRequest): void;
  onOpenEdit?(item: IIntakeRequest): void;
  onOpenReply?(item: IIntakeRequest): void;
  onAcknowledge?(id: number): void;
  isLoading?: boolean;
}

export const IntakeDetailModal: React.FC<IIntakeDetailModalProps> = ({
  isOpen,
  onClose,
  item,
  onCreateTicket,
  onOpenConvert,
  onOpenReject,
  onOpenEdit,
  onOpenReply,
  onAcknowledge,
}) => {
  const { access } = useIntakeAccess();

  if (!item) return null;

  const hasConvertBtn = access.can('intake.convert') && !!onCreateTicket && item.status !== "New" && item.status !== "Confirmed" && item.status !== "Rejected";
  const hasRejectBtn = access.can('intake.reject') && !!onOpenReject && item.status !== "New" && item.status !== "Confirmed" && item.status !== "Rejected" && item.status !== "Duplicate";
  const hasEditBtn = access.can('intake.review') && !!onOpenEdit && item.status === "InReview";
  const hasAcknowledgeBtn = access.can('intake.confirm') && item.status === "New" && !!onAcknowledge;
  const hasReplyBtn = !!onOpenReply && item.status === "Confirmed" && !item.isReplied;

  const hasAnyFooterAction = hasConvertBtn || hasRejectBtn || hasEditBtn || hasAcknowledgeBtn || hasReplyBtn;

  const footerActions = hasAnyFooterAction ? (
    <div className={styles.footerButtons}>
      {hasEditBtn && (
        <ActionButton iconName="Edit" label="Bổ sung" variant="ghost" onClick={() => { if (onOpenEdit) onOpenEdit(item); onClose(); }} />
      )}
      {hasRejectBtn && (
        <ActionButton iconName="Cancel" label="Từ chối / Trùng" variant="ghost" onClick={() => { if (onOpenReject) onOpenReject(item); onClose(); }} />
      )}
      {hasAcknowledgeBtn && (
        <ActionButton iconName="CheckMark" label="Xác nhận yêu cầu" variant="full" onClick={() => { if (onAcknowledge) onAcknowledge(item.id); onClose(); }} />
      )}
      {hasConvertBtn && (
        <ActionButton iconName="Ticket" label="Chuyển thành Ticket" variant="full" onClick={() => { if (onCreateTicket) onCreateTicket(item); onClose(); }} />
      )}
      {hasReplyBtn && (
        <ActionButton iconName="Mail" label="Phản hồi Khách hàng" variant="full" onClick={() => { if (onOpenReply) onOpenReply(item); onClose(); }} />
      )}
    </div>
  ) : undefined;

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title={`Chi tiết tiếp nhận ${item.intakeCode || item.requestNumber}`}
      footer={footerActions}
    >
      <IntakeDetailInfo item={item} />
    </SidePanel>
  );
};
