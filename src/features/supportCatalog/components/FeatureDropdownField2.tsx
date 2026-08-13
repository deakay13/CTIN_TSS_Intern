import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react";

import type { IDropdownOption } from "../../../core/models";
import styles from "../../../core/ui/styles/FormControls.module.scss";
import { cx } from "../../../core/helper/cx";

export interface IDropdownFieldProps {
  label: string;
  required?: boolean;
  value?: string;
  placeholder?: string;
  options: IDropdownOption[];
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  className?: string;
  searchable?: boolean;
  allowFreeForm?: boolean;
  onlyShowOnSearch?: boolean;
}

const removeVietnameseTones = (str: string) => {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D");
};

const DropdownField2: React.FC<IDropdownFieldProps> = ({
  label,
  required,
  value,
  placeholder = "Chọn",
  options,
  error,
  disabled,
  onChange,
  className,
  searchable = false,
  allowFreeForm = false,
  onlyShowOnSearch = false,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value && !option.disabled),
    [options, value]
  );

  const displayVal = useMemo(() => {
    if (isOpen) return searchTerm;
    return selectedOption?.label || value || "";
  }, [isOpen, searchTerm, selectedOption, value]);

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchTerm.trim()) return options;
    const lowerSearch = removeVietnameseTones(searchTerm.trim().toLowerCase());

    return options.filter((opt) => {
      if (opt.disabled && opt.value.startsWith("header_")) return false;
      return removeVietnameseTones(opt.label.toLowerCase()).includes(lowerSearch);
    });
  }, [options, searchable, searchTerm]);

  useEffect(() => {
    // Sync search term with selected value when closed
    if (!isOpen) {
      setSearchTerm(selectedOption?.label || value || "");
    }
  }, [isOpen, selectedOption, value]);

  const controlClassName = cx(
    styles,
    "dropdownControl",
    isOpen && "dropdownControlOpen",
    disabled && "dropdownControlDisabled",
    error && "inputControlError"
  );

  const arrowClassName = cx(
    styles,
    "dropdownArrow",
    isOpen && "dropdownArrowOpen"
  );

  const wrapperClassName = cx(
    styles,
    "fieldGroup",
    className || undefined
  );

  const handleOptionClick = (option: IDropdownOption) => {
    if (option.disabled) return;
    onChange(option.value);
    setSearchTerm(option.label);
    setIsOpen(false);
  };

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      setSearchTerm(selectedOption?.label || value || "");
    }
    setIsOpen((prev) => !prev);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement | HTMLInputElement>) => {
    if (event.key === "Escape") {
      setIsOpen(false);
      return;
    }
    if (!searchable && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      handleToggle();
    }
  };

  return (
    <div className={wrapperClassName}>
      <label className={styles.fieldLabel}>
        {label}
        {required && <span style={{ color: "red", marginLeft: "4px" }}>*</span>}
      </label>
      <div ref={containerRef} className={styles.dropdownField}>
        {searchable ? (
          <div style={{ position: "relative" }}>
            <input
              type="text"
              className={cx(styles, "inputControl", error && "inputControlError")}
              placeholder={placeholder}
              value={displayVal}
              onChange={(e) => {
                const newTerm = e.target.value;
                setSearchTerm(newTerm);
                if (!isOpen) setIsOpen(true);
                if (allowFreeForm) {
                  onChange(newTerm);
                }
              }}
              onFocus={() => {
                if (!disabled && !isOpen) {
                  setIsOpen(true);
                  setSearchTerm(selectedOption?.label || value || "");
                }
              }}
              onClick={() => {
                if (!disabled && !isOpen) {
                  setIsOpen(true);
                  setSearchTerm(selectedOption?.label || value || "");
                }
              }}
              disabled={disabled}
              onKeyDown={handleKeyDown}
            />
            <Icon
              iconName={isOpen ? "ChevronUp" : "ChevronDown"}
              className={arrowClassName}
              style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", cursor: "pointer" }}
              onClick={(e) => {
                e.stopPropagation();
                if (!isOpen) {
                  setSearchTerm(selectedOption?.label || value || "");
                }
                setIsOpen(!isOpen);
              }}
            />
          </div>
        ) : (
          <button
            type="button"
            className={controlClassName}
            onClick={handleToggle}
            onKeyDown={handleKeyDown}
            disabled={disabled}
            aria-haspopup="listbox"
            aria-expanded={isOpen}
          >
            <span
              className={cx(
                styles,
                "dropdownValue",
                !selectedOption && !value && "dropdownPlaceholder"
              )}
            >
              {selectedOption?.label || (!value ? placeholder : value)}
            </span>
            <Icon iconName="ChevronDown" className={arrowClassName} />
          </button>
        )}

        {isOpen && (
          <Callout
            target={containerRef.current}
            onDismiss={() => {
              setIsOpen(false);
              if (allowFreeForm && searchTerm) {
                onChange(searchTerm);
              }
            }}
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed={true}
            calloutWidth={containerRef.current?.clientWidth}
            styles={{ calloutMain: { maxHeight: 260, overflowY: "auto", borderRadius: 8 } }}
            setInitialFocus={false}
          >
            <div
              className={styles.memberSuggestions}
              role="listbox"
              style={{
                position: "static",
                top: "auto",
                border: "none",
                boxShadow: "none",
                maxHeight: "none",
                padding: "8px 0"
              }}
            >
              {filteredOptions.length === 0 && (
                <div
                  className={cx(
                    styles,
                    "memberSuggestionItem",
                    "dropdownOptionDisabled"
                  )}
                  style={{ textAlign: "center", color: "#605e5c", fontSize: "13px", padding: "10px 12px" }}
                >
                  {onlyShowOnSearch && !searchTerm.trim() ? "🔍 Vui lòng nhập từ khóa để tìm kiếm..." : "Không có lựa chọn phù hợp"}
                </div>
              )}

              {filteredOptions.map((option) => {
                const isHeader = option.disabled && option.value.startsWith('header_');
                const optionClassName = cx(
                  styles,
                  "memberSuggestionItem",
                  option.disabled && "dropdownOptionDisabled",
                  option.value === value && !isHeader && "dropdownOptionSelected"
                );

                return (
                  <button
                    key={option.value}
                    type="button"
                    className={optionClassName}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleOptionClick(option)}
                    disabled={option.disabled}
                    style={isHeader ? {
                      fontWeight: 600,
                      color: '#0078d4',
                      backgroundColor: '#f3f2f1',
                      cursor: 'default',
                      fontSize: '12px',
                      paddingTop: '6px',
                      paddingBottom: '6px',
                      borderBottom: '1px solid #e1dfdd'
                    } : undefined}
                  >
                    <span>{option.label}</span>
                  </button>
                );
              })}
            </div>
          </Callout>
        )}
      </div>
      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
};

export default DropdownField2;