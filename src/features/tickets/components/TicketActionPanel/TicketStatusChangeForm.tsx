import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import type { TktStatus, TktWaitingReason } from "../../contracts/ITicketContracts";
import type { ITicket } from "../../models/ITicket";
import { TKT_WAITING_REASONS } from "../../contracts/ITicketContracts";
import { getAllowedTktTransitions } from "../../services/policies/TicketTransitionPolicy";
import styles from "./TicketActionPanel.module.scss";
import { getTicketStatusLabel, getWaitingReasonLabel } from "../ticketStatusPresentation";

export interface ITicketStatusChangeFormProps {
  ticket: ITicket;
  onBack(): void;
  onChangeStatus?(ticketId: number | string, status: TktStatus, note?: string, waitingReason?: TktWaitingReason, expectedVersion?: string): Promise<void> | void;
  onStatusChange?(ticketId: number | string, nextStatus: TktStatus, note?: string, waitingReason?: TktWaitingReason, expectedVersion?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketStatusChangeForm: React.FC<ITicketStatusChangeFormProps> = ({
  ticket,
  onBack,
  onChangeStatus,
  onStatusChange,
  onSuccess,
  onError,
}) => {
  const [nextStatus, setNextStatus] = React.useState<TktStatus | "">("");
  const [waitingReason, setWaitingReason] = React.useState("");
  const [statusNote, setStatusNote] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  // Resolve and cancel have dedicated commands, permissions and required
  // business data. The generic status command only covers work/wait changes.
  const allowedTransitions = getAllowedTktTransitions(ticket.status as unknown as TktStatus)
    .filter((status) => status === "InProgress" || status === "Waiting");

  const handleSubmit = async (): Promise<void> => {
    if (!nextStatus) return;
    setIsSubmitting(true);
    try {
      if (onStatusChange) {
        await onStatusChange(ticket.id, nextStatus, statusNote, waitingReason ? waitingReason as TktWaitingReason : undefined, ticket.version);
      } else if (onChangeStatus) {
        await onChangeStatus(ticket.id, nextStatus, statusNote, waitingReason ? waitingReason as TktWaitingReason : undefined, ticket.version);
      }
      onSuccess("Cập nhật trạng thái thành công.");
    } catch (err) {
      onError(err instanceof Error ? err.message : "Không thể cập nhật trạng thái.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Cập nhật trạng thái</h4>
      <DropdownField
        disabled={isSubmitting}
        label="Trạng thái tiếp theo"
        onChange={(val) => setNextStatus(val as TktStatus)}
        options={allowedTransitions.map((st) => ({ value: st, label: getTicketStatusLabel(st) }))}
        placeholder="Chọn trạng thái mới..."
        required
        value={nextStatus}
      />
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel}>Ghi chú cập nhật</label>
        <input
          className={styles.textInput}
          disabled={isSubmitting}
          onChange={(e) => setStatusNote(e.target.value)}
          placeholder="Nhập ghi chú cho lượt chuyển trạng thái này..."
          type="text"
          value={statusNote}
        />
      </div>
      {nextStatus === "Waiting" && (
        <DropdownField
          disabled={isSubmitting}
          label="Lý do chờ"
          onChange={(value) => setWaitingReason(value || "")}
          options={TKT_WAITING_REASONS.map((reason) => ({ value: reason, label: getWaitingReasonLabel(reason) }))}
          placeholder="Chọn lý do chờ..."
          required
          value={waitingReason}
        />
      )}
      <div className={styles.stickyFooter}>
        <ActionButton iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || !nextStatus || (nextStatus === "Waiting" && !waitingReason)}
          iconName="Sync"
          label={isSubmitting ? "Đang xử lý..." : "Cập nhật trạng thái"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>
    </div>
  );
};
