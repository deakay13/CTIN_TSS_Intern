import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";
import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import type { IIntakeConvertPayload, IIntakeRequest } from "../../models/IIntakeRequest";

export interface IIntakeConvertModalProps {
  isOpen: boolean;
  onClose(): void;
  item?: IIntakeRequest;
  onConvert(payload: IIntakeConvertPayload): Promise<void>;
}

export const IntakeConvertModal: React.FC<IIntakeConvertModalProps> = ({
  isOpen, onClose, item, onConvert,
}) => {
  const [note, setNote] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();

  if (!item) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(undefined);
    setIsSubmitting(true);
    try {
      await onConvert({ intakeId: item.id, note: note.trim() || undefined });
      onClose();
    } catch (err) {
      setErrorMsg(toSupportDataAccessMessage(err, "Chuyển đổi yêu cầu thất bại.", "Yêu cầu tiếp nhận"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen} onClose={onClose}
      title={`Xác nhận chuyển Yêu cầu ${item.intakeCode || item.requestNumber} thành Ticket`}
      headerIcon="Ticket" size="medium" closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <ActionButton label="Hủy bỏ" variant="ghost" iconName="Cancel" onClick={onClose} disabled={isSubmitting} />
          <ActionButton label="Xác nhận chuyển đổi" variant="full" iconName="CheckMark" onClick={() => void handleSubmit()} loading={isSubmitting} disabled={isSubmitting} />
        </div>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {errorMsg && <InlineAlert type="error" message={errorMsg} />}
        <div style={{ background: "#f3f2f1", padding: "12px", borderRadius: "6px", fontSize: "13px", lineHeight: "1.5" }}>
          <div><strong>Tiêu đề Yêu cầu:</strong> {item.subject}</div>
          <div><strong>Người gửi:</strong> {item.senderName} ({item.senderEmail || "Chưa có email"})</div>
          <div><strong>Kênh tiếp nhận:</strong> {item.source}</div>
        </div>
        <Textarea label="Ghi chú chuyển đổi (nếu có)" value={note} onChange={setNote} rows={3} placeholder="Ghi chú nội bộ cho kỹ thuật viên tiếp nhận..." />
      </form>
    </Modal>
  );
};
