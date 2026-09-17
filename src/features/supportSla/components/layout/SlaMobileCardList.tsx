import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";

import styles from "../../styles/SlaManagementPage.module.scss";

export interface ISlaMobileCardField {
  label: string;
  value: React.ReactNode;
}

export interface ISlaMobileCardAction {
  key: string;
  label: string;
  iconName?: string;
  onClick: () => void;
  isPrimary?: boolean;
  disabled?: boolean;
}

export type SlaStatusDotTone = "success" | "danger" | "warning" | "neutral" | "info";

export interface ISlaStatusDotBadgeProps {
  label: string;
  tone: SlaStatusDotTone;
  className?: string;
}

export const SlaStatusDotBadge: React.FC<ISlaStatusDotBadgeProps> = ({ label, tone, className }) => (
  <span className={`${styles.slaStatusDotBadge} ${className || ""}`} data-tone={tone}>
    <span className={styles.slaStatusDot} />
    {label}
  </span>
);

export interface ISlaMobileCard<T> {
  key: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  status?: React.ReactNode;
  actions?: React.ReactNode;
  footerActions?: readonly ISlaMobileCardAction[];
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
            {card.title}
          </div>
          <div className={styles.slaMobileCardActions}>
            {card.status}
            {card.actions}
          </div>
        </div>
        {card.subtitle && (
          <div className={styles.slaMobileCardSubtitle}>
            {card.subtitle}
          </div>
        )}
        <div className={styles.slaMobileCardFields}>
          {card.fields.map((field) => (
            <div className={styles.slaMobileCardField} key={field.label}>
              <span>{field.label}</span>
              <strong>{field.value}</strong>
            </div>
          ))}
        </div>
        {card.footerActions && card.footerActions.length > 0 && (
          <div className={styles.slaMobileCardFooter}>
            {card.footerActions.map((action) => (
              <button
                key={action.key}
                type="button"
                className={`${styles.slaFooterButton} ${action.isPrimary ? styles.slaFooterButtonPrimary : ""}`}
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
