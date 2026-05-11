import * as React from "react";
import styles from "./EmptyState.module.scss";

export interface IEmptyStateProps {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}

const DefaultIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 21L15 15M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10Z" />
    <path d="M10 10C10 10 10 10 10 10ZM10 10V10ZM10 10H10Z" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
  </svg>
);

export const EmptyState: React.FC<IEmptyStateProps> = ({
  title = "Không có dữ liệu",
  description = "Thử thay đổi bộ lọc hoặc thêm mới để xem dữ liệu.",
  icon,
  action,
}) => {
  return (
    <div className={styles.emptyState}>
      <div className={styles.icon}>{icon || <DefaultIcon />}</div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
};
