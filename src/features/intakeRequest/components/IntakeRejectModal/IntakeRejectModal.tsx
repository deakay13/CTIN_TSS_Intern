import * as React from "react";
import ActionButton from "@core/ui/buttons/ActionButton";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import type { IDropdownOption } from "@core/models";
import type { IIntakeRejectPayload, IIntakeRequest } from "../../models/IIntakeRequest";

export interface IIntakeRejectModalProps {
  isOpen: boolean;
  onClose(): void;
  item?: IIntakeRequest;
  allRequests?: readonly IIntakeRequest[];
  onReject(payload: IIntakeRejectPayload): Promise<void>;
}

const COMMON_REASONS: IDropdownOption[] = [
  { value: "TrungLap", label: "Yêu cầu bị gửi trùng từ cùng một khách hàng" },
  { value: "SpamQuangCao", label: "Tin nhắn rác / Email quảng cáo không liên quan" },
  { value: "SaiBoPhan", label: "Nội dung thuộc phạm vi hỗ trợ của đơn vị khác" },
  { value: "KhachHangHuy", label: "Khách hàng thông báo tự khôi phục / Hủy yêu cầu" },
  { value: "Khac", label: "Lý do khác (Nhập chi tiết ở ghi chú)" },
];

export const IntakeRejectModal: React.FC<IIntakeRejectModalProps> = ({
  isOpen, onClose, item, onReject,
}) => {
  const [selectedReasonOption, setSelectedReasonOption] = React.useState("TrungLap");
  const [customReason, setCustomReason] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();

  if (!item) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(undefined);
    if (selectedReasonOption === "Khac" && !customReason.trim()) {
      setErrorMsg("Vui lòng nhập chi tiết lý do từ chối / lý do khác.");
      return;
    }
    setIsSubmitting(true);
    try {
      const selectedObj = COMMON_REASONS.find((r) => r.value === selectedReasonOption);
      const mainReasonText = selectedObj ? selectedObj.label : selectedReasonOption;
      const finalReason = customReason.trim() ? `${mainReasonText} - Ghi chú: ${customReason.trim()}` : mainReasonText;
      await onReject({ intakeId: item.id, type: "Reject", reasonCode: selectedReasonOption, reason: finalReason, note: customReason.trim() || undefined });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Từ chối yêu cầu thất bại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen} onClose={onClose}
      title={`Từ chối / Đánh dấu trùng lặp - Yêu cầu ${item.intakeCode || item.requestNumber}`}
      headerIcon="Cancel" size="medium" closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <ActionButton label="Hủy bỏ" variant="ghost" iconName="Cancel" onClick={onClose} disabled={isSubmitting} />
          <ActionButton label="Xác nhận Từ chối" variant="full" iconName="CheckMark" onClick={() => void handleSubmit()} loading={isSubmitting} disabled={isSubmitting} />
        </div>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {errorMsg && <InlineAlert type="error" message={errorMsg} />}
        <DropdownField label="Lý do từ chối *" options={COMMON_REASONS} value={selectedReasonOption} onChange={(v) => setSelectedReasonOption(v || "TrungLap")} required />
        <Textarea label="Diễn giải chi tiết (nếu có)" value={customReason} onChange={setCustomReason} rows={3} placeholder="Nhập thêm ghi chú giải thích..." />
      </form>
    </Modal>
  );
};
