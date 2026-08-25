import * as React from "react";
import {
  Dropdown,
  type IDropdownOption,
  TextField,
  Toggle,
} from "@fluentui/react";
import type { IFormFieldDefinition } from "../../models/formField";
import type { FormAnswerValue } from "../../models/formResponse";
import styles from "../../styles/DynamicForms.module.scss";

export interface IDynamicFieldRendererProps {
  field: IFormFieldDefinition;
  value: FormAnswerValue | undefined;
  errorMessage?: string;
  disabled?: boolean;
  onChange(value: FormAnswerValue): void;
  onBlur?(): void;
}

export const DynamicFieldRenderer: React.FC<IDynamicFieldRendererProps> = ({
  field,
  value,
  errorMessage,
  disabled,
  onChange,
  onBlur,
}) => {
  const choiceOptions: IDropdownOption[] =
    (field.choices || []).map((choice) => ({ key: choice, text: choice }));
  const common = {
    label: field.label,
    required: field.required,
    description: field.helpText,
    errorMessage,
    disabled,
    onBlur,
  };
  const detailsId = `frm-field-${field.fieldCode}-details`;
  const choiceHelpText = field.helpText ? (
    <span className={styles.fieldHelpText}>{field.helpText}</span>
  ) : null;

  switch (field.type) {
    case "MultipleLines":
      return <TextField {...common} multiline rows={4} maxLength={field.validation?.maxLength} value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
    case "Choice":
      return (
        <>
          <Dropdown {...common} options={choiceOptions} selectedKey={typeof value === "string" ? value : undefined} onChange={(_event, option) => onChange(String(option?.key || ""))} />
          {choiceHelpText}
        </>
      );
    case "MultiChoice":
      return (
        <>
          <Dropdown {...common} multiSelect options={choiceOptions} selectedKeys={Array.isArray(value) ? value.slice() : []} onChange={(_event, option) => {
            if (!option) return;
            const current = Array.isArray(value) ? value.slice() : [];
            onChange(option.selected
              ? [...current, String(option.key)]
              : current.filter((item) => item !== String(option.key)));
          }} />
          {choiceHelpText}
        </>
      );
    case "Number":
      return <TextField {...common} type="number" value={typeof value === "number" ? String(value) : ""} onChange={(_event, next) => onChange(next === "" ? null : Number(next))} />;
    case "DateTime":
      return <TextField {...common} type="datetime-local" value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
    case "YesNo":
      return (
        <div onBlur={onBlur}>
          <Toggle
            label={field.label}
            aria-required={field.required}
            checked={typeof value === "boolean" ? value : false}
            onText="Có"
            offText="Không"
            disabled={disabled}
            aria-describedby={field.helpText || errorMessage ? detailsId : undefined}
            onChange={(_event, checked) => onChange(!!checked)}
          />
          {(field.helpText || errorMessage) && (
            <div id={detailsId}>
              {field.helpText && (
                <span className={styles.fieldHelpText}>{field.helpText}</span>
              )}
              {errorMessage && (
                <span className={styles.fieldError} role="alert">
                  {errorMessage}
                </span>
              )}
            </div>
          )}
        </div>
      );
    case "User":
      return <TextField {...common} type="email" value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
    case "Url":
    case "AttachmentLink":
      return <TextField {...common} type="url" value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
    case "SingleLine":
    default:
      return <TextField {...common} maxLength={field.validation?.maxLength} value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
  }
};
