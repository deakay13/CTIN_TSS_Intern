import * as React from "react";
import { Callout, DirectionalHint } from "@fluentui/react";
import { Icon } from "@fluentui/react/lib/Icon";
import { getWeeksInYear } from "@features/reports/services/WeekHelper";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import styles from "./WeekRangeSelectorWidget.module.scss";

interface IWeekOption {
  key: number;
  text: string;
  shortText: string;
}

interface IWeekSelectFieldProps {
  label: string;
  value: number;
  options: IWeekOption[];
  isOpen: boolean;
  onOpen: () => void;
  onDismiss: () => void;
  onSelect: (week: number) => void;
}

const WeekSelectField: React.FC<IWeekSelectFieldProps> = ({
  label,
  value,
  options,
  isOpen,
  onOpen,
  onDismiss,
  onSelect,
}) => {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const listboxIdRef = React.useRef(
    `week-select-${label.toLowerCase().replace(/\s+/g, "-")}`
  );
  const [menuWidth, setMenuWidth] = React.useState<number | undefined>(undefined);

  const selectedOption = React.useMemo(
    () => options.find((option) => option.key === value) ?? null,
    [options, value]
  );

  React.useEffect(() => {
    if (!isOpen) return undefined;

    const syncMenuWidth = () => {
      if (containerRef.current) {
        setMenuWidth(containerRef.current.getBoundingClientRect().width);
      }
    };

    syncMenuWidth();
    window.addEventListener("resize", syncMenuWidth);

    return () => window.removeEventListener("resize", syncMenuWidth);
  }, [isOpen]);

  const handleTriggerClick = () => {
    if (isOpen) {
      onDismiss();
      return;
    }

    onOpen();
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      onDismiss();
    }
  };

  const handleOptionKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "Escape") return;

    event.preventDefault();
    onDismiss();
    triggerRef.current?.focus();
  };

  return (
    <div className={styles.fieldGroup} ref={containerRef}>
      <span className={styles.fieldLabel}>{label}</span>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.fieldTrigger} ${isOpen ? styles.fieldTriggerOpen : ""}`}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxIdRef.current : undefined}
        title={selectedOption?.text}
      >
        <span className={styles.fieldValue}>
          {selectedOption?.text ?? selectedOption?.shortText ?? ""}
        </span>
        <Icon
          iconName="ChevronDown"
          className={`${styles.fieldChevron} ${isOpen ? styles.fieldChevronOpen : ""}`}
        />
      </button>

      {isOpen && containerRef.current && (
        <Callout
          className={styles.callout}
          target={containerRef.current}
          onDismiss={onDismiss}
          setInitialFocus={false}
          directionalHint={DirectionalHint.bottomLeftEdge}
          isBeakVisible={false}
          gapSpace={8}
        >
          <div
            className={styles.optionsSurface}
            style={menuWidth ? { width: `${menuWidth}px` } : undefined}
          >
            <div
              id={listboxIdRef.current}
              className={styles.optionsList}
              role="listbox"
              aria-label={label}
            >
              {options.map((option) => {
                const isSelected = option.key === value;

                return (
                  <button
                    key={option.key}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`${styles.optionButton} ${
                      isSelected ? styles.optionButtonSelected : ""
                    }`}
                    onClick={() => {
                      onSelect(option.key);
                      onDismiss();
                    }}
                    onKeyDown={handleOptionKeyDown}
                    title={option.text}
                  >
                    <span className={styles.optionText}>{option.text}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </Callout>
      )}
    </div>
  );
};

export const WeekRangeSelectorWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { selectedPeriod, setSelectedPeriod, loading } = useHomeDashboard();
  const [openField, setOpenField] = React.useState<"start" | "end" | null>(null);

  const weekOptions: IWeekOption[] = React.useMemo(() => {
    if (!selectedPeriod) return [];
    return getWeeksInYear(selectedPeriod.year, true).map((week) => ({
      key: week.value,
      text: week.label,
      shortText: `Tuần ${week.value}`,
    }));
  }, [selectedPeriod?.year]);

  if (loading) {
    return (
      <HomeCell
        title="Khoảng thời gian (tuần)"
        iconName="Calendar"
        size={size}
        isAutoHeight={true}
        isLoading={true}
      />
    );
  }

  if (!selectedPeriod) return null;

  const handleChange = (newStart: number, newEnd: number, newYear: number) => {
    let s = newStart;
    let e = newEnd;
    if (s > e) {
      const temp = s;
      s = e;
      e = temp;
    }

    const weeks: number[] = [];
    for (let i = s; i <= e; i++) {
      weeks.push(i);
    }

    setSelectedPeriod({
      year: newYear,
      startWeek: s,
      endWeek: e,
      weeks,
    });
  };

  return (
    <HomeCell title="Khoảng thời gian (tuần)" iconName="Calendar" size={size} isAutoHeight={true}>
      <div className={styles.widgetBody}>
        <div className={styles.rangeSelectorWrapper}>
          <WeekSelectField
            label="Từ"
            value={selectedPeriod.startWeek}
            options={weekOptions}
            isOpen={openField === "start"}
            onOpen={() => setOpenField("start")}
            onDismiss={() => setOpenField((current) => (current === "start" ? null : current))}
            onSelect={(week) =>
              handleChange(week, selectedPeriod.endWeek, selectedPeriod.year)
            }
          />
          <WeekSelectField
            label="Đến"
            value={selectedPeriod.endWeek}
            options={weekOptions}
            isOpen={openField === "end"}
            onOpen={() => setOpenField("end")}
            onDismiss={() => setOpenField((current) => (current === "end" ? null : current))}
            onSelect={(week) =>
              handleChange(selectedPeriod.startWeek, week, selectedPeriod.year)
            }
          />
        </div>
      </div>
    </HomeCell>
  );
};
