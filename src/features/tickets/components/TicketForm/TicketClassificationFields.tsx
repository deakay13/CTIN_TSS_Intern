import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Callout, DirectionalHint } from "@fluentui/react";
import { Icon } from "@fluentui/react/lib/Icon";

import { cx } from "@core/helper/cx";
import { DropdownField } from "@core/ui/fields";
import coreStyles from "@core/ui/styles/FormControls.module.scss";
import styles from "./TicketForm.module.scss";

export interface ITicketSeverityOption { id: number; code: string; label?: string; }
export interface ITicketPriorityOption { value: string; label: string; }
export interface ITicketTypeOption { value: string; label: string; }

export interface ITicketClassificationValues {
  severityId?: number;
  priority?: string;
  ticketType?: string;
}

export type TicketClassificationField = keyof ITicketClassificationValues;

export interface ITicketClassificationFieldsProps {
  values: ITicketClassificationValues;
  errors: Partial<Record<TicketClassificationField, string>>;
  severities: readonly ITicketSeverityOption[];
  priorities: readonly ITicketPriorityOption[];
  ticketTypes: readonly ITicketTypeOption[];
  disabled?: boolean;
  onChange(field: TicketClassificationField, value: number | string | undefined): void;
}

interface IComboBoxFieldProps {
  label: string;
  required?: boolean;
  value?: string;
  placeholder?: string;
  options: readonly { value: string; label: string }[];
  error?: string;
  disabled?: boolean;
  onChange: (value: string | undefined) => void;
  className?: string;
}

const PriorityComboBoxField: React.FC<IComboBoxFieldProps> = ({
  label,
  required,
  value = "",
  placeholder = "Chọn hoặc nhập Priority...",
  options,
  error,
  disabled,
  onChange,
  className,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [inputValue, setInputValue] = useState<string>(value);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [menuWidth, setMenuWidth] = useState<number>(0);

  useEffect(() => {
    setInputValue(value || "");
  }, [value]);

  useEffect(() => {
    if (isOpen && containerRef.current) {
      setMenuWidth(containerRef.current.clientWidth);
    }
  }, [isOpen]);

  const filteredOptions = useMemo(() => {
    if (!inputValue.trim()) return options;
    const search = inputValue.toLowerCase().trim();
    const matches = options.filter(
      (opt) => opt.label.toLowerCase().includes(search) || opt.value.toLowerCase().includes(search)
    );
    return matches.length > 0 ? matches : options;
  }, [options, inputValue]);

  const controlClassName = cx(
    coreStyles,
    "inputControl",
    isOpen && "inputControlOpen",
    disabled && "inputControlDisabled",
    error && "inputControlError"
  );

  return (
    <div className={cx(coreStyles, "fieldGroup", className || undefined)}>
      <label className={coreStyles.fieldLabel}>
        {label}
        {required && <span style={{ color: "red", marginLeft: "4px" }}>*</span>}
      </label>
      <div ref={containerRef} className={coreStyles.dropdownField} style={{ position: "relative" }}>
        <input
          type="text"
          className={controlClassName}
          style={{ paddingRight: "36px" }}
          disabled={disabled}
          placeholder={placeholder}
          value={inputValue}
          onChange={(e) => {
            const val = e.target.value;
            setInputValue(val);
            onChange(val.trim() ? val : undefined);
            if (!isOpen) setIsOpen(true);
          }}
          onFocus={() => {
            if (!disabled) setIsOpen(true);
          }}
          onClick={() => {
            if (!disabled && !isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setIsOpen(false);
            }
          }}
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => {
            if (!disabled) setIsOpen((prev) => !prev);
          }}
          style={{
            position: "absolute",
            right: "8px",
            top: "50%",
            transform: "translateY(-50%)",
            background: "transparent",
            border: "none",
            cursor: disabled ? "not-allowed" : "pointer",
            padding: "4px 6px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon
            iconName="ChevronDown"
            className={cx(coreStyles, "dropdownArrow", isOpen && "dropdownArrowOpen")}
          />
        </button>

        {isOpen && containerRef.current && (
          <Callout
            target={containerRef.current}
            onDismiss={() => setIsOpen(false)}
            setInitialFocus={false}
            directionalHint={DirectionalHint.bottomLeftEdge}
            isBeakVisible={false}
            gapSpace={4}
            styles={{
              root: { boxShadow: "none", border: "none" },
              calloutMain: {
                overflow: "visible",
                background: "transparent",
                borderRadius: 0,
                maxWidth: "calc(100vw - 24px)",
              },
            }}
          >
            <div
              className={coreStyles.memberSuggestions}
              style={{
                position: "static",
                width: menuWidth || "100%",
                maxWidth: "calc(100vw - 24px)",
                maxHeight: "220px",
                overflowY: "auto",
                padding: "4px 0",
              }}
            >
              {filteredOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={cx(
                    coreStyles,
                    "memberSuggestionItem",
                    option.value === value && "dropdownOptionSelected"
                  )}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    onChange(option.value);
                    setInputValue(option.value);
                    setIsOpen(false);
                  }}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </Callout>
        )}
      </div>
      {error && <span className={coreStyles.fieldError}>{error}</span>}
    </div>
  );
};

/** Classification values; Severity submits its lookup ID rather than a legacy string. */
export const TicketClassificationFields: React.FC<ITicketClassificationFieldsProps> = ({
  values,
  errors,
  severities,
  priorities,
  ticketTypes,
  disabled,
  onChange,
}) => {
  return (
    <fieldset className={styles.section} disabled={disabled}>
      <legend>Phân loại và mức độ xử lý</legend>
      <p className={styles.helper}>Severity được lưu bằng SeverityId lookup. Priority và loại phiếu dùng Choice token (hỗ trợ nhập trực tiếp Fill-in).</p>
      <div className={styles.grid}>
        <DropdownField
          className={styles.selectField}
          disabled={disabled}
          error={errors.severityId}
          label="Severity"
          onChange={(value) => onChange("severityId", value ? Number(value) : undefined)}
          options={severities.map((severity) => ({ value: String(severity.id), label: severity.label || severity.code }))}
          placeholder="Chọn Severity"
          required
          searchable
          value={values.severityId === undefined ? "" : String(values.severityId)}
        />
        <PriorityComboBoxField
          className={styles.selectField}
          disabled={disabled}
          error={errors.priority}
          label="Priority"
          onChange={(val) => onChange("priority", val)}
          options={priorities}
          placeholder="Chọn hoặc nhập Priority..."
          required
          value={values.priority || ""}
        />
        <DropdownField
          className={styles.selectField}
          disabled={disabled}
          error={errors.ticketType}
          label="Loại phiếu"
          onChange={(value) => onChange("ticketType", value || undefined)}
          options={[...ticketTypes]}
          placeholder="Chọn loại phiếu"
          required
          searchable
          value={values.ticketType || ""}
        />
      </div>
    </fieldset>
  );
};


