import * as React from "react";
import { Dropdown, type IDropdownOption, TextField, Toggle } from "@fluentui/react";
import type { IFormFieldDefinition } from "../../models/formField";
import styles from "../../styles/FormTemplateDesigner.module.scss";

export interface IFieldDisplayDetailsProps {
  field: IFormFieldDefinition;
  disabled?: boolean;
  onChange(changes: Partial<IFormFieldDefinition>): void;
}

export const FieldDisplayDetails: React.FC<IFieldDisplayDetailsProps> = ({
  field,
  disabled,
  onChange,
}) => {
  const choiceOptions: IDropdownOption[] = React.useMemo(
    () =>
      (field.choices || []).map((c) => ({
        key: c,
        text: c,
      })),
    [field.choices]
  );

  const renderDefaultValueField = (): React.ReactNode => {
    if (field.type === "YesNo") {
      return (
        <Toggle
          label="Giá trị mặc định"
          checked={field.defaultValue === true}
          onText="Có"
          offText="Không"
          disabled={disabled}
          onChange={(_event, checked) => onChange({ defaultValue: !!checked })}
        />
      );
    }

    if (field.type === "Choice") {
      return (
        <Dropdown
          label="Giá trị mặc định"
          placeholder="Chọn giá trị mặc định từ danh sách"
          options={choiceOptions}
          selectedKey={typeof field.defaultValue === "string" ? field.defaultValue : undefined}
          disabled={disabled || choiceOptions.length === 0}
          onChange={(_event, option) =>
            onChange({ defaultValue: option ? String(option.key) : undefined })
          }
        />
      );
    }

    if (field.type === "MultiChoice") {
      const selectedKeys = Array.isArray(field.defaultValue)
        ? (field.defaultValue as string[])
        : [];
      return (
        <Dropdown
          label="Giá trị mặc định"
          multiSelect
          placeholder="Chọn các giá trị mặc định từ danh sách"
          options={choiceOptions}
          selectedKeys={selectedKeys}
          disabled={disabled || choiceOptions.length === 0}
          onChange={(_event, option) => {
            if (!option) return;
            const keyStr = String(option.key);
            const nextKeys = option.selected
              ? [...selectedKeys, keyStr]
              : selectedKeys.filter((k) => k !== keyStr);
            onChange({ defaultValue: nextKeys.length > 0 ? nextKeys : undefined });
          }}
        />
      );
    }

    return (
      <TextField
        label="Giá trị mặc định"
        value={field.defaultValue === undefined ? "" : String(field.defaultValue)}
        disabled={disabled}
        onChange={(_event, value) =>
          onChange({
            defaultValue:
              field.type === "Number" && value
                ? Number(value)
                : value || undefined,
          })
        }
      />
    );
  };

  return (
    <div className={styles.displaySectionContainer}>
      <div className={styles.toggleRowCard}>
        <div className={styles.toggleRowInfo}>
          <span className={styles.toggleRowTitle}>Bắt buộc nhập</span>
          <span className={styles.toggleRowDesc}>
            Yêu cầu người dùng phải điền trường này trước khi gửi biểu mẫu
          </span>
        </div>
        <Toggle
          checked={field.required}
          onChange={(_event, checked) => onChange({ required: !!checked })}
          disabled={disabled}
          ariaLabel="Bắt buộc nhập"
        />
      </div>
      <div className={styles.fieldConfiguration}>
        <TextField
          label="Văn bản trợ giúp"
          placeholder="Nhập hướng dẫn cho người dùng khi điền trường này..."
          value={field.helpText || ""}
          disabled={disabled}
          onChange={(_event, value) => onChange({ helpText: value || undefined })}
        />
        {renderDefaultValueField()}
      </div>
    </div>
  );
};
