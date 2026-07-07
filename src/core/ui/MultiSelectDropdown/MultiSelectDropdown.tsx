import * as React from "react";
import { useState, useMemo } from "react";
import styles from "./MultiSelectDropdown.module.scss";
import { Icon, Callout, DirectionalHint } from "@fluentui/react";
import { useIsMobile } from "@core/hooks";

export interface SearchableOption {
  label: string;
  value: string;
  subtitle?: string;
  level?: number;
  hasChildren?: boolean;
  parentValue?: string;
}

const IndeterminateCheckbox: React.FC<{ checked: boolean; indeterminate?: boolean }> = ({ checked, indeterminate }) => {
  const ref = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => {
    if (ref.current) {
      ref.current.indeterminate = !!indeterminate;
    }
  }, [indeterminate]);
  return (
    <input
      type="checkbox"
      ref={ref}
      className={styles.checkbox}
      checked={checked}
      readOnly
    />
  );
};

interface MultiSelectDropdownProps {
  label?: string;
  placeholder?: string;
  value: string | string[] | null;
  options: SearchableOption[];
  onChange: (value: string | string[] | null) => void;
  noOptionsText?: string;
  disabled?: boolean;
  multiple?: boolean;
  showSelectAll?: boolean;
  selectAllText?: string;
  error?: string;
  required?: boolean;
}

const MultiSelectDropdown: React.FC<MultiSelectDropdownProps> = ({
  label,
  placeholder = "Chọn...",
  value,
  options,
  onChange,
  noOptionsText = "Không có kết quả phù hợp",
  disabled = false,
  multiple = false,
  showSelectAll = false,
  selectAllText = "Chọn tất cả",
  error,
  required,
}) => {
  const isMobile = useIsMobile();
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");

  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const controlRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);

  const handleDismiss = (ev?: any) => {
    if (ev && (ev.type === "click" || ev.type === "touchstart")) {
      const target = ev.target as HTMLElement;
      
      // If the target is no longer in the DOM, it was likely unmounted during the re-render.
      // Do not dismiss the callout.
      if (target && !document.body.contains(target)) {
        return;
      }

      // If clicked inside the menu container, do not dismiss
      if (menuRef.current && menuRef.current.contains(target)) {
        return;
      }

      // If clicked inside the dropdown control wrapper, do not dismiss here
      // (the control's onClick will handle toggling)
      if (controlRef.current && controlRef.current.contains(target)) {
        return;
      }
    }
    setIsOpen(false);
  };



  const selectedValues = useMemo(() => {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  }, [value]);

  const selectedOptions = useMemo(
    () => options.filter((o) => selectedValues.indexOf(o.value) !== -1),
    [options, selectedValues]
  );

  const filteredOptions = useMemo(() => {
    if (!search.trim()) return options;
    const lower = search.toLowerCase();
    return options.filter((o) => {
      const labelLower = o.label.toLowerCase();
      const valueLower = o.value.toLowerCase();
      const subtitleLower = o.subtitle?.toLowerCase() || "";
      return (
        labelLower.indexOf(lower) !== -1 ||
        valueLower.indexOf(lower) !== -1 ||
        subtitleLower.indexOf(lower) !== -1
      );
    });
  }, [options, search]);

  const shouldShowSelectAll = useMemo(() => {
    return multiple && showSelectAll && !search.trim() && options.length > 0;
  }, [multiple, showSelectAll, search, options.length]);

  const isAllSelected = useMemo(() => {
    return selectedValues.length === options.length && options.length > 0;
  }, [selectedValues, options.length]);

  const handleSelectAll = () => {
    if (isAllSelected) {
      onChange(null);
    } else {
      const allValues = options.map((option) => option.value);
      onChange(allValues);
    }
  };

  const isTreeMode = useMemo(() => options.some(o => o.level !== undefined), [options]);

  const optionStates = useMemo(() => {
    const states = new Map<string, { checked: boolean, indeterminate: boolean }>();
    if (!isTreeMode || !multiple) return states;

    const childrenMap = new Map<string, string[]>();
    options.forEach(o => {
      if (o.parentValue !== undefined && o.parentValue !== null) {
        if (!childrenMap.has(o.parentValue)) childrenMap.set(o.parentValue, []);
        childrenMap.get(o.parentValue)!.push(o.value);
      }
    });

    const getState = (val: string): { checked: boolean, indeterminate: boolean } => {
      if (states.has(val)) return states.get(val)!;

      const children = childrenMap.get(val) || [];
      const selfChecked = selectedValues.includes(val);

      if (children.length === 0) {
        const state = { checked: selfChecked, indeterminate: false };
        states.set(val, state);
        return state;
      }

      let allChecked = true;
      let anyChecked = false;
      let anyIndeterminate = false;

      children.forEach(child => {
        const childState = getState(child);
        if (!childState.checked) allChecked = false;
        if (childState.checked) anyChecked = true;
        if (childState.indeterminate) anyIndeterminate = true;
      });

      const checked = allChecked || selfChecked;
      const indeterminate = !checked && (anyChecked || anyIndeterminate || selfChecked);

      const state = { checked, indeterminate };
      states.set(val, state);
      return state;
    };

    options.forEach(o => getState(o.value));
    return states;
  }, [options, selectedValues, isTreeMode, multiple]);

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

  const handleSelect = (option: SearchableOption) => {
    if (multiple) {
      if (isTreeMode) {
        const optionState = optionStates.get(option.value) || { checked: false, indeterminate: false };
        const isCurrentlyChecked = optionState.checked;

        const newValues = new Set(selectedValues);
        const descendants: string[] = [];
        const index = options.findIndex(o => o.value === option.value);

        if (index !== -1) {
          const level = option.level || 0;
          for (let i = index + 1; i < options.length; i++) {
            if ((options[i].level || 0) > level) {
              descendants.push(options[i].value);
            } else {
              break;
            }
          }
        }

        if (isCurrentlyChecked) {
          newValues.delete(option.value);
          descendants.forEach(d => newValues.delete(d));

          let currentParent = option.parentValue;
          while (currentParent) {
            newValues.delete(currentParent);
            const parentOpt = options.find(o => o.value === currentParent);
            currentParent = parentOpt?.parentValue;
          }
        } else {
          newValues.add(option.value);
          descendants.forEach(d => newValues.add(d));

          let currentParent = option.parentValue;
          while (currentParent) {
            const children = options.filter(o => o.parentValue === currentParent).map(o => o.value);
            const allChildrenChecked = children.every(c => newValues.has(c));
            if (allChildrenChecked) {
              newValues.add(currentParent);
              const parentOpt = options.find(o => o.value === currentParent);
              currentParent = parentOpt?.parentValue;
            } else {
              break;
            }
          }
        }
        const valuesArray = Array.from(newValues);
        onChange(valuesArray.length === 0 ? null : valuesArray);
      } else {
        const exists = selectedValues.indexOf(option.value) !== -1;
        const newValues = exists
          ? selectedValues.filter((v) => v !== option.value)
          : selectedValues.concat(option.value);
        onChange(newValues.length === 0 ? null : newValues);
      }
    } else {
      onChange(option.value);
      setIsOpen(false);
      setSearch("");
    }
  };

  const handleClear = () => {
    onChange(null);
    setSearch("");
  };

  const visibleOptions = useMemo(() => {
    if (isTreeMode) {
      if (search.trim()) return filteredOptions;

      const visible: SearchableOption[] = [];
      let skipLevel = -1;

      for (let i = 0; i < filteredOptions.length; i++) {
        const opt = filteredOptions[i];
        if (skipLevel !== -1) {
          if ((opt.level || 0) > skipLevel) continue;
          skipLevel = -1;
        }
        visible.push(opt);
        if (opt.hasChildren && !expandedKeys.has(opt.value)) {
          skipLevel = opt.level || 0;
        }
      }
      return visible;
    }

    // Flat list: Sort selected options to the top
    if (selectedValues.length > 0) {
      return [...filteredOptions].sort((a, b) => {
        const aSelected = selectedValues.includes(a.value);
        const bSelected = selectedValues.includes(b.value);
        if (aSelected && !bSelected) return -1;
        if (!aSelected && bSelected) return 1;
        return 0;
      });
    }

    return filteredOptions;
  }, [filteredOptions, isTreeMode, search, expandedKeys, multiple, selectedValues]);

  const displayText = useMemo(() => {
    if (selectedOptions.length === 0) return null;

    if (!multiple) return selectedOptions[0].label;

    return selectedOptions.length + " mục đã chọn";
  }, [selectedOptions, multiple]);

  const controlClassName = [
    styles.control,
    disabled ? styles.disabled : "",
    error ? styles.controlError : "",
  ]
    .filter(Boolean)
    .join(" ");

  const toggleOpen = (e?: React.MouseEvent) => {
    if (disabled) return;
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    setIsOpen(!isOpen);
  };

  const handleControlKeyDown: React.KeyboardEventHandler<HTMLDivElement> = (
    e
  ) => {
    if (disabled) return;

    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      toggleOpen();
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
      }
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 0);
    }

    if (e.key === "Escape" && isOpen) {
      e.preventDefault();
      setIsOpen(false);
    }
  };

  const calloutWidth = React.useMemo(() => {
    const controlWidth = controlRef.current?.clientWidth || 0;
    if (typeof window === "undefined") return controlWidth;
    return Math.min(controlWidth || window.innerWidth - 24, Math.max(220, window.innerWidth - 24));
  }, [isOpen]);

  return (
    <div className={styles.searchableDropdown} ref={dropdownRef}>
      {label && (
        <label className={styles.label}>
          {label}
          {required && <span style={{ color: "red", marginLeft: "4px" }}>*</span>}
        </label>
      )}

      <div
        ref={controlRef}
        className={controlClassName}
        tabIndex={disabled ? -1 : 0}
        onClick={toggleOpen}
        onKeyDown={handleControlKeyDown}
      >
        <div className={styles.valueContainer}>
          {multiple && selectedOptions.length > 0 ? (
            <div className={styles.tags}>
              {selectedOptions.slice(0, 3).map((opt) => (
                <span key={opt.value} className={styles.tag}>
                  {opt.label}
                  <button
                    type="button"
                    className={styles.tagRemove}
                    onClick={(e) => {
                      e.stopPropagation();
                      const newValues = selectedValues.filter(
                        (v) => v !== opt.value
                      );
                      onChange(newValues.length === 0 ? null : newValues);
                    }}
                  >
                    ×
                  </button>
                </span>
              ))}
              {selectedOptions.length > 3 && (
                <span className={styles.tag} style={{ background: '#e2e8f0', color: '#475569', borderColor: '#cbd5e1' }}>
                  +{selectedOptions.length - 3} mục khác
                </span>
              )}
            </div>
          ) : (
            <div className={styles.value}>
              {displayText ? (
                displayText
              ) : (
                <span className={styles.placeholder}>{placeholder}</span>
              )}
            </div>
          )}
        </div>

        <div className={styles.actions}>
          {selectedOptions.length > 0 && (
            <button
              type="button"
              className={styles.clearBtn}
              onClick={(e) => {
                e.stopPropagation();
                handleClear();
              }}
            >
              ×
            </button>
          )}
          <span
            className={styles.arrow + " " + (isOpen ? styles.arrowOpen : "")}
          >
            <Icon iconName="ChevronDown" />
          </span>
        </div>
      </div>

      {isOpen && (
        <Callout
          target={controlRef.current}
          onDismiss={handleDismiss}
          setInitialFocus={!isMobile}
          directionalHint={DirectionalHint.bottomLeftEdge}
          isBeakVisible={false}
          gapSpace={2}
          preventDismissOnScroll={true}
          layerProps={{ hostId: undefined, styles: { root: { zIndex: 1000000 } } }}
          styles={{
            root: {
              zIndex: 1000000,
            },
            calloutMain: {
              borderRadius: "14px",
              boxShadow: "0 18px 40px rgba(0, 74, 122, 0.18)",
              border: "1px solid rgba(148, 163, 184, 0.28)",
              background: "#ffffff",
              overflow: "hidden",
              maxWidth: "calc(100vw - 24px)",
            },
          }}
        >
          <div
            ref={menuRef}
            className={styles.menu}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: calloutWidth,
              maxWidth: "calc(100vw - 24px)",
              maxHeight: "40vh",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <input
              ref={searchInputRef}
              className={styles.searchInput}
              placeholder="Tìm kiếm..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setIsOpen(false);
                }
              }}
            />

            {shouldShowSelectAll && (
              <div
                className={styles.option + " " + styles.selectAllOption}
                onClick={handleSelectAll}
              >
                <input
                  type="checkbox"
                  className={styles.checkbox}
                  checked={isAllSelected}
                  readOnly
                />
                {selectAllText}
              </div>
            )}

            <div className={styles.options}>
              {visibleOptions.length === 0 ? (
                <div className={styles.noOptions}>{noOptionsText}</div>
              ) : (
                visibleOptions.map((option) => {
                  const isChecked = isTreeMode && multiple
                    ? optionStates.get(option.value)?.checked || false
                    : selectedValues.indexOf(option.value) !== -1;
                  const isIndeterminate = isTreeMode && multiple
                    ? optionStates.get(option.value)?.indeterminate || false
                    : false;

                  // In tree mode, we only apply hierarchy indentation if there isn't an active search
                  const isHierarchyVisible = isTreeMode && !search.trim();
                  const paddingLeft = isHierarchyVisible ? `${16 + (option.level || 0) * 24}px` : "16px";

                  return (
                    <div
                      key={option.value}
                      className={
                        isChecked
                          ? styles.option + " " + styles.optionSelected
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

                        {multiple && (
                          <IndeterminateCheckbox
                            checked={isChecked}
                            indeterminate={isIndeterminate}
                          />
                        )}
                        <div className={styles.optionContent}>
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

      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
};

export default MultiSelectDropdown;
