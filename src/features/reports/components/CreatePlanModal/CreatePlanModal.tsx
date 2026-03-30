import * as React from "react";
import { formControlStyles } from "@core/ui";
import { Modal } from "@core/ui/Modal/Modal";
import type { IPlanInput, ActivityType } from "../../models/IWorklog";
import { DropdownField, DateField, CustomTextField } from "@core/ui";
import styles from "./CreatePlanModal.module.scss";

interface ICreatePlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (payload: IPlanInput) => Promise<boolean>;
  categoryOptions: { value: string; label: string }[];
  phaseOptions: { value: string; label: string }[];
  statusOptions: { value: string; label: string }[];
  defaultActivityType: ActivityType;
}

const CreatePlanModal: React.FC<ICreatePlanModalProps> = ({
  isOpen,
  onClose,
  onSave,
  categoryOptions,
  phaseOptions,
  statusOptions,
  defaultActivityType,
}) => {
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [categoryId, setCategoryId] = React.useState<number | undefined>();
  const [phaseId, setPhaseId] = React.useState<number | undefined>();
  const [statusId, setStatusId] = React.useState<number | undefined>();
  const [endDate, setEndDate] = React.useState<string | undefined>();
  
  const [saving, setSaving] = React.useState(false);

  // Reset form when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setTitle("");
      setContent("");
      setCategoryId(undefined);
      setPhaseId(undefined);
      setStatusId(undefined);
      setEndDate(undefined);
    }
  }, [isOpen]);

  const handleSave = async () => {
    // REP-BR-09: Plan phải có đủ Title, Content, Category, Phase, Status, End Date
    if (!title.trim()) return;
    if (!content.trim()) return;
    if (!categoryId) return;
    if (!phaseId) return;
    if (!statusId) return;
    if (!endDate) return;
    
    setSaving(true);
    const payload: IPlanInput = {
      title: title.trim(),
      content: content.trim(),
      activityType: defaultActivityType,
      categoryId,
      phaseId,
      statusId,
      endDate,
    };
    
    const success = await onSave(payload);
    setSaving(false);
    if (success) {
      onClose();
    }
  };

  const footer = (
    <div className={styles.footer}>
      <button 
        type="button" 
        className={formControlStyles.buttonSecondary} 
        onClick={onClose}
        disabled={saving}
      >
        Huỷ
      </button>
      <button 
        type="button" 
        className={formControlStyles.buttonPrimary} 
        onClick={handleSave}
        disabled={!title.trim() || !content.trim() || !categoryId || !phaseId || !statusId || !endDate || saving}
      >
        {saving ? "Đang lưu..." : "Lưu kế hoạch"}
      </button>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Tạo kế hoạch mới"
      headerIcon="Add"
      size="medium"
      footer={footer}
    >
      <div className={styles.container}>
        <CustomTextField
          label="Tiêu đề kế hoạch"
          required
          value={title}
          onChange={setTitle}
          placeholder="Nhập tiêu đề..."
        />
        <CustomTextField
          label="Nội dung"
          required
          value={content}
          onChange={setContent}
          multiline
          rows={3}
          placeholder="Mô tả kế hoạch..."
        />
        
        <div className={styles.row}>
          <div className={styles.col}>
             <DropdownField
                label="Danh mục công nghệ"
                required
                options={[{ value: "", label: "— Chọn —" }, ...categoryOptions]}
                value={categoryId ? String(categoryId) : ""}
                onChange={(v: any) => setCategoryId(v ? Number(v) : undefined)}
              />
          </div>
          <div className={styles.col}>
             <DropdownField
                label="Giai đoạn"
                required
                options={[{ value: "", label: "— Chọn —" }, ...phaseOptions]}
                value={phaseId ? String(phaseId) : ""}
                onChange={(v: any) => setPhaseId(v ? Number(v) : undefined)}
              />
          </div>
        </div>
        
        <div className={styles.row}>
          <div className={styles.col}>
            <DropdownField
              label="Trạng thái"
              required
              options={[{ value: "", label: "— Chọn —" }, ...statusOptions]}
              value={statusId ? String(statusId) : ""}
              onChange={(v: any) => setStatusId(v ? Number(v) : undefined)}
            />
          </div>
          <div className={styles.col}>
            <DateField
              label="Ngày kết thúc"
              required
              value={endDate || ""}
              onChange={(val: string) => setEndDate(val || undefined)}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default CreatePlanModal;
