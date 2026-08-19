import * as React from "react";

import styles from "../../styles/SlaFlowShell.module.scss";

export interface ISlaReviewItem {
  label: string;
  value: React.ReactNode;
}

export const SlaReviewGrid: React.FC<{
  items: readonly ISlaReviewItem[];
}> = ({ items }) => (
  <dl className={styles.reviewGrid}>
    {items.map((item) => (
      <div key={item.label}>
        <dt>{item.label}</dt>
        <dd>{item.value}</dd>
      </div>
    ))}
  </dl>
);
