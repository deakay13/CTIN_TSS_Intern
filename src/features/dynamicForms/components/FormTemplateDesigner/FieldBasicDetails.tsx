import * as React from "react";
import { Dropdown, type IDropdownOption, TextField } from "@fluentui/react";
import {
  FORM_FIELD_TYPES,
  type IFormFieldDefinition,
} from "../../models/formField";
import styles from "../../styles/FormTemplateDesigner.module.scss";
import { getFormFieldTypeLabel } from "../frmUiLabels";

const FIELD_TYPE_OPTIONS: IDropdownOption[] = FORM_FIELD_TYPES.map((type) => ({
  key: type,
  text: getFormFieldTypeLabel(type),
}));

export interface IFieldBasicDetailsProps {
  field: IFormFieldDefinition;
  disabled?: boolean;
  onChange(changes: Partial<IFormFieldDefinition>): void;
}

export const FieldBasicDetails: React.FC<IFieldBasicDetailsProps> = ({
  field,
  disabled,
  onChange,
}) => (
  <div className={styles.fieldGrid}>
    <TextField
      label="Mã trường"
      required
      placeholder="Ví dụ: Field1"
      value={field.fieldCode}
      onChange={(_event, value) => onChange({ fieldCode: value || "" })}
      disabled={disabled}
    />
    <TextField
      label="Nhãn hiển thị"
      required
      placeholder="Ví dụ: Trường 1"
      value={field.label}
      onChange={(_event, value) => onChange({ label: value || "" })}
      disabled={disabled}
    />
    <Dropdown
      label="Kiểu dữ liệu"
      required
      options={FIELD_TYPE_OPTIONS}
      selectedKey={field.type}
      onChange={(_event, option) =>
        option &&
        onChange({
          type: option.key as IFormFieldDefinition["type"],
        })
      }
      disabled={disabled}
    />
    <TextField
      label="Thứ tự hiển thị"
      value={String(field.displayOrder)}
      readOnly
      disabled={disabled}
    />
  </div>
);
