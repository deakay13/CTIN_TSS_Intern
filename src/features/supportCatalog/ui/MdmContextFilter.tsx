import * as React from "react";
import { Icon } from "@fluentui/react";

import styles from "../styles/MdmNavigation.module.scss";

export interface IMdmContextFilterProps {
  readonly message: string;
  readonly invalid?: boolean;
  readonly hasMatches: boolean;
  readonly onClear: () => void;
}

export const MdmContextFilter: React.FC<IMdmContextFilterProps> = ({
  message,
  invalid = false,
  hasMatches,
  onClear,
}) => (
  <div
    className={`${styles.contextFilter} ${
      invalid ? styles.contextFilterInvalid : ""
    }`}
    role={invalid ? "alert" : "status"}
    aria-live="polite"
  >
    <span className={styles.contextMessage}>
      <Icon
        aria-hidden="true"
        iconName={invalid ? "Warning" : "FilterSolid"}
      />
      <span>{invalid ? "Liên kết bộ lọc không hợp lệ." : message}</span>
    </span>
    <button type="button" className={styles.clearButton} onClick={onClear}>
      {invalid || !hasMatches ? "Xem tất cả" : "Xóa bộ lọc"}
    </button>
  </div>
);
