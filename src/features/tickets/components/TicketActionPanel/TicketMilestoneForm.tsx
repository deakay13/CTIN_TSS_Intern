import * as React from "react";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";

import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import type { ITicket } from "../../models/ITicket";
import styles from "./TicketActionPanel.module.scss";

export type TicketManualMilestone = "Onsite" | "Workaround";

export interface ITicketMilestoneFormProps {
  ticket: ITicket;
  onBack(): void;
  onSubmit(ticketId: number, milestone: TicketManualMilestone, expectedVersion?: string): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketMilestoneForm: React.FC<ITicketMilestoneFormProps> = ({
  ticket,
  onBack,
  onSubmit,
  onSuccess,
  onError,
}) => {
  const [milestone, setMilestone] = React.useState<TicketManualMilestone | "">("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  const handleSubmit = async (): Promise<void> => {
    if (!milestone) return;
    setIsSubmitting(true);
    try {
      await onSubmit(ticket.id, milestone, ticket.version);
      onSuccess(`Đã ghi nhận milestone ${milestone}.`);
    } catch (error) {
      onError(toTicketUserMessage(error, "Không thể ghi nhận mốc SLA."));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>Ghi nhận milestone SLA</h4>
      <DropdownField
        disabled={isSubmitting}
        label="Milestone cần ghi nhận"
        onChange={(value) => setMilestone(value as TicketManualMilestone)}
        options={[
          { value: "Onsite", label: "Làm trực tiếp" },
          { value: "Workaround", label: "Khắc phục tạm thời" },
        ]}
        placeholder="Chọn milestone..."
        required
        value={milestone}
      />
      <p className={styles.helperText}>
        Thời điểm được ghi theo thời gian thực của thao tác và không ghi đè milestone đã có.
      </p>
      <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || !milestone}
          iconName="Completed"
          label={isSubmitting ? "Đang lưu..." : "Ghi nhận milestone"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>
    </div>
  );
};
