import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react";

import type { IDropdownOption } from "../../models";
import styles from "../styles/FormControls.module.scss";
import { cx } from "@core/helper/cx";

export interface IDropdownFieldProps {
  label?: string;
  required?: boolean;
  value?: string;
  placeholder?: string;
  options: IDropdownOption[];
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  className?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  /** When search yields no results, show this option as a fallback (e.g. "Khác") */
  fallbackOption?: { value: string; label: string };
}

const DropdownField: React.FC<IDropdownFieldProps> = ({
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
  searchPlaceholder = "Tìm kiếm...",
  fallbackOption,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchText, setSearchText] = useState<string>("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [width, setWidth] = useState<number>(0);
  const menuWidth = useMemo(() => {
    if (typeof window === "undefined") return width;
    return Math.min(width || window.innerWidth - 24, Math.max(180, window.innerWidth - 24));
  }, [width]);

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value),
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchText.trim()) return options;
    const search = searchText.toLowerCase();
    return options.filter((option) =>
      option.label.toLowerCase().includes(search)
      || option.subtitle?.toLowerCase().includes(search),
    );
  }, [options, searchText, searchable]);

  useEffect(() => {
    if (isOpen && containerRef.current) {
      setWidth(containerRef.current.clientWidth);
      if (searchable) {
        const timer = setTimeout(() => {
          searchInputRef.current?.focus();
        }, 50);
        return () => clearTimeout(timer);
      }
    } else {
      setSearchText("");
    }
  }, [isOpen, searchable]);

  const controlClassName = cx(
    styles,
    "dropdownControl",
    isOpen && "dropdownControlOpen",
    disabled && "dropdownControlDisabled",
    error && "inputControlError",
  );

  const arrowClassName = cx(
    styles,
    "dropdownArrow",
    isOpen && "dropdownArrowOpen",
  );

  const wrapperClassName = cx(styles, "fieldGroup", className || undefined);

  const handleOptionClick = (option: IDropdownOption) => {
    if (option.disabled) return;
    onChange(option.value);
    setIsOpen(false);
  };

  const handleToggle = () => {
    if (disabled) return;
    setIsOpen((prev) => !prev);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") {
      setIsOpen(false);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleToggle();
    }
  };

  return (
    <div className={wrapperClassName}>
      {label && (
        <label className={styles.fieldLabel}>
          {label}
          {required && <span style={{ color: "red", marginLeft: "4px" }}>*</span>}
        </label>
      )}
      <div ref={containerRef} className={styles.dropdownField}>
        <button
          type="button"
          className={controlClassName}
          aria-label={label}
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
              (!selectedOption || !value || value === "All" || value === "all") && "dropdownPlaceholder",
            )}
          >
            {selectedOption?.label || (!value ? placeholder : value)}
          </span>
          {selectedOption?.badge && <span className={styles.dropdownBadge}>{selectedOption.badge}</span>}
          <Icon iconName="ChevronDown" className={arrowClassName} />
        </button>

        {isOpen && containerRef.current && (
          <Callout
            target={containerRef.current}
            onDismiss={() => setIsOpen(false)}
            setInitialFocus={Boolean(searchable)}
            onPositioned={() => {
              if (searchable) {
                searchInputRef.current?.focus();
              }
            }}
            directionalHint={DirectionalHint.bottomLeftEdge}
            isBeakVisible={false}
            gapSpace={6}
            styles={{
              root: {
                boxShadow: "none",
                border: "none",
              },
              calloutMain: {
                overflow: "visible",
                background: "transparent",
                borderRadius: 0,
                maxWidth: "calc(100vw - 24px)",
              },
            }}
          >
            <div
              className={styles.memberSuggestions}
              style={{
                position: "static",
                top: "auto",
                left: "auto",
                right: "auto",
                marginTop: 0,
                width: menuWidth,
                maxWidth: "calc(100vw - 24px)",
                maxHeight: "none",
                overflow: "hidden",
                display: "flex",
                flexDirection: "column",
                padding: 0,
              }}
            >
              {searchable && (
                <div
                  style={{
                    padding: "8px 12px",
                    borderBottom: "1px solid #edebe9",
                    flexShrink: 0,
                    background: "#fdfdfd",
                  }}
                >
                  <input
                    ref={(el) => {
                      searchInputRef.current = el;
                      if (el) {
                        requestAnimationFrame(() => el.focus());
                      }
                    }}
                    autoFocus={searchable}
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder={searchPlaceholder}
                    style={{
                      width: "100%",
                      boxSizing: "border-box",
                      padding: "8px 12px",
                      border: "1px solid #8a8886",
                      borderRadius: "6px",
                      fontSize: "14px",
                      outline: "none",
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setIsOpen(false);
                      }
                    }}
                  />
                </div>
              )}

              <div
                role="listbox"
                className={styles.optionsList}
                style={{
                  position: "static",
                  border: "none",
                  boxShadow: "none",
                  maxHeight: searchable ? 250 : 260,
                  overflowY: "auto",
                  overflowX: "hidden",
                  padding: "8px 0",
                  flex: "1 1 auto",
                }}
              >
                {filteredOptions.length === 0 && (
                  fallbackOption ? (
                    <button
                      type="button"
                      className={cx(styles, "memberSuggestionItem")}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleOptionClick({ value: fallbackOption.value, label: fallbackOption.label })}
                      role="option"
                      aria-selected={fallbackOption.value === value}
                    >
                      {fallbackOption.label}
                    </button>
                  ) : (
                    <div
                      className={cx(
                        styles,
                        "memberSuggestionItem",
                        "dropdownOptionDisabled",
                      )}
                    >
                      {searchable && searchText
                        ? "Không tìm thấy kết quả"
                        : "Không có lựa chọn"}
                    </div>
                  )
                )}

                {filteredOptions.map((option) => {
                  const optionClassName = cx(
                    styles,
                    "memberSuggestionItem",
                    option.disabled && "dropdownOptionDisabled",
                    option.value === value && "dropdownOptionSelected",
                  );

                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={optionClassName}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => handleOptionClick(option)}
                      disabled={option.disabled}
                      role="option"
                      aria-selected={option.value === value}
                    >
                      <div className={styles.dropdownOptionRow}>
                        <span className={styles.dropdownOptionLabel}>{option.label}</span>
                        {option.badge && <span className={styles.dropdownBadge}>{option.badge}</span>}
                      </div>
                      {option.subtitle && (
                        <span className={styles.dropdownOptionSubtitle}>{option.subtitle}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </Callout>
        )}
      </div>
      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
};
export default DropdownField;
