import * as React from "react";
import { Callout, DirectionalHint, Icon } from "@fluentui/react";

import { cx } from "@core/helper/cx";
import controlStyles from "@core/ui/styles/FormControls.module.scss";
import type { ITicketDeviceOption } from "./TicketScopeFields";
import styles from "../../styles/TicketForm.module.scss";

export interface ITicketSerialPickerProps {
  value: string;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  status?: "idle" | "checking" | "found" | "notFound" | "error";
  loadOptions(keyword: string): Promise<readonly ITicketDeviceOption[]>;
  onInputChange(value: string): void;
  onCommit(serialNumber: string): void;
}

const MIN_SEARCH_LENGTH = 3;

export const TicketSerialPicker: React.FC<ITicketSerialPickerProps> = ({
  value,
  disabled = false,
  required = false,
  error,
  status = "idle",
  loadOptions,
  onInputChange,
  onCommit,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [options, setOptions] = React.useState<readonly ITicketDeviceOption[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [loadError, setLoadError] = React.useState<string>();
  const requestRef = React.useRef(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const inputIdRef = React.useRef(`ticket-serial-${Math.random().toString(36).slice(2)}`);

  React.useEffect(() => {
    const keyword = value.trim();
    const requestId = ++requestRef.current;
    if (!isOpen || disabled || keyword.length < MIN_SEARCH_LENGTH) {
      setOptions([]);
      setIsLoading(false);
      setLoadError(undefined);
      return;
    }
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setLoadError(undefined);
      void loadOptions(keyword).then((loaded) => {
        if (requestRef.current === requestId) setOptions(loaded);
      }).catch(() => {
        if (requestRef.current === requestId) {
          setOptions([]);
          setLoadError("Không thể lọc số sê-ri từ SharePoint. Vui lòng thử lại.");
        }
      }).finally(() => {
        if (requestRef.current === requestId) setIsLoading(false);
      });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [disabled, isOpen, loadOptions, value]);

  const commit = (serialNumber: string): void => {
    const normalized = serialNumber.trim();
    if (!normalized) return;
    onInputChange(normalized);
    setIsOpen(false);
    onCommit(normalized);
  };

  return (
    <div className={controlStyles.fieldGroup}>
      <label className={controlStyles.fieldLabel} htmlFor={inputIdRef.current}>Số sê-ri {required ? <span aria-hidden="true" style={{ color: "#a4262c" }}> *</span> : null}</label>
      <div className={`${controlStyles.dropdownField} ${styles.serialPickerControl}`}>
        <input
          ref={inputRef}
          id={inputIdRef.current}
          type="text"
          role="combobox"
          className={cx(controlStyles, "inputControl", error && "inputControlError")}
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={`${inputIdRef.current}-listbox`}
          aria-label="Nhập hoặc chọn số sê-ri"
          autoComplete="off"
          disabled={disabled || status === "checking"}
          placeholder="Nhập ít nhất 3 ký tự để lọc..."
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(event) => { onInputChange(event.target.value); setIsOpen(true); }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit(value);
            } else if (event.key === "Escape") {
              setIsOpen(false);
            }
          }}
        />
        <Icon iconName={status === "checking" ? "Sync" : "ChevronDown"} className={`${controlStyles.dropdownArrow} ${styles.serialPickerIcon}`} />

        {isOpen && !disabled && value.trim().length >= MIN_SEARCH_LENGTH && (
          <Callout
            target={inputRef.current}
            onDismiss={() => setIsOpen(false)}
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed
            calloutWidth={inputRef.current?.clientWidth}
            setInitialFocus={false}
            styles={{ calloutMain: { maxWidth: "calc(100vw - 24px)", borderRadius: 8 } }}
          >
            <div id={`${inputIdRef.current}-listbox`} role="listbox" className={controlStyles.memberSuggestions} style={{ position: "static", maxHeight: 260, padding: "8px 0" }}>
              {isLoading && <div className={controlStyles.memberSuggestionLoading}>Đang lọc số sê-ri...</div>}
              {!isLoading && loadError && <div role="alert" className={controlStyles.memberSuggestionLoading}>{loadError}</div>}
              {!isLoading && !loadError && options.length === 0 && (
                <div className={controlStyles.memberSuggestionLoading}>Không có số sê-ri phù hợp.</div>
              )}
              {options.map((option) => {
                const serial = option.serial || option.serialNumber || "";
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={serial === value}
                    className={cx(controlStyles, "memberSuggestionItem", serial === value && "dropdownOptionSelected")}
                    onClick={() => commit(serial)}
                    style={{ display: "block", textAlign: "left" }}
                  >
                    <strong style={{ display: "block" }}>{serial}</strong>
                    <span style={{ display: "block", marginTop: 2, color: "#605e5c", fontSize: 12 }}>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </Callout>
        )}
      </div>
      {error && <span className={controlStyles.fieldError}>{error}</span>}
    </div>
  );
};
