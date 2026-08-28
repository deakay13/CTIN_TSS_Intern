import * as React from "react";
import { Icon } from "@fluentui/react";
import { Link } from "react-router-dom";

import {
  useMdmNavigationVM,
  type IMdmNavigationItem,
} from "../viewmodels/useMdmNavigationVM";
import styles from "../styles/MdmNavigation.module.scss";

export interface IMdmSectionNavProps {
  readonly items: readonly IMdmNavigationItem[];
}

export const MdmSectionNav: React.FC<IMdmSectionNavProps> = ({ items }) => {
  const listRef = React.useRef<HTMLDivElement | null>(null);
  const activeRef = React.useRef<HTMLAnchorElement | null>(null);

  React.useEffect(() => {
    const list = listRef.current;
    const active = activeRef.current;
    if (!list || !active) return;

    const listRect = list.getBoundingClientRect();
    const activeRect = active.getBoundingClientRect();
    if (activeRect.left < listRect.left || activeRect.right > listRect.right) {
      active.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [items]);

  return (
    <nav
      className={styles.sectionNav}
      aria-label="Điều hướng Quản lý dữ liệu nền"
    >
      <div ref={listRef} className={styles.navList}>
        {items.map((item) => (
          <Link
            key={item.key}
            ref={item.isActive ? activeRef : undefined}
            to={item.path}
            aria-current={item.isActive ? "page" : undefined}
            className={`${styles.navLink} ${
              item.isActive ? styles.navLinkActive : ""
            }`}
          >
            <Icon aria-hidden="true" iconName={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
};

export const MdmPageShell: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const items = useMdmNavigationVM();
  return (
    <div className={styles.shell}>
      <MdmSectionNav items={items} />
      <div className={styles.content}>{children}</div>
    </div>
  );
};
