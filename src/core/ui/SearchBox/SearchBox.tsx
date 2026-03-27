import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import formControlStyles from "../styles/FormControls.module.scss";
import styles from "./SearchBox.module.scss";

export interface ISearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export const SearchBox: React.FC<ISearchBoxProps> = ({
  value,
  onChange,
  placeholder = "Tìm kiếm...",
  className,
}) => {
  const wrapperClassName = [styles.searchBox, className]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={wrapperClassName}>
      <Icon iconName="Search" className={styles.searchIcon} />
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={formControlStyles.inputControl}
        style={{ paddingLeft: 38, paddingRight: value ? 36 : 16 }}
      />
      {value && (
        <button
          type="button"
          className={styles.searchClear}
          onClick={() => onChange("")}
        >
          <Icon iconName="Cancel" />
        </button>
      )}
    </div>
  );
};

export default SearchBox;
