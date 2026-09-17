import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react";

import { cx } from "@core/helper/cx";
import controlStyles from "@core/ui/styles/FormControls.module.scss";
import styles from "../../styles/TicketForm.module.scss";

export interface ITicketRequesterEmailOption {
  email: string;
  label: string;
}

export interface ITicketRequesterEmailFieldProps {
  value: string;
  options: readonly ITicketRequesterEmailOption[];
  disabled?: boolean;
  required?: boolean;
  error?: string;
  placeholder?: string;
  className?: string;
  onAddEmailSuggestion?(): void;
  onChange(value: string, selectedOption?: ITicketRequesterEmailOption): void;
}

const MAX_VISIBLE_OPTIONS = 20;

/** Editable combobox: pick a customer email or type a free-form one, styled like the app's DropdownField. */
export const TicketRequesterEmailField: React.FC<ITicketRequesterEmailFieldProps> = ({
  value,
  options,
  disabled = false,
  required = false,
  error,
  placeholder = "Chọn từ danh sách gợi ý hoặc nhập email...",
  className,
  onAddEmailSuggestion,
  onChange,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [menuWidth, setMenuWidth] = React.useState(0);
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const inputIdRef = React.useRef(`ticket-requester-email-${Math.random().toString(36).slice(2)}`);

  React.useEffect(() => {
    if (isOpen && containerRef.current) setMenuWidth(containerRef.current.clientWidth);
  }, [isOpen]);

  const normalizedValue = value.trim().toLowerCase();
  const filteredOptions = React.useMemo(() => {
    const search = normalizedValue;
    const matching = !search
      ? options
      : options.filter((option) => option.email.toLowerCase().includes(search) || option.label.toLowerCase().includes(search));
    return matching.slice(0, MAX_VISIBLE_OPTIONS);
  }, [options, normalizedValue]);

  const open = (): void => {
    if (disabled) return;
    setIsOpen(true);
  };

  const close = (): void => setIsOpen(false);

  const selectOption = (option: ITicketRequesterEmailOption): void => {
    onChange(option.email, option);
    close();
    inputRef.current?.focus();
  };

  return (
    <div className={cx(controlStyles, "fieldGroup", className)}>
      <label className={controlStyles.fieldLabel} htmlFor={inputIdRef.current}>
        Email người yêu cầu {required ? <span aria-hidden="true" style={{ color: "#a4262c" }}> *</span> : null}
      </label>
      <div ref={containerRef} className={controlStyles.dropdownField} style={{ minWidth: 0, width: "100%", boxSizing: "border-box" }}>
        <div
          className={cx(
            controlStyles,
            "dropdownControl",
            isOpen && "dropdownControlOpen",
            disabled && "dropdownControlDisabled",
            error && "inputControlError",
          )}
          onClick={() => {
            open();
            inputRef.current?.focus();
          }}
          style={{ minWidth: 0, boxSizing: "border-box" }}
        >
          <input
            id={inputIdRef.current}
            ref={inputRef}
            aria-autocomplete="list"
            aria-controls={`${inputIdRef.current}-listbox`}
            aria-describedby={error ? `${inputIdRef.current}-error` : undefined}
            aria-expanded={isOpen}
            aria-invalid={Boolean(error)}
            aria-label="Email người yêu cầu"
            autoComplete="off"
            className={controlStyles.dropdownValue}
            disabled={disabled}
            onChange={(event) => {
              onChange(event.target.value);
              open();
            }}
            onFocus={open}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                close();
              }
            }}
            placeholder={placeholder}
            style={{ border: "none", outline: "none", background: "transparent", padding: 0, font: "inherit", color: "inherit", minWidth: 0, width: "100%" }}
            type="email"
            value={value}
          />
          {Boolean(value && !disabled) && (
            <button
              aria-label="Xóa email người yêu cầu"
              className={styles.requesterEmailClear}
              onClick={(event) => {
                event.stopPropagation();
                onChange("");
                open();
                inputRef.current?.focus();
              }}
              onMouseDown={(event) => {
                event.preventDefault();
              }}
              title="Xóa email người yêu cầu"
              type="button"
            >
              <Icon aria-hidden="true" iconName="Cancel" style={{ fontSize: 11 }} />
            </button>
          )}
          <Icon
            aria-hidden="true"
            className={cx(controlStyles, "dropdownArrow", isOpen && "dropdownArrowOpen")}
            iconName={isOpen ? "ChevronUp" : "ChevronDown"}
          />
        </div>

        {isOpen && !disabled && containerRef.current && (
          <Callout
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed
            gapSpace={6}
            isBeakVisible={false}
            onDismiss={close}
            setInitialFocus={false}
            styles={{
              root: { boxShadow: "none", border: "none" },
              calloutMain: { overflow: "visible", background: "transparent", borderRadius: 0, maxWidth: "calc(100vw - 24px)" },
            }}
            target={containerRef.current}
          >
            <div
              className={controlStyles.memberSuggestions}
              id={`${inputIdRef.current}-listbox`}
              role="listbox"
              style={{
                position: "static",
                width: menuWidth || undefined,
                maxWidth: "calc(100vw - 24px)",
                maxHeight: 280,
                padding: 0,
                boxSizing: "border-box",
                overflowX: "hidden",
                overflowY: "hidden",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {onAddEmailSuggestion && (
                <div
                  style={{
                    borderBottom: "1px solid #e2e8f0",
                    padding: "6px 8px",
                    background: "#ffffff",
                    boxSizing: "border-box",
                    width: "100%",
                    flexShrink: 0,
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onAddEmailSuggestion();
                    }}
                    onMouseDown={(event) => event.preventDefault()}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      width: "100%",
                      padding: "8px 12px",
                      fontSize: 13,
                      fontWeight: 600,
                      color: "#0078d4",
                      background: "transparent",
                      border: "none",
                      borderRadius: 4,
                      cursor: "pointer",
                      textAlign: "left",
                      boxSizing: "border-box",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = "#f1f5f9"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    <Icon aria-hidden="true" iconName="Add" style={{ fontSize: 13 }} />
                    Thêm gợi ý Email mới
                  </button>
                </div>
              )}

              <div
                style={{
                  overflowY: "auto",
                  overflowX: "hidden",
                  flex: 1,
                  maxHeight: 220,
                  padding: "4px 0",
                  boxSizing: "border-box",
                }}
              >
                {filteredOptions.length === 0 && (
                  <div
                    role="status"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "20px 16px",
                      textAlign: "center",
                      boxSizing: "border-box",
                      width: "100%",
                      cursor: "default",
                      userSelect: "none",
                    }}
                  >
                    <Icon
                      aria-hidden="true"
                      iconName={value.trim() ? "SearchData" : "MailAlert"}
                      style={{
                        fontSize: 28,
                        width: 28,
                        height: 28,
                        lineHeight: "28px",
                        color: "#94a3b8",
                        marginBottom: 8,
                      }}
                    />
                    <span
                      style={{
                        fontSize: 13,
                        color: "#64748b",
                        lineHeight: "18px",
                        fontWeight: 500,
                        textAlign: "center",
                      }}
                    >
                      {value.trim() ? "Không tìm thấy gợi ý phù hợp" : "Chưa có gợi ý Email nào"}
                    </span>
                  </div>
                )}
                {filteredOptions.map((option) => (
                  <button
                    aria-selected={option.email.toLowerCase() === normalizedValue}
                    className={cx(
                      controlStyles,
                      "memberSuggestionItem",
                      option.email.toLowerCase() === normalizedValue && "dropdownOptionSelected",
                    )}
                    key={option.email}
                    onClick={() => selectOption(option)}
                    onMouseDown={(event) => event.preventDefault()}
                    role="option"
                    style={{ boxSizing: "border-box", width: "100%" }}
                    type="button"
                  >
                    <strong style={{ display: "block" }}>{option.email}</strong>
                    <span style={{ display: "block", marginTop: 2, color: "#605e5c", fontSize: 12 }}>{option.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </Callout>
        )}
      </div>
      {error && <span className={controlStyles.fieldError} id={`${inputIdRef.current}-error`}>{error}</span>}
    </div>
  );
};
