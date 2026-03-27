import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { ColumnKey } from "../../config/constants";
import { OPTIONAL_COLUMNS } from "../../config/constants";
import styles from "./ColumnPicker.module.scss";

type CxArg = string | false | undefined | null | Record<string, boolean>;
const cx = (...args: CxArg[]): string =>
  args
    .flatMap((a) =>
      !a
        ? []
        : typeof a === "object"
        ? Object.entries(a)
            .filter(([, v]) => v)
            .map(([k]) => k)
        : [a]
    )
    .join(" ");

interface IColumnPickerProps {
  visibleColumns: Set<ColumnKey>;
  onToggle: (key: ColumnKey) => void;
  onClearAll: () => void;
}

const ColumnPicker: React.FC<IColumnPickerProps> = ({
  visibleColumns,
  onToggle,
  onClearAll,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button
        type="button"
        id="apc-column-picker-btn"
        onClick={() => setIsOpen((v) => !v)}
        title="Chọn cột hiển thị"
        className={cx(styles.triggerBtn, { [styles.open]: isOpen })}
      >
        <Icon iconName="ColumnOptions" style={{ fontSize: 14 }} />
        Hiển thị
        {visibleColumns.size > 0 && (
          <span className={styles.badge}>+{visibleColumns.size}</span>
        )}
        <Icon
          iconName={isOpen ? "ChevronUp" : "ChevronDown"}
          className={styles.chevron}
        />
      </button>

      {isOpen && (
        <div className={styles.panel}>
          <div className={styles.panelHeader}>Cột bổ sung</div>

          {OPTIONAL_COLUMNS.map((col) => {
            const active = visibleColumns.has(col.key);
            return (
              <button
                key={col.key}
                type="button"
                id={`apc-col-toggle-${col.key}`}
                onClick={() => onToggle(col.key)}
                className={cx(styles.columnItem, { [styles.active]: active })}
              >
                <span className={cx(styles.checkBox, { [styles.checked]: active })}>
                  {active && (
                    <Icon
                      iconName="CheckMark"
                      className={styles.checkIcon}
                    />
                  )}
                </span>
                {col.label}
              </button>
            );
          })}

          {visibleColumns.size > 0 && (
            <>
              <div className={styles.divider} />
              <button
                type="button"
                onClick={onClearAll}
                className={styles.clearBtn}
              >
                <Icon iconName="Cancel" style={{ fontSize: 11 }} />
                Ẩn tất cả cột bổ sung
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default ColumnPicker;
