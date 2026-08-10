import * as React from "react";

import ActionButton from "@core/ui/buttons/ActionButton";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DropdownField from "@core/ui/fields/DropdownField";
import Textarea from "@core/ui/fields/Textarea";
import InlineAlert from "@core/ui/InlineAlert/InlineAlert";
import Modal from "@core/ui/Modal/Modal";
import type { IDropdownOption } from "@core/models";
import type { TicketSeverity } from "@features/supportCore";

import type { IIntakeConvertPayload, IIntakeRequest } from "../../models/IIntakeRequest";
import styles from "./IntakeConvertModal.module.scss";

export interface IIntakeConvertModalProps {
  isOpen: boolean;
  onClose(): void;
  item?: IIntakeRequest;
  onConvert(payload: IIntakeConvertPayload): Promise<void>;
}

const CATEGORY_OPTIONS: IDropdownOption[] = [
  { value: "HaTangMang", label: "Hạ tầng Mạng & VPN" },
  { value: "KenhTruyen", label: "Kênh truyền Leased Line / Cáp quang" },
  { value: "ServerCloud", label: "Máy chủ & Dịch vụ Cloud" },
  { value: "CoreDatabase", label: "Cơ sở dữ liệu & Core System" },
  { value: "UngDungPortal", label: "Ứng dụng Web Portal & SSO" },
  { value: "BaoTriThietBi", label: "Bảo trì & RMA Thiết bị Router/Switch" },
];

const ASSIGNEE_OPTIONS: IDropdownOption[] = [
  { value: "KTV_NguyenVanB", label: "Nguyễn Văn B (NOC Leader)" },
  { value: "KTV_TranThiC", label: "Trần Thị C (Chuyên viên Kênh truyền)" },
  { value: "KTV_LeHoangD", label: "Lê Hoàng D (Chuyên viên Hạ tầng)" },
  { value: "KTV_PhamMinhE", label: "Phạm Minh E (Chuyên viên Database)" },
];

const PRIORITY_OPTIONS: IDropdownOption[] = [
  { value: "Critical", label: "Khẩn cấp (Critical) - Cam kết SLA 1 giờ" },
  { value: "High", label: "Cao (High) - Cam kết SLA 4 giờ" },
  { value: "Medium", label: "Trung bình (Medium) - Cam kết SLA 8 giờ" },
  { value: "Low", label: "Thấp (Low) - Cam kết SLA 24 giờ" },
];

export const IntakeConvertModal: React.FC<IIntakeConvertModalProps> = ({
  isOpen,
  onClose,
  item,
  onConvert,
}) => {
  const [category, setCategory] = React.useState("HaTangMang");
  const [assignee, setAssignee] = React.useState("KTV_NguyenVanB");
  const [priority, setPriority] = React.useState<TicketSeverity>("High");
  const [slaHours, setSlaHours] = React.useState(4);
  const [note, setNote] = React.useState("");

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string>();

  React.useEffect(() => {
    if (item?.level) {
      if (item.level === "Critical") { setPriority("Critical"); setSlaHours(1); }
      else if (item.level === "High") { setPriority("High"); setSlaHours(4); }
      else if (item.level === "Medium") { setPriority("Medium"); setSlaHours(8); }
      else { setPriority("Low"); setSlaHours(24); }
    }
  }, [item]);

  if (!item) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMsg(undefined);

    const numSla = Number(slaHours);
    if (isNaN(numSla) || !Number.isInteger(numSla) || numSla < 1 || numSla > 720) {
      setErrorMsg("Số giờ cam kết SLA phải là một số nguyên nằm trong khoảng từ 1 đến 720 giờ (tối đa 30 ngày).");
      return;
    }

    if (note.trim().length > 1000) {
      setErrorMsg("Ghi chú bổ sung không được vượt quá 1000 ký tự.");
      return;
    }

    setIsSubmitting(true);
    try {
      await onConvert({
        intakeId: item.id,
        category,
        assignee,
        priority,
        slaHours,
        note: note.trim() || undefined,
      });

      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Không thể chuyển đổi phiếu.");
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
        iconName="Ticket"
        label={isSubmitting ? "Đang tạo Ticket..." : "Tạo Ticket"}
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
      title={`Tạo Ticket Từ Yêu Cầu ${item.requestNumber}`}
      headerIcon="Ticket"
      size="large"
      footer={footer}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className={styles.formBody}>
        {errorMsg && (
          <div className={styles.alertRow}>
            <InlineAlert type="error" message={errorMsg} />
          </div>
        )}

        <div className={styles.previewSummaryBox}>
          <div className={styles.summaryItem}>
            <span className={styles.label}>Nguồn tiếp nhận:</span>
            <strong>{item.source}</strong>
          </div>
          <div className={styles.summaryItem}>
            <span className={styles.label}>Người yêu cầu:</span>
            <strong>{item.senderName} ({item.senderEmail})</strong>
          </div>
          <div className={styles.summaryItem}>
            <span className={styles.label}>Tiêu đề gốc:</span>
            <span className={styles.subjectText}>{item.subject}</span>
          </div>
        </div>

        <div className={styles.rowTwoCols}>
          <DropdownField
            label="Phân loại Dịch vụ HTKT"
            value={category}
            options={CATEGORY_OPTIONS}
            onChange={(val) => setCategory(String(val || ""))}
            required
          />
          <DropdownField
            label="Phân công Kỹ thuật viên (Assignee)"
            value={assignee}
            options={ASSIGNEE_OPTIONS}
            onChange={(val) => setAssignee(String(val || ""))}
            required
          />
        </div>

        <div className={styles.rowTwoCols}>
          <DropdownField
            label="Mức độ Ưu tiên chính thức"
            value={priority}
            options={PRIORITY_OPTIONS}
            onChange={(val) => {
              const p = (val as TicketSeverity) || "High";
              setPriority(p);
              if (p === "Critical") setSlaHours(1);
              else if (p === "High") setSlaHours(4);
              else if (p === "Medium") setSlaHours(8);
              else setSlaHours(24);
            }}
            required
          />
          <CustomTextField
            label="Thời gian SLA Phản hồi (Giờ)"
            value={String(slaHours)}
            onChange={(val: string) => setSlaHours(Number(val) || 4)}
            type="number"
            required
          />
        </div>

        <Textarea
          label="Ghi chú bàn giao / Chỉ đạo xử lý (Nội bộ)"
          value={note}
          onChange={(val: string) => setNote(val)}
          placeholder="Nhập ghi chú hoặc yêu cầu bàn giao cụ thể cho kỹ thuật viên tiếp nhận..."
          rows={3}
        />
      </form>
    </Modal>
  );
};
