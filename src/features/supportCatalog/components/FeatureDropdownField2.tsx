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
  menuMaxHeight?: number;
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
  menuMaxHeight = 260,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Filter out any legacy dummy placeholder options like { value: "", label: "Chọn Hãng..." }
  const sanitizedOptions = useMemo(() => {
    return options.filter((opt) => !(opt.value === "" && opt.label.trim().toLowerCase().startsWith("chọn ")));
  }, [options]);

  const selectedOption = useMemo(
    () => sanitizedOptions.find((option) => option.value === value && option.value !== "" && !option.disabled),
    [sanitizedOptions, value]
  );

  const displayVal = useMemo(() => {
    if (isSearching) return searchTerm;
    return selectedOption?.label || value || "";
  }, [isSearching, searchTerm, selectedOption, value]);

  const filteredOptions = useMemo(() => {
    if (!searchable || !isSearching || !searchTerm.trim()) return sanitizedOptions;
    const lowerSearch = removeVietnameseTones(searchTerm.trim().toLowerCase());

    return sanitizedOptions.filter((opt) => {
      if (opt.disabled && opt.value.startsWith("header_")) return false;
      return removeVietnameseTones(opt.label.toLowerCase()).includes(lowerSearch);
    });
  }, [sanitizedOptions, searchable, isSearching, searchTerm]);

  useEffect(() => {
    // Sync search term with selected value when closed
    if (!isOpen) {
      setIsSearching(false);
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
    setIsSearching(false);
    setIsOpen(false);
  };

  const handleToggle = () => {
    if (disabled) return;
    if (!isOpen) {
      setIsSearching(false);
      setSearchTerm(selectedOption?.label || value || "");
    }
    setIsOpen((prev) => !prev);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement | HTMLInputElement>) => {
    if (event.key === "Escape") {
      setIsOpen(false);
      setIsSearching(false);
      setSearchTerm(selectedOption?.label || value || "");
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
                setIsSearching(true);
                if (!isOpen) setIsOpen(true);
                if (allowFreeForm) {
                  onChange(newTerm);
                }
              }}
              onFocus={(e) => {
                if (!disabled) {
                  if (!isOpen) setIsOpen(true);
                  setIsSearching(false);
                  e.currentTarget.select();
                }
              }}
              onClick={() => {
                if (!disabled && !isOpen) {
                  setIsOpen(true);
                  setIsSearching(false);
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
                if (!disabled) {
                  setIsSearching(false);
                  setIsOpen(!isOpen);
                }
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
              setIsSearching(false);
              if (allowFreeForm && searchTerm) {
                onChange(searchTerm);
              } else {
                setSearchTerm(selectedOption?.label || value || "");
              }
            }}
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed={true}
            calloutWidth={containerRef.current?.clientWidth}
            styles={{ calloutMain: { maxHeight: menuMaxHeight, overflow: "hidden", borderRadius: 8 } }}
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
                maxHeight: menuMaxHeight,
                overflowY: "auto",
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
