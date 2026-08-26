import * as React from "react";
import { Dropdown, type IDropdownOption, TextField } from "@fluentui/react";
import type { FormScopeType, FormTemplateAction } from "../../models/formTemplate";
import styles from "../../styles/FormTemplateDraftPanel.module.scss";

export interface IFormTemplateDraftFieldsProps {
  templateCode: string;
  setTemplateCode(value: string): void;
  name: string;
  setName(value: string): void;
  action: FormTemplateAction;
  setAction(action: FormTemplateAction): void;
  scopeType: FormScopeType;
  setScopeType(scope: FormScopeType): void;
  scopeValueKey: string;
  setScopeValueKey(key: string): void;
  priority: string;
  setPriority(value: string): void;
  effectiveFrom: string;
  setEffectiveFrom(value: string): void;
  effectiveTo: string;
  setEffectiveTo(value: string): void;
  actionOptions: readonly IDropdownOption[];
  scopeOptions: readonly IDropdownOption[];
  scopeValueOptions: readonly IDropdownOption[];
  clearMessages(): void;
  getFindingMessage(fieldCode: string): string | undefined;
}

export const FormTemplateDraftFields: React.FC<IFormTemplateDraftFieldsProps> = ({
  templateCode,
  setTemplateCode,
  name,
  setName,
  action,
  setAction,
  scopeType,
  setScopeType,
  scopeValueKey,
  setScopeValueKey,
  priority,
  setPriority,
  effectiveFrom,
  setEffectiveFrom,
  effectiveTo,
  setEffectiveTo,
  actionOptions,
  scopeOptions,
  scopeValueOptions,
  clearMessages,
  getFindingMessage,
}) => (
  <>
    {/* SECTION 1: IDENTIFICATION */}
    <div className={styles.sectionCard}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>1. Nhận diện biểu mẫu</h3>
      </div>
      <div className={styles.fieldGrid}>
        <div className={styles.fieldItem}>
          <TextField
            label="Mã biểu mẫu"
            required
            placeholder="Ví dụ: CLOSE-VNPT"
            value={templateCode}
            errorMessage={getFindingMessage("TemplateCode")}
            onChange={(_event, value) => {
              setTemplateCode(value || "");
              clearMessages();
            }}
          />
        </div>
        <div className={styles.fieldItem}>
          <TextField
            label="Tên biểu mẫu"
            required
            placeholder="Ví dụ: Biểu mẫu tiếp nhận sự cố"
            value={name}
            errorMessage={getFindingMessage("Title")}
            onChange={(_event, value) => {
              setName(value || "");
              clearMessages();
            }}
          />
        </div>
      </div>
    </div>

    {/* SECTION 2: BUSINESS & SCOPE */}
    <div className={styles.sectionCard}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>2. Nghiệp vụ và phạm vi áp dụng</h3>
      </div>
      <div className={styles.fieldGrid}>
        <div className={styles.fieldItem}>
          <Dropdown
            label="Giai đoạn xử lý"
            required
            options={actionOptions as IDropdownOption[]}
            selectedKey={action}
            onChange={(_event, option) => {
              if (!option) return;
              setAction(option.key as FormTemplateAction);
              clearMessages();
            }}
          />
        </div>
        <div className={styles.fieldItem}>
          <Dropdown
            label="Phạm vi áp dụng"
            required
            options={scopeOptions as IDropdownOption[]}
            selectedKey={scopeType}
            onChange={(_event, option) => {
              if (!option) return;
              setScopeType(option.key as FormScopeType);
              clearMessages();
            }}
          />
        </div>

        {scopeType !== "Default" && (
          <div className={styles.fieldItem}>
            <Dropdown
              label="Giá trị phạm vi"
              required
              options={scopeValueOptions as IDropdownOption[]}
              selectedKey={scopeValueKey}
              errorMessage={getFindingMessage("ScopeValueKey")}
              onChange={(_event, option) => {
                if (!option) return;
                setScopeValueKey(String(option.key));
                clearMessages();
              }}
            />
          </div>
        )}

        <div className={scopeType === "Default" ? styles.fieldItemFull : styles.fieldItem}>
          <TextField
            label="Độ ưu tiên"
            type="number"
            required
            min={0}
            value={priority}
            errorMessage={getFindingMessage("Priority")}
            onChange={(_event, value) => {
              setPriority(value || "");
              clearMessages();
            }}
          />
          <span className={styles.helpText}>
            Số nhỏ hơn thể hiện độ ưu tiên áp dụng cao hơn khi có nhiều biểu mẫu trùng phạm vi.
          </span>
        </div>
      </div>
    </div>

    {/* SECTION 3: EFFECTIVE PERIOD */}
    <div className={styles.sectionCard}>
      <div className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>3. Thời gian hiệu lực</h3>
      </div>
      <div className={styles.fieldGrid}>
        <div className={styles.fieldItem}>
          <TextField
            label="Hiệu lực từ"
            type="datetime-local"
            value={effectiveFrom}
            errorMessage={getFindingMessage("EffectiveFrom")}
            onChange={(_event, value) => {
              setEffectiveFrom(value || "");
              clearMessages();
            }}
          />
        </div>
        <div className={styles.fieldItem}>
          <TextField
            label="Hiệu lực đến"
            type="datetime-local"
            value={effectiveTo}
            errorMessage={getFindingMessage("EffectiveTo")}
            onChange={(_event, value) => {
              setEffectiveTo(value || "");
              clearMessages();
            }}
          />
        </div>
      </div>
    </div>
  </>
);
