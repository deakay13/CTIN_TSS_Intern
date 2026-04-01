import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "../pages/HomePage.module.scss";
import type { HomeWidgetSize } from "./homeDashboard.types";

interface IHomeCellProps {
  title: string;
  iconName: string;
  size: HomeWidgetSize;
  isLoading?: boolean;
  onClick?: () => void;
  children?: React.ReactNode;
}

const renderSkeleton = (size: HomeWidgetSize): React.ReactElement => (
  <div className={styles.homeCellBody}>
    <div className={styles.skeletonMetric} />
    <div className={styles.skeletonLineShort} />
    {size === "2-cell-horizontal" ? (
      <div className={styles.skeletonList}>
        <div className={styles.skeletonLine} />
        <div className={styles.skeletonLine} />
        <div className={styles.skeletonLine} />
      </div>
    ) : (
      <div className={styles.skeletonLine} />
    )}
  </div>
);

const renderContent = ({
  title,
  iconName,
  size,
  isLoading,
  onClick,
  children,
}: IHomeCellProps): React.ReactElement => (
  <>
    <div className={styles.homeCellHeader}>
      <div className={styles.homeCellTitleGroup}>
        <span className={styles.homeCellIcon} aria-hidden="true">
          <Icon iconName={iconName} />
        </span>
        <h2 className={styles.homeCellHeading}>{title}</h2>
      </div>
      {onClick ? (
        <span className={styles.homeCellChevron} aria-hidden="true">
          <Icon iconName="ChevronRight" />
        </span>
      ) : null}
    </div>
    {isLoading ? renderSkeleton(size) : <div className={styles.homeCellBody}>{children}</div>}
  </>
);

export const HomeCell: React.FC<IHomeCellProps> = (props) => {
  const sizeClass =
    props.size === "2-cell-horizontal" ? styles.homeCellSize2 : styles.homeCellSize1;
  const className = `${styles.homeCell} ${sizeClass} ${
    props.onClick ? styles.homeCellInteractive : ""
  } ${props.isLoading ? styles.homeCellLoading : ""}`;

  if (props.onClick) {
    return (
      <button type="button" className={className} onClick={props.onClick}>
        {renderContent(props)}
      </button>
    );
  }

  return <article className={className}>{renderContent(props)}</article>;
};
