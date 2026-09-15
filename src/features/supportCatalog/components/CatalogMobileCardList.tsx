import * as React from "react";
import { Icon } from "@fluentui/react";
import { ListEmptyState } from "@core";
import styles from "../styles/CatalogMobileCardList.module.scss";

export interface ICatalogMobileCardField {
  label: string;
  value: React.ReactNode;
}

export interface ICatalogMobileCardAction {
  key: string;
  label: string;
  iconName?: string;
  onClick: () => void;
  isPrimary?: boolean;
  disabled?: boolean;
}

export interface ICatalogMobileCard {
  key: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  status?: React.ReactNode;
  actions?: React.ReactNode;
  footerActions?: readonly ICatalogMobileCardAction[];
  fields: readonly ICatalogMobileCardField[];
}

export const CatalogMobileCardList: React.FC<{
  cards: readonly ICatalogMobileCard[];
  loading?: boolean;
  emptyTitle: string;
  emptyDescription: string;
}> = ({ cards, loading = false, emptyTitle, emptyDescription }) => {
  if (loading) {
    return (
      <div className={styles.cards} aria-label="Đang tải dữ liệu">
        {[1, 2, 3].map((key) => <div className={styles.loadingCard} key={key} />)}
      </div>
    );
  }

  if (!cards.length) {
    return (
      <div className={styles.empty}>
        <ListEmptyState title={emptyTitle} description={emptyDescription} iconName="SearchData" />
      </div>
    );
  }

  return (
    <div className={styles.cards}>
      {cards.map((card) => (
        <article className={styles.card} key={card.key}>
          <div className={styles.header}>
            <div className={styles.heading}>
              {card.title}
            </div>
            <div className={styles.actions}>
              {card.status}
              {card.actions}
            </div>
          </div>
          {card.subtitle && (
            <div className={styles.subtitle}>
              {card.subtitle}
            </div>
          )}
          {card.fields && card.fields.length > 0 && (
            <div className={styles.fields}>
              {card.fields.map((field) => (
                <div className={styles.field} key={field.label}>
                  <span>{field.label}</span>
                  <strong>{field.value}</strong>
                </div>
              ))}
            </div>
          )}
          {card.footerActions && card.footerActions.length > 0 && (
            <div className={styles.footerActions}>
              {card.footerActions.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  className={`${styles.footerButton} ${action.isPrimary ? styles.footerButtonPrimary : ""}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    action.onClick();
                  }}
                  disabled={action.disabled}
                >
                  {action.iconName && <Icon iconName={action.iconName} />}
                  <span>{action.label}</span>
                </button>
              ))}
            </div>
          )}
        </article>
      ))}
    </div>
  );
};
