import * as React from "react";
import type { IFormFieldDefinition } from "../../models/formField";
import styles from "./FormTemplateDesigner.module.scss";
import { FieldBasicDetails } from "./FieldBasicDetails";
import { FieldDisplayDetails } from "./FieldDisplayDetails";
import { FieldConfigurationDetails } from "./FieldConfigurationDetails";

export interface IFormTemplateFieldEditorProps {
  field: IFormFieldDefinition;
  disabled?: boolean;
  onChange(changes: Partial<IFormFieldDefinition>): void;
}

export const FormTemplateFieldEditor: React.FC<IFormTemplateFieldEditorProps> = ({
  field,
  disabled,
  onChange,
}) => (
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
