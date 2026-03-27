import * as React from "react";
import styles from "./DateField.module.scss";
import { Callout, DirectionalHint } from "@fluentui/react";

export interface IDateFieldProps {
  label: string;
  required?: boolean;
  value?: string;
  disabled?: boolean;
  error?: string;
  onChange?: (value: string) => void;
  className?: string;
  minDate?: Date;
}

// ... existing code ...

interface IHeaderSelectProps {
  value: number;
  options: { label: string | number; value: number }[];
  onChange: (value: number) => void;
  className?: string;
}

const HeaderSelect: React.FC<IHeaderSelectProps> = ({
  value,
  options,
  onChange,
  className
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  React.useEffect(() => {
    if (isOpen && listRef.current) {
      const selectedElement = listRef.current.querySelector<HTMLElement>(`.${styles.selected}`);
      if (selectedElement) {
        // Use scrollTop instead of scrollIntoView to prevent page jumping
        const list = listRef.current;
        const itemTop = selectedElement.offsetTop;
        const itemHeight = selectedElement.offsetHeight;
        const listHeight = list.clientHeight;

        list.scrollTop = itemTop - listHeight / 2 + itemHeight / 2;
      }
    }
  }, [isOpen]);

  const handleSelect = (val: number) => {
    onChange(val);
    setIsOpen(false);
  };

  const selectedLabel = options.find(o => o.value === value)?.label || value;

  return (
    <div className={`${styles.customSelect} ${className || ""}`} ref={containerRef}>
      <button
        type="button"
        className={styles.selectTrigger}
        onClick={() => setIsOpen(!isOpen)}
      >
        {selectedLabel}
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none" style={{ transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}>
          <path d="M1 1L5 5L9 1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {isOpen && (
        <div className={styles.optionsList} ref={listRef}>
          {options.map(opt => (
            <div
              key={opt.value}
              className={`${styles.optionItem} ${opt.value === value ? styles.selected : ""}`}
              onClick={() => handleSelect(opt.value)}
            >
              {opt.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const DateField: React.FC<IDateFieldProps> = ({
  label,
  required,
  value = "",
  disabled,
  error,
  onChange,
  className,
  minDate,
}) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [currentMonth, setCurrentMonth] = React.useState(new Date().getMonth());
  const [currentYear, setCurrentYear] = React.useState(new Date().getFullYear());
  const [selectedDate, setSelectedDate] = React.useState<Date | null>(null);
  const wrapperRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (value) {
      const [day, month, year] = value.split("/").map(Number);
      if (day && month && year && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        // Basic validation
        const date = new Date(year, month - 1, day);
        // Check if date is valid specific to month (e.g. Feb 30)
        if (date.getDate() === day && date.getMonth() === month - 1 && date.getFullYear() === year) {
          setSelectedDate(date);
          setCurrentMonth(date.getMonth());
          setCurrentYear(date.getFullYear());
          return;
        }
      }
    }
    setSelectedDate(null);
  }, [value]);



  const formatDate = (date: Date): string => {
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const handleDateSelect = (date: Date) => {
    const formatted = formatDate(date);
    onChange?.(formatted);
    setIsOpen(false);
    // State updates will happen via useEffect when value prop changes
  };

  const getDaysInMonth = (month: number, year: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (month: number, year: number) => {
    const day = new Date(year, month, 1).getDay();
    return day === 0 ? 6 : day - 1; // Convert to Monday = 0
  };

  const renderCalendar = () => {
    const daysInMonth = getDaysInMonth(currentMonth, currentYear);
    const firstDay = getFirstDayOfMonth(currentMonth, currentYear);
    const days: (number | null)[] = [];

    for (let i = 0; i < firstDay; i++) {
      days.push(null);
    }

    for (let i = 1; i <= daysInMonth; i++) {
      days.push(i);
    }

    return days;
  };

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear(currentYear - 1);
    } else {
      setCurrentMonth(currentMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear(currentYear + 1);
    } else {
      setCurrentMonth(currentMonth + 1);
    }
  };

  const isSelectedDate = (day: number) => {
    if (!selectedDate) return false;
    return (
      selectedDate.getDate() === day &&
      selectedDate.getMonth() === currentMonth &&
      selectedDate.getFullYear() === currentYear
    );
  };

  const isToday = (day: number) => {
    const today = new Date();
    return (
      today.getDate() === day &&
      today.getMonth() === currentMonth &&
      today.getFullYear() === currentYear
    );
  };

  const monthNames = [
    "Tháng 1",
    "Tháng 2",
    "Tháng 3",
    "Tháng 4",
    "Tháng 5",
    "Tháng 6",
    "Tháng 7",
    "Tháng 8",
    "Tháng 9",
    "Tháng 10",
    "Tháng 11",
    "Tháng 12",
  ];

  const weekDays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

  const wrapperClassName = [styles.fieldGroup, className]
    .filter(Boolean)
    .join(" ");

  const startYear = 1900;
  const endYear = new Date().getFullYear() + 50;
  const years = Array.from({ length: endYear - startYear + 1 }, (_, i) => startYear + i);

  const monthOptions = monthNames.map((name, index) => ({ label: name, value: index }));
  const yearOptions = years.map(y => ({ label: y, value: y }));

  const isDateDisabled = (day: number) => {
    if (!minDate) return false;
    const date = new Date(currentYear, currentMonth, day);
    // Compare dates ignoring time
    const checkDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const min = new Date(minDate.getFullYear(), minDate.getMonth(), minDate.getDate());
    return checkDate < min;
  };

  const renderDropdown = () => {
    if (!isOpen) return null;

    return (
      <Callout
        target={wrapperRef}
        onDismiss={() => setIsOpen(false)}
        directionalHint={DirectionalHint.bottomRightEdge}
        isBeakVisible={false}
        gapSpace={4}
        setInitialFocus
        styles={{
          root: {
            background: "transparent",
            boxShadow: "none",
            border: "none",
          },
          calloutMain: {
            background: "transparent",
            boxShadow: "none",
            border: "none",
          },
          container: {
            background: "transparent",
          },
        }}
      >
        <div className={styles.dropdown}>
          <div className={styles.calendarHeader}>
            <button
              type="button"
              className={styles.navButton}
              onClick={handlePrevMonth}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path
                  d="M10 12L6 8l4-4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>

            <div className={styles.headerSelects}>
              <HeaderSelect
                value={currentMonth}
                options={monthOptions}
                onChange={setCurrentMonth}
              />
              <HeaderSelect
                value={currentYear}
                options={yearOptions}
                onChange={setCurrentYear}
              />
            </div>

            <button
              type="button"
              className={styles.navButton}
              onClick={handleNextMonth}
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path
                  d="M6 12l4-4-4-4"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>

          <div className={styles.weekDays}>
            {weekDays.map((day) => (
              <div key={day} className={styles.weekDay}>
                {day}
              </div>
            ))}
          </div>

          <div className={styles.daysGrid}>
            {renderCalendar().map((day, index) => {
              const isDisabled = day !== null && isDateDisabled(day);
              return (
                <div
                  key={index}
                  className={`${styles.dayCell} ${day === null ? styles.emptyCell : ""}
  ${isSelectedDate(day!) ? styles.selected : ""}
  ${isToday(day!) ? styles.today : ""}
  ${isDisabled ? styles.disabledCell : ""}
                `}
                  onClick={() =>
                    day && !isDisabled && handleDateSelect(new Date(currentYear, currentMonth, day))
                  }
                >
                  {day}
                </div>
              );
            })}
          </div>
        </div>
      </Callout>
    );
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange?.(e.target.value);
  }

  return (
    <div className={wrapperClassName} ref={wrapperRef}>
      <label className={styles.fieldLabel}>
        {label}
        {required && <span style={{ color: "red", marginLeft: "4px" }}>*</span>}
      </label>
      <div className={styles.dateWrapper}>
        <input
          className={`${styles.inputControl} ${error ? styles.inputControlError : ""
            }`}
          value={value}
          onChange={handleInputChange}
          onClick={() => !disabled && setIsOpen(true)}
          disabled={disabled}
          placeholder="dd/mm/yyyy"
        />
        <button
          type="button"
          className={styles.dropdownIcon}
          onClick={() => !disabled && setIsOpen(!isOpen)}
          disabled={disabled}
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path
              d="M6.667 1.667v2.5M13.333 1.667v2.5M2.917 7.5h14.166M4.167 3.333h11.666c.92 0 1.667.747 1.667 1.667v11.667c0 .92-.747 1.666-1.667 1.666H4.167c-.92 0-1.667-.746-1.667-1.666V5c0-.92.747-1.667 1.667-1.667z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {renderDropdown()}
      </div>
      {error && <span className={styles.fieldError}>{error}</span>}
    </div>
  );
};

export default DateField;