import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IDropdownOption,
  TextField,
  Toggle,
} from "@fluentui/react";
import {
  FORM_FIELD_TYPES,
  type IFormFieldDefinition,
} from "../../models/formField";
import styles from "../DynamicForms.module.scss";
import { getFormFieldTypeLabel } from "../frmUiLabels";
import { FieldConfigurationDetails } from "./FieldConfigurationDetails";

const FIELD_TYPE_OPTIONS: IDropdownOption[] = FORM_FIELD_TYPES.map((type) => ({
  key: type,
  text: getFormFieldTypeLabel(type),
}));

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
    className={styles.fieldEditor}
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
          onClick={onMoveUp}
          disabled={disabled || index === 0}
        />
        <DefaultButton
          text="Di chuyển xuống"
          onClick={onMoveDown}
          disabled={disabled || index === total - 1}
        />
      </div>
    </div>
    <div className={styles.fieldGrid}>
      <TextField
        label="Mã trường"
        required
        value={field.fieldCode}
        onChange={(_event, value) => onChange({ fieldCode: value || "" })}
        disabled={disabled}
      />
      <TextField
        label="Nhãn hiển thị"
        required
        value={field.label}
        onChange={(_event, value) => onChange({ label: value || "" })}
        disabled={disabled}
      />
      <Dropdown
        label="Kiểu dữ liệu"
        required
        options={FIELD_TYPE_OPTIONS}
        selectedKey={field.type}
        onChange={(_event, option) => option && onChange({
          type: option.key as IFormFieldDefinition["type"],
        })}
        disabled={disabled}
      />
      <TextField
        label="Thứ tự hiển thị"
        value={String(field.displayOrder)}
        readOnly
      />
    </div>
    <FieldConfigurationDetails
      field={field}
      disabled={disabled}
      onChange={onChange}
    />
    <Toggle
      label="Bắt buộc"
      checked={field.required}
      onChange={(_event, checked) => onChange({ required: !!checked })}
      disabled={disabled}
    />
  </section>
);

