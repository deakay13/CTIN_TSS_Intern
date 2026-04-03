import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./InlineAlert.module.scss";

export type InlineAlertType = "error" | "warning" | "info" | "success";

export interface IInlineAlertProps {
  type: InlineAlertType;
  message: string | null | undefined;
  className?: string;
}

const ICON_MAP: Record<InlineAlertType, string> = {
  error: "ErrorBadge",
  warning: "Warning",
  info: "Info",
  success: "CheckMark",
};

export const InlineAlert: React.FC<IInlineAlertProps> = ({
  type,
  message,
  className,
}) => {
  if (!message) return null;

  return (
    <div
      className={`${styles.inlineAlert} ${styles[type]} ${className || ""}`}
      role="alert"
    >
      <div className={styles.iconWrapper}>
        <Icon iconName={ICON_MAP[type]} className={styles.icon} />
      </div>
      <span className={styles.message}>{message}</span>
    </div>
  );
};

export default InlineAlert;
