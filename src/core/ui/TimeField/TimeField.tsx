import * as React from "react";
import styles from "./TimeField.module.scss";
import { Icon } from "@fluentui/react";

export type TimePeriod = "Sáng" | "Tối";

export interface ITimeFieldProps {
  label: string;
  value?: string;
  disabled?: boolean;
  error?: string;
  onChange?: (value: string) => void;
  className?: string;
}

const TimeField: React.FC<ITimeFieldProps> = ({
  label,
  value = "",
  disabled,
  error,
  onChange,
  className,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [hour, setHour] = React.useState("08");
  const [minute, setMinute] = React.useState("00");
  const [period, setPeriod] = React.useState<TimePeriod>("Sáng");
  const dropdownRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (value) {
      const match = value.match(/(\d{2}):(\d{2})/);
      if (match) {
        const h = match[1];
        const m = match[2];

        setHour(h);
        setMinute(m);
      }
    }
  }, [value]);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleTimeChange = (
    newHour: string,
    newMinute: string
  ) => {
    setHour(newHour);
    setMinute(newMinute);

    const formatted = `${newHour}:${newMinute}`;
    onChange?.(formatted);
  };

  const displayValue = value || "";

  const wrapperClassName = [styles.fieldGroup, className]
    .filter(Boolean)
    .join(" ");

  const hours = Array.from({ length: 24 }, (_, i) =>
    String(i).padStart(2, "0")
  );
  const minutes = Array.from({ length: 60 }, (_, i) =>
    String(i).padStart(2, "0")
  );

  return (
    <div className={wrapperClassName} ref={dropdownRef}>
      <label className={styles.fieldLabel}>{label}</label>
      <div className={styles.timeWrapper}>
        <input
          className={`${styles.inputControl} ${error ? styles.inputControlError : ""
            }`}
          value={displayValue}
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
          readOnly
          placeholder="HH:MM"
        />
        <button
          type="button"
          className={`${styles.dropdownIcon} ${isOpen ? styles.dropdownIconOpen : ""
            }`}
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
        >
          <Icon iconName="ChevronDown" />
        </button>

        {isOpen && (
          <div className={styles.dropdown}>
            <div className={styles.timeSelectors}>
              <div className={styles.scrollContainer}>
                {hours.map((h) => (
                  <div
                    key={h}
                    className={`${styles.timeOption} ${h === hour ? styles.selected : ""
                      }`}
                    onClick={() => handleTimeChange(h, minute)}
                  >
                    {h}
                  </div>
                ))}
              </div>
              <div className={styles.scrollContainer}>
                {minutes.map((m) => (
                  <div
                    key={m}
                    className={`${styles.timeOption} ${m === minute ? styles.selected : ""
                      }`}
                    onClick={() => handleTimeChange(hour, m)}
                  >
                    {m}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
};

export default TimeField;
