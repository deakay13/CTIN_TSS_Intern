import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";
import { Icon } from "@fluentui/react";
import ActionButton from "@core/ui/buttons/ActionButton";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import { SearchableDropdown, type SearchableOption } from "@core/ui/SearchableDropdown/SearchableDropdown";
import type { IDropdownOption } from "@core/models";
import type { IIntakeRejectPayload, IIntakeRequest } from "../../models/IIntakeRequest";

export interface IIntakeRejectModalProps {
  isOpen: boolean;
  onClose(): void;
  item?: IIntakeRequest;
  allRequests?: readonly IIntakeRequest[];
  onReject(payload: IIntakeRejectPayload): Promise<void>;
}

const REJECT_REASONS: IDropdownOption[] = [
  { value: "SpamQuangCao", label: "Email rác / Quảng cáo không liên quan" },
  { value: "SaiBoPhan", label: "Nội dung không thuộc phạm vi hỗ trợ của CTIN TSS" },
  { value: "KhachHangHuy", label: "Khách hàng thông báo tự xử lý / Yêu cầu hủy" },
  { value: "SaiThongTin", label: "Thông tin liên hệ hoặc thiết bị không chính xác" },
  { value: "Khac", label: "Lý do khác (Diễn giải chi tiết bên dưới)" },
];

const DUPLICATE_REASONS: IDropdownOption[] = [
  { value: "CungKhachHang", label: "Yêu cầu bị gửi trùng lặp từ cùng một khách hàng" },
  { value: "CungThietBi", label: "Sự cố bị ghi nhận trùng trên cùng một thiết bị/tài sản" },
  { value: "KenhKieuChong", label: "Gửi trùng từ nhiều kênh tiếp nhận (Email + Hotline)" },
];

export const IntakeRejectModal: React.FC<IIntakeRejectModalProps> = ({
  isOpen, onClose, item, allRequests = [], onReject,
}) => {
  const [actionType, setActionType] = React.useState<"Reject" | "Duplicate">("Reject");
  const [selectedReason, setSelectedReason] = React.useState("SpamQuangCao");
  const [masterIntakeId, setMasterIntakeId] = React.useState("");
  const [customNote, setCustomNote] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();

  React.useEffect(() => {
    if (isOpen) {
      setActionType("Reject");
      setSelectedReason("SpamQuangCao");
      setMasterIntakeId("");
      setCustomNote("");
      setErrorMsg(undefined);
    }
  }, [isOpen]);

  if (!item) return null;

  const validMasterOptions: SearchableOption[] = allRequests
    .filter((req) => req.id !== item.id && req.status !== "Rejected" && req.status !== "Duplicate")
    .map((req) => ({
      value: String(req.id),
      label: `${req.intakeCode || req.requestNumber} - ${req.subject}`,
      subtitle: req.senderName ? `Người gửi: ${req.senderName}` : undefined,
    }));
  const masterIntake = allRequests.find((req) => String(req.id) === masterIntakeId);
  const masterIntakeCode = masterIntake && (masterIntake.intakeCode || masterIntake.requestNumber || String(masterIntake.id));

  const handleActionTypeChange = (type: "Reject" | "Duplicate") => {
    setActionType(type);
    setSelectedReason(type === "Reject" ? "SpamQuangCao" : "CungKhachHang");
    setErrorMsg(undefined);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(undefined);

    if (actionType === "Reject" && selectedReason === "Khac" && !customNote.trim()) {
      setErrorMsg("Vui lòng nhập diễn giải chi tiết cho lý do từ chối.");
      return;
    }

    if (actionType === "Duplicate" && !masterIntakeId && validMasterOptions.length > 0) {
      setErrorMsg("Vui lòng chọn Yêu cầu gốc bị trùng lặp.");
      return;
    }

    setIsSubmitting(true);
    try {
      const reasonList = actionType === "Reject" ? REJECT_REASONS : DUPLICATE_REASONS;
      const foundObj = reasonList.find((r) => r.value === selectedReason);
      const reasonTitle = foundObj ? foundObj.label : selectedReason;

      const fullReasonText = actionType === "Duplicate" && masterIntakeCode
        ? `${reasonTitle} (Phiếu gốc: ${masterIntakeCode})`
        : reasonTitle;

      await onReject({
        intakeId: item.id,
        type: actionType,
        reasonCode: selectedReason,
        reason: fullReasonText,
        note: customNote.trim() || undefined,
        masterIntakeId: actionType === "Duplicate" && masterIntake ? masterIntake.id : undefined,
      });
      onClose();
    } catch (err) {
      setErrorMsg(toSupportDataAccessMessage(err, "Xử lý từ chối / trùng lặp thất bại.", "Yêu cầu tiếp nhận"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`Xử lý Từ chối / Trùng lặp — ${item.intakeCode || item.requestNumber}`}
      headerIcon="Cancel"
      size="medium"
      closeOnOverlayClick={false}
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <ActionButton label="Hủy bỏ" variant="ghost" iconName="Cancel" onClick={onClose} disabled={isSubmitting} />
          <ActionButton
            label={actionType === "Reject" ? "Xác nhận Từ chối" : "Báo Trùng lặp"}
            variant="full"
            iconName={actionType === "Reject" ? "Blocked" : "Copy"}
            onClick={() => void handleSubmit()}
            loading={isSubmitting}
            disabled={isSubmitting}
          />
        </div>
      }
    >
      <form onSubmit={(e) => void handleSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
        {errorMsg && <InlineAlert type="error" message={errorMsg} />}

        {/* Action Type Selector Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <div
            onClick={() => handleActionTypeChange("Reject")}
            style={{
              padding: "12px 14px", borderRadius: "6px", cursor: "pointer", transition: "all 0.2s",
              border: actionType === "Reject" ? "2px solid #a80000" : "1px solid #e1dfdd",
              backgroundColor: actionType === "Reject" ? "#fdf2f2" : "#faf9f8",
              display: "flex", alignItems: "center", gap: "10px",
            }}
          >
            <Icon iconName="Blocked" style={{ fontSize: 20, color: actionType === "Reject" ? "#a80000" : "#605e5c" }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: "13px", color: actionType === "Reject" ? "#a80000" : "#323130" }}>Từ chối Yêu cầu</div>
              <div style={{ fontSize: "11px", color: "#605e5c" }}>Yêu cầu rác, sai bộ phận hoặc khách hủy</div>
            </div>
          </div>

          <div
            onClick={() => handleActionTypeChange("Duplicate")}
            style={{
              padding: "12px 14px", borderRadius: "6px", cursor: "pointer", transition: "all 0.2s",
              border: actionType === "Duplicate" ? "2px solid #0078d4" : "1px solid #e1dfdd",
              backgroundColor: actionType === "Duplicate" ? "#eff6fc" : "#faf9f8",
              display: "flex", alignItems: "center", gap: "10px",
            }}
          >
            <Icon iconName="Copy" style={{ fontSize: 20, color: actionType === "Duplicate" ? "#0078d4" : "#605e5c" }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: "13px", color: actionType === "Duplicate" ? "#0078d4" : "#323130" }}>Đánh dấu Trùng lặp</div>
              <div style={{ fontSize: "11px", color: "#605e5c" }}>Bị gửi lặp lại từ phiếu đã có</div>
            </div>
          </div>
        </div>

        {/* Dynamic Warning Alert */}
        <InlineAlert
          type={actionType === "Reject" ? "warning" : "info"}
          message={
            actionType === "Reject"
              ? "Yêu cầu sau khi từ chối sẽ được đóng và không tạo phiếu hỗ trợ (Ticket)."
              : "Yêu cầu bị trùng sẽ được lưu tham chiếu đến phiếu gốc và chuyển trạng thái sang Trùng lặp."
          }
        />

        {/* Reason Dropdown */}
        <DropdownField
          label={actionType === "Reject" ? "Lý do từ chối" : "Lý do báo trùng lặp"}
          options={actionType === "Reject" ? REJECT_REASONS : DUPLICATE_REASONS}
          value={selectedReason}
          onChange={(v) => setSelectedReason(v || (actionType === "Reject" ? "SpamQuangCao" : "CungKhachHang"))}
          required
        />

        {/* Master Ticket SearchableDropdown from Core UI */}
        {actionType === "Duplicate" && (
          <SearchableDropdown
            label="Chọn Yêu cầu gốc bị trùng lặp"
            options={validMasterOptions}
            value={masterIntakeId || null}
            onChange={(val) => setMasterIntakeId(val || "")}
            placeholder="-- Nhập mã hoặc tiêu đề để tìm phiếu gốc --"
            noOptionsText="Không tìm thấy phiếu yêu cầu gốc phù hợp"
            required
          />
        )}

        {/* Detailed Note */}
        <div>
          <Textarea
            label="Diễn giải chi tiết / Ghi chú bổ sung"
            value={customNote}
            onChange={setCustomNote}
            rows={3}
            placeholder={actionType === "Reject" ? "Nhập thêm thông tin lý do giải thích cho khách hàng..." : "Ghi chú thêm về thông tin trùng lặp..."}
          />
          <div style={{ textAlign: "right", fontSize: "11px", color: "#8a8886", marginTop: "2px" }}>
            {customNote.length}/500 ký tự
          </div>
        </div>
      </form>
    </Modal>
  );
};
