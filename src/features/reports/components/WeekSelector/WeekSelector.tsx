import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { getWeekRange, getWeeksInYear, navigateWeek } from "../../services/WeekHelper";
import styles from "./WeekSelector.module.scss";

interface IWeekSelectorProps {
  week: number;
  year: number;
  onChange: (week: number, year: number) => void;
  disabled?: boolean;
}

const WeekSelector: React.FC<IWeekSelectorProps> = ({ week, year, onChange, disabled = false }) => {
  const range = getWeekRange(week, year);
  const [weekDraft, setWeekDraft] = React.useState(String(week));
  const [yearDraft, setYearDraft] = React.useState(String(year));
  const skipNextBlurRef = React.useRef(false);

  React.useEffect(() => {
    setWeekDraft(String(week));
  }, [week]);

  React.useEffect(() => {
    setYearDraft(String(year));
  }, [year]);

  const maxWeek = React.useMemo(() => {
    const weeks = getWeeksInYear(year);
    return weeks.length > 0 ? weeks[weeks.length - 1].value : 53;
  }, [year]);

  const formatDate = (value: Date): string =>
    `${String(value.getDate()).padStart(2, "0")}/${String(value.getMonth() + 1).padStart(2, "0")}`;

  const isWholeNumber = (value: number): boolean =>
    Number.isFinite(value) && Math.floor(value) === value;

  const commitDraft = (): void => {
    if (disabled) return;

    const nextYear = Number(yearDraft);
    if (!isWholeNumber(nextYear) || nextYear < 2000 || nextYear > 2100) {
      setYearDraft(String(year));
      return;
    }

    const nextMaxWeek = getWeeksInYear(nextYear).length || 53;
    const nextWeek = Number(weekDraft);
    if (!isWholeNumber(nextWeek)) {
      setWeekDraft(String(week));
      return;
    }

    const normalizedWeek = Math.min(Math.max(nextWeek, 1), nextMaxWeek);
    setWeekDraft(String(normalizedWeek));
    setYearDraft(String(nextYear));

    if (normalizedWeek !== week || nextYear !== year) {
      onChange(normalizedWeek, nextYear);
    }
  };

  const resetDraft = (): void => {
    setWeekDraft(String(week));
    setYearDraft(String(year));
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter") {
      event.preventDefault();
      commitDraft();
      skipNextBlurRef.current = true;
      event.currentTarget.blur();
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      resetDraft();
      skipNextBlurRef.current = true;
      event.currentTarget.blur();
    }
  };

  const handleInputBlur = (): void => {
    if (skipNextBlurRef.current) {
      skipNextBlurRef.current = false;
      return;
    }

    commitDraft();
  };

  const handlePrev = (): void => {
    if (disabled) return;
    const p = navigateWeek(week, year, "prev");
    onChange(p.week, p.year);
  };

  const handleNext = (): void => {
    if (disabled) return;
    const n = navigateWeek(week, year, "next");
    onChange(n.week, n.year);
  };

  return (
    <div className={styles.weekSelector} aria-disabled={disabled}>
      <button
        type="button"
        className={styles.navBtn}
        onClick={handlePrev}
        title={disabled ? "Không thể đổi tuần khi cập nhật báo cáo" : "Tuần trước"}
        disabled={disabled}
      >
        <Icon iconName="ChevronLeft" />
      </button>
      <div className={styles.weekPicker} title={range.label}>
        <span className={styles.weekText}>Tuần</span>
        <input
          className={styles.weekInput}
          type="number"
          min={1}
          max={maxWeek}
          value={weekDraft}
          onChange={(event) => setWeekDraft(event.target.value)}
          onBlur={handleInputBlur}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={handleInputKeyDown}
          aria-label="Chọn tuần"
          disabled={disabled}
        />
        <span className={styles.weekDivider}>/</span>
        <input
          className={styles.yearInput}
          type="number"
          min={2000}
          max={2100}
          value={yearDraft}
          onChange={(event) => setYearDraft(event.target.value)}
          onBlur={handleInputBlur}
          onFocus={(event) => event.currentTarget.select()}
          onKeyDown={handleInputKeyDown}
          aria-label="Chọn năm"
          disabled={disabled}
        />
        <span className={styles.weekDates}>
          ({formatDate(range.start)} - {formatDate(range.end)})
        </span>
      </div>
      <button
        type="button"
        className={styles.navBtn}
        onClick={handleNext}
        title={disabled ? "Không thể đổi tuần khi cập nhật báo cáo" : "Tuần sau"}
        disabled={disabled}
      >
        <Icon iconName="ChevronRight" />
      </button>
    </div>
  );
};

export default WeekSelector;
