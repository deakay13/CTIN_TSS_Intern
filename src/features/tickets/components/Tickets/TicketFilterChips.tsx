import * as React from "react";
import styles from "../../styles/Tickets.module.scss";

export interface ITicketFilterChipItem {
  id: string;
  label: string;
  onRemove(): void;
}

export interface ITicketFilterChipsProps {
  chips: readonly ITicketFilterChipItem[];
  onClearAll(): void;
}

export const TicketFilterChips: React.FC<ITicketFilterChipsProps> = ({
  chips,
  onClearAll,
}) => {
  if (chips.length === 0) return null;

  return (
    <div className={styles.filterChips}>
      <span className={styles.chipLabel}>Đang lọc theo:</span>
      {chips.map((chip) => (
        <span className={styles.chip} key={chip.id}>
          {chip.label}
          <button type="button" aria-label={`Xóa lọc ${chip.id}`} onClick={chip.onRemove}>
            ×
          </button>
        </span>
      ))}
      <button className={styles.clearAllBtn} type="button" onClick={onClearAll}>
        Xóa tất cả bộ lọc
      </button>
    </div>
  );
};
