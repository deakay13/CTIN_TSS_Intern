import * as React from "react";

import styles from "./PageLayout.module.scss";

export interface IPageLayoutProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export const PageLayout: React.FC<IPageLayoutProps> = ({ title, description, actions, children }) => (
  <section className={styles.page} aria-labelledby={`${title}-title`}>
    <header className={styles.header}>
      <div>
        <h1 id={`${title}-title`}>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
    {children}
  </section>
);
