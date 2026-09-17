import * as React from "react";
import { useState, useMemo, useEffect, useRef } from "react";
import styles from "./SearchableDropdown.module.scss";
import { Icon, Callout, DirectionalHint } from "@fluentui/react";
import { useDebounce } from "@core/hooks";

export interface SearchableOption {
  label: string;
  value: string;
  subtitle?: string;
  email?: string; // For approval flow user info
  departmentName?: string;
  departmentId?: number;
  departmentCode?: string;
  accountId?: number;
  level?: number;
  hasChildren?: boolean;
  parentValue?: string;
}

interface SearchableDropdownProps {
  label?: string;
  required?: boolean;
  placeholder?: string;
  value: string | null;
  options: SearchableOption[];
  onChange: (value: string | null) => void;
  noOptionsText?: string;
  disabled?: boolean;
  onSearch?: (keyword: string) => void;
  debounceMs?: number;
  error?: string;
  className?: string;
}

export const SearchableDropdown: React.FC<SearchableDropdownProps> = ({
  label,
  placeholder = "Chọn...",
  value,
  options,
  onChange,
  noOptionsText = "Không có kết quả phù hợp",
  disabled = false,
  onSearch,
  debounceMs = 300,
  error,
  required,
  className,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const controlRef = useRef<HTMLDivElement>(null);

  const debouncedSearch = useDebounce(search, debounceMs);

  useEffect(() => {
    if (!onSearch) return;
    onSearch(debouncedSearch);
  }, [debouncedSearch, onSearch]);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) || null,
    [options, value]
  );

  const isTreeMode = useMemo(() => options.some(o => o.level !== undefined), [options]);

  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());

  React.useEffect(() => {
    if (!isTreeMode) return;
    const initial = new Set<string>();
    options.forEach(o => {
      if ((o.level === 0 || o.level === undefined) && o.hasChildren) {
        initial.add(o.value);
      }
    });
    setExpandedKeys(initial);
  }, [options, isTreeMode]);

  const toggleExpand = (e: React.MouseEvent, val: string) => {
    e.stopPropagation();
    setExpandedKeys(prev => {
      const next = new Set(prev);
      if (next.has(val)) next.delete(val);
      else next.add(val);
      return next;
    });
  };

  const filteredOptions = useMemo(() => {
    const searchLower = search.trim().toLowerCase();
    let result = options;

    if (searchLower) {
      result = options.filter(
        (o) =>
          o.label.toLowerCase().includes(searchLower) ||
          (o.subtitle && o.subtitle.toLowerCase().includes(searchLower)) ||
          o.value.toLowerCase().includes(searchLower)
      );
    } else if (isTreeMode) {
      const visible: SearchableOption[] = [];
      let skipLevel = -1;

      for (let i = 0; i < options.length; i++) {
        const opt = options[i];
        if (skipLevel !== -1) {
          if ((opt.level || 0) > skipLevel) continue;
          skipLevel = -1;
        }
        visible.push(opt);
        if (opt.hasChildren && !expandedKeys.has(opt.value)) {
          skipLevel = opt.level || 0;
        }
      }
      result = visible;
    }

    // Sort selected option to the top for flat list dropdown
    if (!isTreeMode && value) {
      result = [...result].sort((a, b) => {
        const aSelected = a.value === value;
        const bSelected = b.value === value;
        if (aSelected && !bSelected) return -1;
        if (!aSelected && bSelected) return 1;
        return 0;
      });
    }

    return result;
  }, [options, search, isTreeMode, expandedKeys, value]);

  const handleSelect = (option: SearchableOption) => {
    onChange(option.value);
    setIsOpen(false);
    setSearch("");
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(null);
    setSearch("");
  };

  const wrapperClassName = [styles.searchableDropdown, className]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={wrapperClassName} ref={dropdownRef}>
      {label && (
        <label className={styles.label}>
          {label}
          {required && <span style={{ color: "red", marginLeft: "4px" }}>*</span>}
        </label>
      )}

      <div className={styles.dropdownContainer} ref={controlRef}>
        <div
          className={`${styles.control} ${disabled ? styles.disabled : ""} ${error ? styles.controlError : ""
            }`}
          onClick={() => !disabled && setIsOpen((prev) => !prev)}
        >
          <div className={styles.value}>
            {selectedOption ? (
              selectedOption.label
            ) : (
              <span className={styles.placeholder}>{placeholder}</span>
            )}
          </div>

          <div className={styles.actions}>
            {selectedOption && !disabled && (
              <button
                type="button"
                className={styles.clearBtn}
                onClick={handleClear}
              >
                ×
              </button>
            )}
            <span className={`${styles.arrow} ${isOpen ? styles.arrowOpen : ""}`}>
              <Icon iconName="ChevronDown" />
            </span>
          </div>
        </div>

        {isOpen && (
          <Callout
            target={controlRef}
            isBeakVisible={false}
            onDismiss={() => setIsOpen(false)}
            directionalHint={DirectionalHint.bottomLeftEdge}
            directionalHintFixed={true}
            calloutMaxHeight={500}
            calloutWidth={controlRef.current ? controlRef.current.clientWidth : undefined}
            styles={{ calloutMain: { borderRadius: '14px', border: '1px solid rgba(148, 163, 184, 0.28)', boxShadow: '0 18px 40px rgba(0, 74, 122, 0.18)', overflow: 'hidden' } }}
          >
            <div className={styles.menu}>
              <input
                className={styles.searchInput}
                placeholder="Tìm kiếm..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoFocus
              />
              <div className={styles.options}>
                {filteredOptions.length === 0 ? (
                  <div className={styles.noOptions}>{noOptionsText}</div>
                ) : (
                  filteredOptions.map((option) => {
                    const isHierarchyVisible = isTreeMode && !search.trim();
                    const paddingLeft = isHierarchyVisible ? `${16 + (option.level || 0) * 24}px` : "16px";

                    return (
                      <div
                        key={option.value}
                        className={
                          option.value === value
                            ? `${styles.option} ${styles.optionSelected}`
                            : styles.option
                        }
                        style={{ paddingLeft }}
                        onClick={() => handleSelect(option)}
                      >
                        <div style={{ display: 'flex', alignItems: 'flex-start', flex: 1, minWidth: 0, gap: '8px' }}>
                          {isHierarchyVisible && (
                            <div
                              style={{
                                width: '20px',
                                height: '20px',
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                cursor: option.hasChildren ? 'pointer' : 'default',
                                visibility: option.hasChildren ? 'visible' : 'hidden',
                                marginTop: '2px'
                              }}
                              onClick={(e) => option.hasChildren && toggleExpand(e, option.value)}
                            >
                              <Icon
                                iconName={expandedKeys.has(option.value) ? "ChromeMinimize" : "Add"}
                                style={{ fontSize: '10px', color: '#605e5c', padding: '2px', border: '1px solid #c8c6c4', borderRadius: '2px' }}
                              />
                            </div>
                          )}

                          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                            <div className={styles.optionLabel}>{option.label}</div>
                            {option.subtitle && (
                              <div className={styles.optionSubtitle}>
                                {option.subtitle}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </Callout>
        )}
      </div>

      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
};

export default SearchableDropdown;
