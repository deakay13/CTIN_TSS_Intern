import * as React from "react";

import styles from "../../styles/SlaManagementPage.module.scss";

export interface ISlaMobileCardField {
  label: string;
  value: React.ReactNode;
}

export interface ISlaMobileCard<T> {
  key: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  status?: React.ReactNode;
  actions?: React.ReactNode;
  fields: readonly ISlaMobileCardField[];
  item: T;
}

export const SlaMobileCardList = <T,>({
  cards,
}: {
  cards: readonly ISlaMobileCard<T>[];
}): React.ReactElement => (
  <div className={styles.slaMobileCards}>
    {cards.map((card) => (
      <article className={styles.slaMobileCard} key={card.key}>
        <div className={styles.slaMobileCardHeader}>
          <div className={styles.slaMobileCardHeading}>
            <strong>{card.title}</strong>
            {card.subtitle && <span>{card.subtitle}</span>}
          </div>
          <div className={styles.slaMobileCardActions}>
            {card.status}
            {card.actions}
          </div>
        </div>
        <div className={styles.slaMobileCardFields}>
          {card.fields.map((field) => (
            <div className={styles.slaMobileCardField} key={field.label}>
              <span>{field.label}</span>
              <strong>{field.value}</strong>
            </div>
          ))}
        </div>
      </article>
    ))}
  </div>
);
