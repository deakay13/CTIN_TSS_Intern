import * as React from "react";
import { useRef } from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react";

import type { IDropdownOption } from "../../../core/models";
import styles from "../../../core/ui/styles/FormControls.module.scss";
import { cx } from "../../../core/helper/cx";
import { useFeatureDropdownSearch, useDropdownWidth } from "./useFeatureDropdownSearch";
import { DropdownMenuSearchInput } from "./DropdownMenuSearchInput";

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
  searchPlaceholder?: string;
  /** When search yields no results, show this option as a fallback (e.g. "Khác") */
  fallbackOption?: { value: string; label: string };
}

const FeatureDropdownField: React.FC<IDropdownFieldProps> = ({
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
  const containerRef = useRef<HTMLDivElement | null>(null);

  const {
    isOpen,
    setIsOpen,
    searchText,
    setSearchText,
    selectedOption,
    filteredOptions,
  } = useFeatureDropdownSearch(options, value, searchable);

  const { menuWidth } = useDropdownWidth(isOpen, containerRef);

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
    setSearchText("");
    setIsOpen(false);
  };

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) setSearchText("");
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
      <label className={styles.fieldLabel}>
        {label}
        {required && <span style={{ color: "red", marginLeft: "4px" }}>*</span>}
      </label>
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
              !selectedOption && !value && "dropdownPlaceholder",
            )}
          >
            {selectedOption?.label || (!value ? placeholder : value)}
          </span>
          <Icon iconName="ChevronDown" className={arrowClassName} />
        </button>

        {isOpen && containerRef.current && (
          <Callout
            target={containerRef.current}
            onDismiss={() => {
              setSearchText("");
              setIsOpen(false);
            }}
            setInitialFocus={false}
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed={true}
            calloutWidth={menuWidth}
            styles={{ calloutMain: { maxHeight: 260, overflow: "hidden", borderRadius: 8 } }}
          >
            {searchable && (
              <DropdownMenuSearchInput
                value={searchText}
                onChange={setSearchText}
                onEscape={() => {
                  setSearchText("");
                  setIsOpen(false);
                }}
                placeholder={searchPlaceholder}
                autoFocus
              />
            )}
            <div
              className={styles.memberSuggestions}
              role="listbox"
              style={{
                position: "static",
                top: "auto",
                border: "none",
                boxShadow: "none",
                maxHeight: searchable ? "204px" : "260px",
                overflowY: "auto",
                padding: "8px 0",
                display: "flex",
                flexDirection: "column",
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
                    {option.label}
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

export default FeatureDropdownField;
