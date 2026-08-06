import { Icon } from "@fluentui/react";
import * as React from "react";
import styles from "./EmptyState.module.scss";

export interface IEmptyStateProps {
  readonly title?: string;
  readonly description?: string;
  readonly icon?: React.ReactNode;
  readonly iconName?: string;
  readonly action?: React.ReactNode;
  readonly compact?: boolean;
  readonly className?: string;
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
  iconName,
  action,
  compact = false,
  className = "",
}) => {
  const containerClass = `${styles.emptyState} ${compact ? styles.compact : ""} ${className}`.trim();
  const fluentIconClass = `${styles.icon} ${compact ? styles.iconCompact : ""}`.trim();

  const renderedIcon = iconName ? (
    <Icon aria-hidden className={fluentIconClass} iconName={iconName} />
  ) : (
    icon || <div className={styles.svgIcon}><DefaultIcon /></div>
  );

  return (
    <div className={containerClass} role="status">
      <div className={styles.iconWrapper}>{renderedIcon}</div>
      <h3 className={styles.title}>{title}</h3>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </div>
  );
};

export default EmptyState;
