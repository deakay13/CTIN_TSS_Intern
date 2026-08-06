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
      <div className={`${styles.state} ${styles.loading}`} role="status">
        <Spinner label={message} labelPosition="right" size={SpinnerSize.medium} />
      </div>
    );
  }

  return (
    <div className={`${styles.state} ${styles[kind]}`} role={kind === "error" ? "alert" : "status"}>
      <Icon
        className={styles.stateIcon}
        iconName={kind === "error" ? "ErrorBadge" : "Info"}
      />
      <p>{message}</p>
      {action && (
        <button className={styles.actionButton} type="button" onClick={action.onClick}>
          {action.label}
        </button>
      )}
    </div>
  );
};
