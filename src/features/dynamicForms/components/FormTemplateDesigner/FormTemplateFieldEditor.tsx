import * as React from "react";
import { Icon } from "@fluentui/react";
import type { IFormFieldDefinition } from "../../models/formField";
import styles from "../../styles/FormTemplateDesigner.module.scss";
import { FieldBasicDetails } from "./FieldBasicDetails";
import { FieldDisplayDetails } from "./FieldDisplayDetails";
import { FieldConfigurationDetails } from "./FieldConfigurationDetails";
import { FieldChoiceEditor } from "./FieldChoiceEditor";

export interface IFormTemplateFieldEditorProps {
  field: IFormFieldDefinition;
  disabled?: boolean;
  onChange(changes: Partial<IFormFieldDefinition>): void;
}

export const FormTemplateFieldEditor: React.FC<IFormTemplateFieldEditorProps> = ({
  field,
  disabled,
  onChange,
}) => {
  const isChoice = field.type === "Choice" || field.type === "MultiChoice";
  const isValidationSupported = [
    "SingleLine",
    "MultipleLines",
    "Number",
  ].includes(field.type);

  const hasValidationRules = Boolean(
    field.validation &&
    (field.validation.minLength !== undefined ||
     field.validation.maxLength !== undefined ||
     Boolean(field.validation.pattern) ||
     field.validation.min !== undefined ||
     field.validation.max !== undefined)
  );

  const [isValidationExpanded, setIsValidationExpanded] = React.useState(hasValidationRules);
  const previousFieldCodeRef = React.useRef(field.fieldCode);

  React.useEffect(() => {
    if (hasValidationRules || previousFieldCodeRef.current !== field.fieldCode) {
      setIsValidationExpanded(hasValidationRules);
    }
    previousFieldCodeRef.current = field.fieldCode;
  }, [hasValidationRules, field.fieldCode]);

  return (
    <section
      className={styles.fieldEditorCard}
      aria-labelledby="frm-field-editor-title"
      data-field-code={field.fieldCode}
    >
      <div className={styles.fieldEditorHeader}>
        <div>
          <h2 id="frm-field-editor-title">Cấu hình trường</h2>
        </div>
      </div>

      {/* PHẦN 1: THÔNG TIN CƠ BẢN */}
      <div className={styles.fieldSectionGroup}>
        <h3 className={styles.fieldSectionTitle}>1. Thông tin cơ bản</h3>
        <FieldBasicDetails
          field={field}
          disabled={disabled}
          onChange={onChange}
        />
      </div>

      {/* PHẦN 2: HIỂN THỊ VÀ GIÁ TRỊ */}
      <div className={styles.fieldSectionGroup}>
        <h3 className={styles.fieldSectionTitle}>2. Hiển thị và giá trị</h3>
        <FieldDisplayDetails
          field={field}
          disabled={disabled}
          onChange={onChange}
        />
      </div>

      {/* PHẦN 3: DANH SÁCH LỰA CHỌN (LUÔN HIỂN THỊ CHO KIỂU LỰA CHỌN) */}
      {isChoice && (
        <div className={styles.fieldSectionGroup}>
          <h3 className={styles.fieldSectionTitle}>3. Danh sách lựa chọn</h3>
          <FieldChoiceEditor
            field={field}
            disabled={disabled}
            onChange={onChange}
          />
        </div>
      )}

      {/* PHẦN KIỂM TRA DỮ LIỆU (THANH GẬP MỞ) */}
      {isValidationSupported && (
        <div className={`${styles.fieldSectionGroup} ${styles.validationSectionGroup}`}>
          <h3 className={styles.accordionHeading}>
            <button
              type="button"
              className={styles.accordionHeaderButton}
              onClick={() => setIsValidationExpanded((prev) => !prev)}
              aria-expanded={isValidationExpanded}
              aria-controls="frm-field-validation-panel"
              title="Bấm để mở/gập cấu hình kiểm tra dữ liệu nâng cao"
            >
              <span className={styles.accordionTitleWrapper}>
                <Icon iconName="ShieldAlert" className={styles.accordionIcon} aria-hidden="true" />
                <span className={styles.accordionTitleText}>
                  3. Kiểm tra dữ liệu nâng cao
                </span>
                <span className={styles.accordionSubtitle}>
                  (Độ dài tối thiểu/tối đa, Biểu thức kiểm tra)
                </span>
              </span>
              <Icon
                iconName={isValidationExpanded ? "ChevronUp" : "ChevronDown"}
                className={styles.accordionChevron}
                aria-hidden="true"
              />
            </button>
          </h3>
          {isValidationExpanded && (
            <div id="frm-field-validation-panel" className={styles.accordionContent}>
              <FieldConfigurationDetails
                field={field}
                disabled={disabled}
                onChange={onChange}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
};
