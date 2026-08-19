import * as React from "react";
import { Dropdown, type IDropdownOption, TextField, Toggle } from "@fluentui/react";
import type {
  ITicketDynamicFormField,
  TicketDynamicFormValue,
} from "../../contracts/ITicketDependencyGateways";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface ITicketDynamicFormFieldProps {
  field: ITicketDynamicFormField;
  value: TicketDynamicFormValue | undefined;
  errorMessage?: string;
  disabled?: boolean;
  onChange(value: TicketDynamicFormValue): void;
}

export const TicketDynamicFormField: React.FC<ITicketDynamicFormFieldProps> = ({
  field,
  value,
  errorMessage,
  disabled,
  onChange,
}) => {
  const common = {
    label: field.label,
    required: field.required,
    description: field.helpText,
    errorMessage,
    disabled,
  };
  const options: IDropdownOption[] = (field.choices || []).map((choice) => ({ key: choice, text: choice }));

  switch (field.type) {
    case "MultipleLines":
      return <TextField {...common} multiline rows={4} value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
    case "Choice":
      return <Dropdown {...common} options={options} selectedKey={typeof value === "string" ? value : undefined} onChange={(_event, option) => onChange(String(option?.key || ""))} />;
    case "MultiChoice":
      return <Dropdown
        {...common}
        multiSelect
        options={options}
        selectedKeys={Array.isArray(value) ? value.slice() : []}
        onChange={(_event, option) => {
          if (!option) return;
          const current = Array.isArray(value) ? value.slice() : [];
          onChange(option.selected
            ? [...current, String(option.key)]
            : current.filter((item) => item !== String(option.key)));
        }}
      />;
    case "Number":
      return <TextField {...common} type="number" value={typeof value === "number" ? String(value) : ""} onChange={(_event, next) => onChange(next === "" ? null : Number(next))} />;
    case "DateTime":
      return <TextField {...common} type="datetime-local" value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
    case "YesNo":
      return <div className={styles.dynamicFormToggle}>
        <Toggle
          label={field.label}
          aria-required={field.required}
          checked={typeof value === "boolean" ? value : false}
          onText="Có"
          offText="Không"
          disabled={disabled}
          onChange={(_event, checked) => onChange(!!checked)}
        />
        {errorMessage && <span className={styles.validationError} role="alert">{errorMessage}</span>}
      </div>;
    case "User":
      return <TextField {...common} type="email" value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
    case "Url":
    case "AttachmentLink":
      return <TextField {...common} type="url" value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
    case "SingleLine":
    default:
      return <TextField {...common} value={typeof value === "string" ? value : ""} onChange={(_event, next) => onChange(next || "")} />;
  }
};
