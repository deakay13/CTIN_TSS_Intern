import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import formControlStyles from "../styles/FormControls.module.scss";
import styles from "./SearchBox.module.scss";

export interface ISearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  collapsible?: boolean;
  loading?: boolean;
}

export const SearchBox: React.FC<ISearchBoxProps> = ({
  value,
  onChange,
  placeholder = "Tìm kiếm...",
  className,
  collapsible = false,
  loading = false,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const isExpanded = !collapsible || isOpen || !!value.trim();

  React.useEffect(() => {
    if (collapsible && isOpen) {
      inputRef.current?.focus();
    }
  }, [collapsible, isOpen]);

  const wrapperClassName = [
    styles.searchBox,
    className,
    collapsible && styles.searchBoxCollapsible,
    collapsible && (isExpanded ? styles.searchBoxExpanded : styles.searchBoxCollapsed),
  ]
    .filter(Boolean)
    .join(" ");

  const handleClear = (): void => {
    if (value) {
      onChange("");
      inputRef.current?.focus();
    } else if (collapsible) {
      setIsOpen(false);
    }
  };

  if (collapsible && !isExpanded) {
    return (
      <div className={wrapperClassName}>
        <button
          type="button"
          className={styles.searchToggle}
          onClick={() => setIsOpen(true)}
          aria-label={placeholder}
          title={placeholder}
        >
          <Icon iconName="Search" />
        </button>
      </div>
    );
  }

  return (
    <div className={wrapperClassName}>
      {loading
        ? <span aria-hidden="true" className={styles.searchLoadingIcon} />
        : <Icon iconName="Search" className={styles.searchIcon} />}
      <input
        ref={inputRef}
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (collapsible && e.key === "Escape") {
            if (value) {
              onChange("");
            } else {
              setIsOpen(false);
            }
          }
        }}
        className={formControlStyles.inputControl}
        style={{ paddingLeft: 38, paddingRight: value || collapsible ? 36 : 16 }}
      />
      {(value || collapsible) && (
        <button
          type="button"
          className={styles.searchClear}
          onClick={handleClear}
          aria-label={value ? "Xóa tìm kiếm" : "Thu gọn tìm kiếm"}
          title={value ? "Xóa tìm kiếm" : "Thu gọn"}
        >
          <Icon iconName="Cancel" />
        </button>
      )}
    </div>
  );
};

export default SearchBox;
