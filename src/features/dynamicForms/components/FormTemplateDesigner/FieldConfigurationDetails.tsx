import * as React from "react";
import { TextField, Toggle } from "@fluentui/react";
import type { IFormFieldDefinition } from "../../models/formField";
import styles from "./FormTemplateDesigner.module.scss";

export interface IFieldConfigurationDetailsProps {
  field: IFormFieldDefinition;
  disabled?: boolean;
  onChange(changes: Partial<IFormFieldDefinition>): void;
}

export const FieldConfigurationDetails: React.FC<IFieldConfigurationDetailsProps> = ({
  field,
  disabled,
  onChange,
}) => {
  const updateValidation = (
    changes: NonNullable<IFormFieldDefinition["validation"]>,
  ): void => {
    onChange({ validation: { ...field.validation, ...changes } });
  };
  const isText = field.type === "SingleLine" || field.type === "MultipleLines";
  const isChoice = field.type === "Choice" || field.type === "MultiChoice";
  const numberRangeError = field.type === "Number" &&
    field.validation?.min !== undefined &&
    field.validation?.max !== undefined &&
    field.validation.min > field.validation.max
    ? "Giá trị tối đa phải lớn hơn hoặc bằng giá trị tối thiểu."
    : undefined;

  return (
    <div className={styles.fieldConfiguration}>
      <TextField
        label="Văn bản trợ giúp"
        value={field.helpText || ""}
        disabled={disabled}
        onChange={(_event, value) => onChange({ helpText: value || undefined })}
      />
      {field.type === "YesNo" ? (
        <Toggle
          label="Giá trị mặc định"
          checked={field.defaultValue === true}
          onText="Có"
          offText="Không"
          disabled={disabled}
          onChange={(_event, checked) => onChange({ defaultValue: !!checked })}
        />
      ) : (
        <TextField
          label="Giá trị mặc định"
          value={field.defaultValue === undefined ? "" : String(field.defaultValue)}
          disabled={disabled}
          onChange={(_event, value) => onChange({
            defaultValue: field.type === "Number" && value
              ? Number(value)
              : value || undefined,
          })}
        />
      )}
      {isChoice && (
        <TextField
          label="Danh sách lựa chọn"
          description="Các giá trị được phân tách bằng dấu phẩy"
          value={(field.choices || []).join(", ")}
          disabled={disabled}
          onChange={(_event, value) => onChange({
            choices: (value || "")
              .split(",")
              .map((choice) => choice.trim())
              .filter(Boolean),
          })}
        />
      )}
      {isText && (
        <>
          <TextField
            label="Độ dài tối thiểu"
            type="number"
            value={field.validation?.minLength === undefined ? "" : String(field.validation.minLength)}
            disabled={disabled}
            onChange={(_event, value) => updateValidation({
              minLength: value ? Number(value) : undefined,
            })}
          />
          <TextField
            label="Độ dài tối đa"
            type="number"
            value={field.validation?.maxLength === undefined ? "" : String(field.validation.maxLength)}
            disabled={disabled}
            onChange={(_event, value) => updateValidation({
              maxLength: value ? Number(value) : undefined,
            })}
          />
          <TextField
            label="Biểu thức kiểm tra"
            value={field.validation?.pattern || ""}
            disabled={disabled}
            onChange={(_event, value) => updateValidation({
              pattern: value || undefined,
            })}
          />
        </>
      )}
      {field.type === "Number" && (
        <>
          <TextField
            label="Giá trị tối thiểu"
            type="number"
            value={field.validation?.min === undefined ? "" : String(field.validation.min)}
            disabled={disabled}
            onChange={(_event, value) => updateValidation({
              min: value ? Number(value) : undefined,
            })}
          />
          <TextField
            label="Giá trị tối đa"
            type="number"
            value={field.validation?.max === undefined ? "" : String(field.validation.max)}
            errorMessage={numberRangeError}
            disabled={disabled}
            onChange={(_event, value) => updateValidation({
              max: value ? Number(value) : undefined,
            })}
          />
        </>
      )}
    </div>
  );
};
