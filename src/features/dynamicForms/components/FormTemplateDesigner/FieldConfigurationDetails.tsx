import * as React from "react";
import { TextField, Toggle } from "@fluentui/react";
import type { IFormFieldDefinition } from "../../models/formField";
import styles from "../DynamicForms.module.scss";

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

  return (
    <div className={styles.fieldConfiguration}>
      <TextField
        label="Help text"
        value={field.helpText || ""}
        disabled={disabled}
        onChange={(_event, value) => onChange({ helpText: value || undefined })}
      />
      {field.type === "YesNo" ? (
        <Toggle
          label="Default value"
          checked={field.defaultValue === true}
          onText="Yes"
          offText="No"
          disabled={disabled}
          onChange={(_event, checked) => onChange({ defaultValue: !!checked })}
        />
      ) : (
        <TextField
          label="Default value"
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
          label="Choices"
          description="Comma-separated values"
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
            label="Minimum length"
            type="number"
            value={field.validation?.minLength === undefined ? "" : String(field.validation.minLength)}
            disabled={disabled}
            onChange={(_event, value) => updateValidation({
              minLength: value ? Number(value) : undefined,
            })}
          />
          <TextField
            label="Maximum length"
            type="number"
            value={field.validation?.maxLength === undefined ? "" : String(field.validation.maxLength)}
            disabled={disabled}
            onChange={(_event, value) => updateValidation({
              maxLength: value ? Number(value) : undefined,
            })}
          />
          <TextField
            label="Pattern"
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
            label="Minimum"
            type="number"
            value={field.validation?.min === undefined ? "" : String(field.validation.min)}
            disabled={disabled}
            onChange={(_event, value) => updateValidation({
              min: value ? Number(value) : undefined,
            })}
          />
          <TextField
            label="Maximum"
            type="number"
            value={field.validation?.max === undefined ? "" : String(field.validation.max)}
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
