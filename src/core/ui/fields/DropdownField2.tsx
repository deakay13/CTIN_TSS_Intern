import * as React from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import type { IDropdownOption } from "../../models";
import styles from "../styles/FormControls.module.scss";
import { cx } from "@core/helper/cx";

export interface IDropdownFieldProps {
  label: string;
  value?: string;
  placeholder?: string;
  options: IDropdownOption[];
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
  className?: string;
  searchable?: boolean;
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
  value,
  placeholder = "Chọn",
  options,
  error,
  disabled,
  onChange,
  className,
  searchable = false,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchTerm.trim()) return options;
    const lowerSearch = removeVietnameseTones(searchTerm.trim().toLowerCase());

    return options.filter((opt) => {
      if (opt.disabled && opt.value.startsWith("header_")) return false;
      return removeVietnameseTones(opt.label.toLowerCase()).includes(
        lowerSearch
      );
    });
  }, [options, searchable, searchTerm]);

  const selectedOption = useMemo(
    () => options.find((option) => option.value === value && !option.disabled),
    [options, value]
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setSearchTerm("");
      }
    };

    window.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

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
    "fieldGroup", // class mặc định của component
    className || undefined // cho phép truyền "nonGap", "fieldGroupFull", v.v.
  );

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
      <label className={styles.fieldLabel}>{label}</label>
      <div ref={containerRef} className={styles.dropdownField}>
        {searchable ? (
          <div style={{ position: "relative" }}>
            <input
              type="text"
              className={cx(styles, "inputControl", error && "inputControlError")}
              placeholder={placeholder}
              value={isOpen ? searchTerm : (selectedOption?.label || "")}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                if (!isOpen) setIsOpen(true);
              }}
              onClick={() => {
                if (!isOpen) {
                  setIsOpen(true);
                  setSearchTerm("");
                }
              }}
              disabled={disabled}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setIsOpen(false);
                }
              }}
            />
            <Icon
              iconName={isOpen ? "ChevronUp" : "ChevronDown"}
              className={arrowClassName}
              style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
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
                (!selectedOption || !value || value === "All" || value === "all") && "dropdownPlaceholder"
              )}
            >
              {selectedOption?.label || (!value ? placeholder : value)}
            </span>
            <Icon iconName="ChevronDown" className={arrowClassName} />
          </button>
        )}

        {isOpen && (
          <div className={styles.memberSuggestions} role="listbox">


            {filteredOptions.length === 0 && (
              <div
                className={cx(
                  styles,
                  "memberSuggestionItem",
                  "dropdownOptionDisabled"
                )}
              >
                Không có lựa chọn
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
                  role="option"
                  aria-selected={option.value === value && !isHeader}
                  style={isHeader ? {
                    fontWeight: 600,
                    fontSize: '12px',
                    color: '#605e5c',
                    backgroundColor: '#faf9f8',
                    cursor: 'default',
                    padding: '8px 12px',
                    textAlign: 'center'
                  } : undefined}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
};

export default DropdownField2;