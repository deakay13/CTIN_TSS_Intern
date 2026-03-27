import * as React from "react";
import styles from "./StatusBadge.module.scss";

export type StatusVariant = "warning" | "info" | "success" | "error";

interface StatusBadgeProps {
  label: string;
  variant: StatusVariant;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  variant,
}) => {
  return (
    <span className={`${styles.badge} ${styles[variant]}`}>
      <span className={styles.dot} />
      {label}
    </span>
  );
};

export default StatusBadge;
