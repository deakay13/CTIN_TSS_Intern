import { Icon, Spinner, SpinnerSize } from "@fluentui/react";
import * as React from "react";

import styles from "./PageState.module.scss";

export type PageStateKind = "loading" | "empty" | "error";

export interface IPageStateAction {
  label: string;
  onClick(): void;
}

export interface IPageStateProps {
  kind: PageStateKind;
  message: string;
  action?: IPageStateAction;
}

export const PageState: React.FC<IPageStateProps> = ({ kind, message, action }) => {
  if (kind === "loading") {
    return (
      <div className={styles.state} role="status">
        <Spinner label={message} labelPosition="bottom" size={SpinnerSize.large} />
      </div>
    );
  }

  return (
    <div className={`${styles.state} ${styles[kind]}`} role={kind === "error" ? "alert" : "status"}>
      <div className={styles.iconContainer}>
        <Icon
          className={styles.stateIcon}
          iconName={kind === "error" ? "ErrorBadge" : "Info"}
        />
      </div>
      <p className={styles.message}>{message}</p>
      {action && (
        <button className={styles.actionButton} type="button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
};
