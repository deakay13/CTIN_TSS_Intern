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

export const PageState: React.FC<IPageStateProps> = ({ kind, message, action }) => (
  <div className={`${styles.state} ${styles[kind]}`} role={kind === "error" ? "alert" : "status"}>
    <p>{message}</p>
    {action && <button type="button" onClick={action.onClick}>{action.label}</button>}
  </div>
);
