import * as React from "react";
import { Callout, DirectionalHint, Icon } from "@fluentui/react";
import styles from "@core/ui/styles/FormControls.module.scss";
import { cx } from "@core/helper/cx";
import { removeVietnameseTones } from "../useFeatureDropdown";
import { DropdownMenuSearchInput } from "../DropdownMenuSearchInput";

export interface IProjectPoOption {
  key: string;
  text: string;
}

export interface IProjectPoPickerProps {
  options: IProjectPoOption[];
  value: string[];
  onChange: (value: string[]) => void;
  error?: string;
  helperText?: string;
}

export const ProjectPoPicker: React.FC<IProjectPoPickerProps> = ({
  options,
  value,
  onChange,
  error,
  helperText = "Có thể chọn nhiều PO cho cùng một Dự án.",
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [searchTerm, setSearchTerm] = React.useState("");
  const controlRef = React.useRef<HTMLDivElement>(null);
  const normalizedSearchTerm = searchTerm.trim();
  const requiresMoreCharacters = normalizedSearchTerm.length > 0 && normalizedSearchTerm.length < 2;
  const visibleOptions = React.useMemo(() => {
    if (!normalizedSearchTerm) return options;
    const normalizedKeyword = removeVietnameseTones(normalizedSearchTerm.toLowerCase());
    return options.filter((option) => removeVietnameseTones(option.text.toLowerCase()).includes(normalizedKeyword));
  }, [normalizedSearchTerm, options]);

  const closeMenu = () => {
    setIsOpen(false);
    setSearchTerm("");
  };

  const handleControlKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape") {
      closeMenu();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setIsOpen((current) => !current);
    }
  };

  return <div style={{ minWidth: 0 }}>
    <label style={{ display: "block", marginBottom: "6px", fontSize: "14px", fontWeight: 600, color: "#374151" }}>
      Đơn hàng (PO)
    </label>
    <div style={{ position: "relative" }} ref={controlRef}>
      <button
        type="button"
        className={cx(styles, "dropdownControl", isOpen && "dropdownControlOpen", error && "inputControlError")}
        aria-label="Chọn đơn hàng (PO)"
        aria-invalid={Boolean(error)}
        aria-describedby={[helperText ? "project-po-helper" : undefined, error ? "project-po-error" : undefined].filter(Boolean).join(" ") || undefined}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((current) => !current)}
        onKeyDown={handleControlKeyDown}
      >
        <span className={cx(styles, "dropdownValue", value.length === 0 && "dropdownPlaceholder")}>
          {value.length > 0 ? `Đã chọn ${value.length} PO` : "Chọn PO..."}
        </span>
        <Icon iconName="ChevronDown" className={cx(styles, "dropdownArrow", isOpen && "dropdownArrowOpen")} />
      </button>
      {isOpen && (
        <Callout
          target={controlRef.current}
          onDismiss={closeMenu}
          directionalHint={DirectionalHint.bottomLeftEdge}
          directionalHintFixed
          calloutWidth={controlRef.current?.clientWidth}
          setInitialFocus={false}
          styles={{ calloutMain: { maxWidth: "calc(100vw - 24px)", maxHeight: 316, overflow: "hidden", borderRadius: 8 } }}
        >
          <DropdownMenuSearchInput
            value={searchTerm}
            onChange={setSearchTerm}
            onEscape={closeMenu}
            placeholder="Tìm theo mã hoặc tên PO..."
            autoFocus
          />
          <div className={styles.memberSuggestions} role="listbox" style={{ position: "static", maxHeight: 260, padding: "8px 0" }}>
            {requiresMoreCharacters ? (
              <div className={styles.memberSuggestionEmpty}>Nhập ít nhất 2 ký tự để tìm PO.</div>
            ) : visibleOptions.length === 0 ? (
              <div className={styles.memberSuggestionEmpty}>Không tìm thấy PO phù hợp.</div>
            ) : visibleOptions.map((option) => {
              const isSelected = value.includes(option.key);
              return <button
                key={option.key}
                type="button"
                className={cx(styles, "memberSuggestionItem", isSelected && "dropdownOptionSelected")}
                onClick={() => onChange(isSelected ? value.filter((id) => id !== option.key) : value.concat(option.key))}
                role="option"
                aria-selected={isSelected}
              >
                <input type="checkbox" checked={isSelected} readOnly style={{ margin: "0 8px 0 0" }} />
                <span>{option.text}</span>
              </button>;
            })}
          </div>
        </Callout>
      )}
    </div>
    {helperText && <div id="project-po-helper" style={{ color: "#605e5c", fontSize: "12px", marginTop: "4px" }}>{helperText}</div>}
    {error && <div id="project-po-error" role="alert" style={{ color: "#a80000", fontSize: "12px", marginTop: "4px" }}>{error}</div>}
  </div>;
};

