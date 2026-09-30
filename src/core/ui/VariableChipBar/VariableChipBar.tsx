import * as React from "react";
import styles from "./VariableChipBar.module.scss";

export interface IVariableChipItem {
  readonly key: string;
  readonly label?: string;
}

export interface IVariableChipBarProps {
  readonly chips: readonly (string | IVariableChipItem)[];
  readonly disabled?: boolean;
  readonly targetLabel?: string;
  readonly ariaLabel?: string;
  readonly className?: string;
  onSelect(chipKey: string): void;
}

export const VariableChipBar: React.FC<IVariableChipBarProps> = ({
  chips,
  disabled = false,
  targetLabel,
  ariaLabel = "Danh sách biến chèn nhanh",
  className,
  onSelect,
}) => {
  if (chips.length === 0) return null;

  return (
    <div
      role="toolbar"
      aria-label={ariaLabel}
      className={`${styles.chipBarContainer} ${className || ""}`.trim()}
    >
      <span className={styles.chipBarLabel}>Chèn biến nhanh:</span>
      <div className={styles.chipList}>
        {chips.map((chip) => {
          const key = typeof chip === "string" ? chip : chip.key;
          const displayLabel = typeof chip === "string" ? `+ {{${chip}}}` : (chip.label || `+ {{${chip.key}}}`);
          const buttonAriaLabel = targetLabel
            ? `Chèn biến {{${key}}} vào ${targetLabel}`
            : `Chèn biến {{${key}}}`;

          return (
            <button
              key={key}
              type="button"
              className={styles.chipButton}
              disabled={disabled}
              title={buttonAriaLabel}
              aria-label={buttonAriaLabel}
              onClick={() => onSelect(key)}
            >
              <span className={styles.chipText}>{displayLabel}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
