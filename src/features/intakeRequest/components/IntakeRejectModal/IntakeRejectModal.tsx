import * as React from "react";

import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import type { IDropdownOption } from "@core/models";

import type { IIntakeRejectPayload, IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./IntakeRejectModal.module.scss";

export interface IIntakeRejectModalProps {
  isOpen: boolean;
  onClose(): void;
  item?: IIntakeRequest;
  allRequests?: readonly IIntakeRequest[];
  onReject(payload: IIntakeRejectPayload): Promise<void>;
}

const ACTION_TYPE_OPTIONS: IDropdownOption[] = [
  { value: "Duplicate", label: "Đánh dấu phiếu Trùng lặp (Duplicate)" },
  { value: "Reject", label: "Từ chối yêu cầu (Spam / Sai quy trình)" },
];

const COMMON_REASONS: IDropdownOption[] = [
  { value: "TrungLap", label: "Yêu cầu bị gửi trùng từ cùng một khách hàng" },
  { value: "SpamQuangCao", label: "Tin nhắn rác / Email quảng cáo không liên quan" },
  { value: "SaiBoPhan", label: "Nội dung thuộc phạm vi hỗ trợ của đơn vị khác" },
  { value: "KhachHangHuy", label: "Khách hàng thông báo tự khôi phục / Hủy yêu cầu" },
  { value: "Khac", label: "Lý do khác (Nhập chi tiết ở ghi chú)" },
];

export const IntakeRejectModal: React.FC<IIntakeRejectModalProps> = ({
  isOpen,
  onClose,
  item,
  allRequests = [],
  onReject,
}) => {
  const [actionType, setActionType] = React.useState<"Duplicate" | "Reject">("Duplicate");
  const [selectedReasonOption, setSelectedReasonOption] = React.useState("TrungLap");
  const [masterTicketNumber, setMasterTicketNumber] = React.useState("");
  const [customReason, setCustomReason] = React.useState("");

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();

  const masterTicketOptions: IDropdownOption[] = React.useMemo(() => {
    return allRequests
      .filter((r) => r.id !== item?.id)
      .map((r) => ({
        value: r.requestNumber,
        label: `${r.requestNumber} - ${r.subject.slice(0, 45)}... (${r.senderName})`,
      }));
  }, [allRequests, item]);

  React.useEffect(() => {
    if (masterTicketOptions.length > 0 && !masterTicketNumber) {
      setMasterTicketNumber(masterTicketOptions[0].value);
    }
  }, [masterTicketOptions, masterTicketNumber]);

  if (!item) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(undefined);

    if (selectedReasonOption === "Khac" && !customReason.trim()) {
      setErrorMsg("Vui lòng nhập chi tiết lý do từ chối / lý do khác.");
      return;
    }

    if (customReason.trim().length > 500) {
      setErrorMsg("Lý do ghi nhận thêm không được vượt quá 500 ký tự.");
      return;
    }

    let finalReason = customReason.trim();
    if (!finalReason) {
      const matchOpt = COMMON_REASONS.find((o) => o.value === selectedReasonOption);
      finalReason = matchOpt ? matchOpt.label : "Từ chối tiếp nhận";
    }

    if (selectedReasonOption === "Khac" && finalReason.length < 5) {
      setErrorMsg("Lý do chi tiết phải có tối thiểu 5 ký tự.");
      return;
    }

    if (actionType === "Duplicate" && !masterTicketNumber) {
      setErrorMsg("Vui lòng chọn hoặc nhập mã Phiếu gốc bị trùng lặp.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onReject({
        intakeId: item.id,
        type: actionType,
        reason: finalReason,
        masterTicketNumber: actionType === "Duplicate" ? masterTicketNumber : undefined,
      });

      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Thao tác thất bại.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const footer = (
    <div className={styles.modalFooter}>
      <ActionButton
        iconName="Cancel"
        label="Hủy bỏ"
        variant="ghost"
        onClick={onClose}
        disabled={isSubmitting}
      />
      <ActionButton
        iconName={actionType === "Duplicate" ? "Copy" : "Delete"}
        label={isSubmitting ? "Đang xử lý..." : actionType === "Duplicate" ? "Xác nhận Trùng lặp" : "Xác nhận Từ chối"}
        variant="full"
        onClick={() => void handleSubmit()}
        disabled={isSubmitting}
      />
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Từ Chối Yêu Cầu ${item.requestNumber}`}
      headerIcon="Delete"
      size="medium"
      footer={footer}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className={styles.formBody}>
        {errorMsg && (
          <div className={styles.alertRow}>
            <InlineAlert type="error" message={errorMsg} />
          </div>
        )}

        <div className={styles.itemTargetInfo}>
          <span>Yêu cầu đang xử lý: <strong>{item.subject}</strong></span>
          <span className={styles.senderSub}>Người gửi: {item.senderName} ({item.source})</span>
        </div>

        <DropdownField
          label="Loại thao tác xử lý"
          value={actionType}
          options={ACTION_TYPE_OPTIONS}
          onChange={(val) => setActionType((val as "Duplicate" | "Reject") || "Duplicate")}
          required
        />

        {actionType === "Duplicate" && (
          <div className={styles.duplicateSection}>
            {masterTicketOptions.length > 0 ? (
              <DropdownField
                label="Chọn Yêu cầu gốc bị trùng lặp"
                value={masterTicketNumber}
                options={masterTicketOptions}
                onChange={(val) => setMasterTicketNumber(String(val || ""))}
                required
              />
            ) : (
              <CustomTextField
                label="Nhập Mã Yêu cầu / Ticket gốc bị trùng"
                value={masterTicketNumber}
                onChange={(val: string) => setMasterTicketNumber(val)}
                placeholder="Ví dụ: INT-2026-001"
                required
              />
            )}
          </div>
        )}

        <DropdownField
          label="Lý do phổ biến"
          value={selectedReasonOption}
          options={COMMON_REASONS}
          onChange={(val) => setSelectedReasonOption(String(val || ""))}
        />

        <Textarea
          label="Ghi chú chi tiết lý do"
          value={customReason}
          onChange={(val: string) => setCustomReason(val)}
          placeholder="Nhập bổ sung lý do cụ thể (nếu chọn 'Lý do khác')..."
          rows={3}
        />
      </form>
    </Modal>
  );
};
