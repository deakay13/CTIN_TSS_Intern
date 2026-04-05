import * as React from "react";
import { Icon } from "@fluentui/react";
import { InlineAlert } from "@core/ui/InlineAlert";
import styles from "./HomeCell.module.scss";
import type { HomeWidgetSize } from "../../../models/IHomeWidget";

interface IHomeCellProps {
  title: string;
  iconName: string;
  size: HomeWidgetSize;
  isLoading?: boolean;
  errorMessage?: string | null;
  emptyMessage?: string | null;
  onClick?: () => void;
  isAutoHeight?: boolean;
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

const renderBody = (props: IHomeCellProps): React.ReactElement => {
  if (props.isLoading) {
    return renderSkeleton(props.size);
  }
  if (props.errorMessage) {
    return (
      <div className={styles.homeCellBody}>
        <InlineAlert
          type="error"
          message={props.errorMessage}
          className={styles.homeCellAlert}
        />
      </div>
    );
  }
  if (props.emptyMessage) {
    return (
      <div className={styles.homeCellBody}>
        <div className={styles.homeCellEmptyState}>
          <Icon iconName="Inbox" className={styles.homeCellEmptyIcon} />
          <p className={styles.homeCellEmptyText}>{props.emptyMessage}</p>
        </div>
      </div>
    );
  }
  return <div className={styles.homeCellBody}>{props.children}</div>;
};

const renderHeader = (props: IHomeCellProps): React.ReactNode => {
  if (props.isLoading) {
    return (
      <div className={styles.homeCellHeader}>
        <div className={styles.homeCellTitleGroup}>
          <div className={styles.skeletonIcon} />
          <div className={styles.skeletonTitle} />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.homeCellHeader}>
      <div className={styles.homeCellTitleGroup}>
        <span className={styles.homeCellIcon} aria-hidden="true">
          <Icon iconName={props.iconName} />
        </span>
        <h2 className={styles.homeCellHeading}>{props.title}</h2>
      </div>
      {props.onClick ? (
        <span className={styles.homeCellChevron} aria-hidden="true">
          <Icon iconName="ChevronRight" />
        </span>
      ) : null}
    </div>
  );
};

const renderContent = (props: IHomeCellProps): React.ReactElement => (
  <>
    {renderHeader(props)}
    {renderBody(props)}
  </>
);

export const HomeCell: React.FC<IHomeCellProps> = (props) => {
  const sizeClass =
    props.size === "2-cell-horizontal" ? styles.homeCellSize2 : styles.homeCellSize1;
  const className = `${styles.homeCell} ${sizeClass} ${props.onClick ? styles.homeCellInteractive : ""
    } ${props.isLoading ? styles.homeCellLoading : ""} ${props.isAutoHeight ? styles.homeCellAutoHeight : ""
    }`;

  if (props.onClick) {
    return (
      <button type="button" className={className} onClick={props.onClick}>
        {renderContent(props)}
      </button>
    );
  }

  return <article className={className}>{renderContent(props)}</article>;
};
