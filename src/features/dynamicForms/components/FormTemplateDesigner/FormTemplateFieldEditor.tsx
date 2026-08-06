import * as React from "react";
import { DefaultButton, Icon } from "@fluentui/react";
import type { IFormFieldDefinition } from "../../models/formField";
import styles from "./FormTemplateDesigner.module.scss";
import { FieldBasicDetails } from "./FieldBasicDetails";
import { FieldDisplayDetails } from "./FieldDisplayDetails";
import { FieldConfigurationDetails } from "./FieldConfigurationDetails";

export interface IFormTemplateFieldEditorProps {
  field: IFormFieldDefinition;
  index: number;
  total: number;
  disabled?: boolean;
  onChange(changes: Partial<IFormFieldDefinition>): void;
  onMoveUp(): void;
  onMoveDown(): void;
}

export const FormTemplateFieldEditor: React.FC<IFormTemplateFieldEditorProps> = ({
  field,
  index,
  total,
  disabled,
  onChange,
  onMoveUp,
  onMoveDown,
}) => (
  <section
    className={styles.fieldEditorCard}
    aria-labelledby="frm-field-editor-title"
    data-field-code={field.fieldCode}
  >
    <div className={styles.fieldEditorHeader}>
      <div>
        <h2 id="frm-field-editor-title">Cấu hình trường</h2>
        <p>
          Vị trí {index + 1} / {total}
        </p>
      </div>
      <div className={styles.fieldOrderActions} aria-label="Thay đổi thứ tự trường">
        <DefaultButton
          text="Di chuyển lên"
          iconProps={{ iconName: "Up" }}
          onClick={onMoveUp}
          disabled={disabled || index === 0}
        />
        <DefaultButton
          text="Di chuyển xuống"
          iconProps={{ iconName: "Down" }}
          onClick={onMoveDown}
          disabled={disabled || index === total - 1}
        />
      </div>
    </div>

    {/* SECTION 1: BASIC DETAILS */}
    <div className={styles.fieldSectionGroup}>
      <h3>1. Thông tin cơ bản</h3>
      <FieldBasicDetails
        field={field}
        disabled={disabled}
        onChange={onChange}
      />
    </div>

    {/* SECTION 2: DISPLAY & VALUES */}
    <div className={styles.fieldSectionGroup}>
      <h3>2. Hiển thị và giá trị</h3>
      <FieldDisplayDetails
        field={field}
        disabled={disabled}
        onChange={onChange}
      />
    </div>

    {/* SECTION 3: DATA VALIDATION */}
    {[
      "SingleLine",
      "MultipleLines",
      "Choice",
      "MultiChoice",
      "Number",
    ].includes(field.type) && (
      <div className={styles.fieldSectionGroup}>
        <h3>3. Kiểm tra dữ liệu</h3>
        <FieldConfigurationDetails
          field={field}
          disabled={disabled}
          onChange={onChange}
        />
      </div>
    )}
  </section>
);
