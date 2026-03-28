import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { getWeekRange, navigateWeek } from "../../services/WeekHelper";
import styles from "./WeekSelector.module.scss";

interface IWeekSelectorProps {
  week: number;
  year: number;
  onChange: (week: number, year: number) => void;
}

const WeekSelector: React.FC<IWeekSelectorProps> = ({ week, year, onChange }) => {
  const range = getWeekRange(week, year);

  const handlePrev = (): void => {
    const p = navigateWeek(week, year, "prev");
    onChange(p.week, p.year);
  };

  const handleNext = (): void => {
    const n = navigateWeek(week, year, "next");
    onChange(n.week, n.year);
  };

  return (
    <div className={styles.weekSelector}>
      <button
        type="button"
        className={styles.navBtn}
        onClick={handlePrev}
        title="Tuần trước"
      >
        <Icon iconName="ChevronLeft" />
      </button>
      <span className={styles.weekLabel}>{range.label}</span>
      <button
        type="button"
        className={styles.navBtn}
        onClick={handleNext}
        title="Tuần sau"
      >
        <Icon iconName="ChevronRight" />
      </button>
    </div>
  );
};

export default WeekSelector;
