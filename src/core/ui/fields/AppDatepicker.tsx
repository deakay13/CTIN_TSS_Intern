import * as React from "react";
import styles from "../styles/FormControls.module.scss";

export interface IAppDatepickerProps {
  label: string;
  value: Date | null;
  minDate?: Date;
  maxDate?: Date;
  error?: string;
  onChange?: (value: Date | null) => void;
  className?: string;
  disableWeekends?: boolean;
  disabled?: boolean;

  // Optional: custom message when weekend selected
  weekendErrorText?: string;
}

function isWeekend(date: Date): boolean {
  const day = date.getDay();
  return day === 0 || day === 6;
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isBefore(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() < startOfDay(b).getTime();
}

function isAfter(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() > startOfDay(b).getTime();
}

const AppDatepicker: React.FC<IAppDatepickerProps> = ({
  label,
  value,
  minDate,
  maxDate,
  error,
  onChange,
  className,
  disableWeekends,
  disabled,
  weekendErrorText = "Không được chọn Thứ 7 / Chủ nhật.",
}) => {
  const [localError, setLocalError] = React.useState<string | undefined>(undefined);

  // Nếu parent đã có error riêng, ưu tiên hiển thị error đó
  const displayError = error || localError;

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const raw = event.target.value;

    // Clear local error khi người dùng tương tác lại
    setLocalError(undefined);

    const nextValue = raw ? startOfDay(new Date(raw)) : null;

    // allow clearing
    if (!nextValue) {
      onChange?.(null);
      return;
    }

    // Validate min/max (logic)
    if (minDate && isBefore(nextValue, minDate)) {
      setLocalError(`Ngày phải từ ${formatInputDate(minDate)} trở đi.`);
      // revert UI về value cũ (controlled)
      return;
    }

    if (maxDate && isAfter(nextValue, maxDate)) {
      setLocalError(`Ngày phải nhỏ hơn hoặc bằng ${formatInputDate(maxDate)}.`);
      return;
    }

    // Validate weekends (logic + UI revert)
    if (disableWeekends && isWeekend(nextValue)) {
      setLocalError(weekendErrorText);
      return; // input là controlled => sẽ tự revert về value cũ
    }

    onChange?.(nextValue);
  };

  const wrapperClassName = [styles.fieldGroup, className].filter(Boolean).join(" ");
  const controlClassName = [
    styles.inputControl,
    displayError ? styles.inputControlError : "",
    disabled ? styles.inputControlDisabled : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className={wrapperClassName}>
      <label className={styles.fieldLabel}>{label}</label>

      <input
        type="date"
        className={controlClassName}
        value={value ? formatInputDate(value) : ""}
        min={minDate ? formatInputDate(minDate) : undefined}
        max={maxDate ? formatInputDate(maxDate) : undefined}
        onChange={handleChange}
        disabled={disabled}
        aria-invalid={Boolean(displayError)}
      />

      {displayError && <span className={styles.fieldError}>{displayError}</span>}
    </div>
  );
};

function formatInputDate(date: Date): string {
  const d = startOfDay(date);
  const year = d.getFullYear();
  const month = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  return `${year}-${month}-${day}`;
}

function pad2(value: number): string {
  return value < 10 ? `0${value}` : String(value);
}

export default AppDatepicker;
