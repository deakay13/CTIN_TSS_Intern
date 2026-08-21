import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import styles from "../styles/MdmNavigation.module.scss";

export interface IMdmLockedRelationFieldProps {
  readonly label: string;
  readonly value: string;
}

export const MdmLockedRelationField: React.FC<IMdmLockedRelationFieldProps> = ({
  label,
  value,
}) => (
  <div className={styles.lockedField} role="group" aria-label={label}>
    <p className={styles.lockedFieldLabel}>{label}</p>
    <p className={styles.lockedFieldValue}>
      <Icon aria-hidden="true" iconName="Lock" />
      {value}
    </p>
    <p className={styles.lockedFieldHelp}>Được chọn từ bước trước</p>
  </div>
);
