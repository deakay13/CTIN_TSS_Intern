import * as React from "react";
import { Icon } from "@fluentui/react";
import { Link } from "react-router-dom";

import styles from "../styles/MdmNavigation.module.scss";

export interface IMdmRecordLinkProps {
  readonly to?: string;
  readonly ariaLabel: string;
  readonly children: React.ReactNode;
}

export const MdmRecordLink: React.FC<IMdmRecordLinkProps> = ({
  to,
  ariaLabel,
  children,
}) => {
  if (!to) return <span className={styles.recordText}>{children}</span>;

  return (
    <Link
      to={to}
      aria-label={ariaLabel}
      className={styles.recordLink}
      onClick={(event) => event.stopPropagation()}
    >
      <span>{children}</span>
      <Icon aria-hidden="true" iconName="ChevronRightSmall" />
    </Link>
  );
};
