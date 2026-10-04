import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import type { TktStatus, TktWaitingReason } from "../../contracts/ITicketContracts";
import type { ITicket } from "../../models/ITicket";
import { TKT_WAITING_REASONS } from "../../contracts/ITicketContracts";
import styles from "../../styles/TicketActionPanel.module.scss";
import { getWaitingReasonLabel } from "../ticketStatusPresentation";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";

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
  const [waitingReason, setWaitingReason] = React.useState("");
  const [statusNote, setStatusNote] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const submissionRef = React.useRef(false);
  const isMountedRef = React.useRef(true);

  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const handleSubmit = async (): Promise<void> => {
    if (submissionRef.current || !waitingReason || (ticket.status as string) !== "InProgress") return;
    submissionRef.current = true;
    setIsSubmitting(true);
    let succeeded = false;
    try {
      if (onStatusChange) {
        await onStatusChange(ticket.id, "Waiting", statusNote, waitingReason as TktWaitingReason, ticket.version);
      } else if (onChangeStatus) {
        await onChangeStatus(ticket.id, "Waiting", statusNote, waitingReason as TktWaitingReason, ticket.version);
      } else {
        throw new Error("Không có trình xử lý chuyển trạng thái khả dụng.");
      }
      succeeded = true;
    } catch (err) {
      onError(toTicketUserMessage(err, "Không thể cập nhật trạng thái phiếu yêu cầu."));
    } finally {
      submissionRef.current = false;
      if (isMountedRef.current) setIsSubmitting(false);
    }
    if (succeeded && isMountedRef.current) onSuccess("Đã gửi yêu cầu chuyển Ticket sang chờ để Primary Team Lead phê duyệt.");
  };

  return (
    <div className={styles.formBox}>
      <h4>Chuyển sang chờ</h4>
      <DropdownField
        disabled={isSubmitting}
        label="Lý do chờ"
        onChange={(value) => setWaitingReason(value || "")}
        options={TKT_WAITING_REASONS.map((reason) => ({ value: reason, label: getWaitingReasonLabel(reason) }))}
        placeholder="Chọn lý do chờ..."
        required
        value={waitingReason}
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
      <div className={styles.dynamicFormBox}>
        <strong>Yêu cầu phê duyệt</strong>
        <div className={styles.helperText}>Ticket vẫn ở trạng thái Đang xử lý cho đến khi Primary Team Lead phê duyệt.</div>
        <div className={styles.helperText}>Sau khi duyệt, SLA sẽ dừng và tiếp tục tính bù thời gian khi Ticket được xử lý lại.</div>
      </div>
      <div className={styles.stickyFooter}>
        <ActionButton iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || !waitingReason || (ticket.status as string) !== "InProgress"}
          iconName="Sync"
          label={isSubmitting ? "Đang xử lý..." : "Gửi yêu cầu chuyển sang chờ"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>
    </div>
  );
};
