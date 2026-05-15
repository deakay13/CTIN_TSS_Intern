import * as React from "react";
import { Callout, DirectionalHint } from "@fluentui/react";
import { Icon } from "@fluentui/react/lib/Icon";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import type { IHomeWeekRange } from "../../../models/IHomeDashboard";
import {
  getMonthPeriodLabel,
  getMonthRangeWeekRange,
  getMonthWeekRange,
  getQuarterWeekRange,
  getYearWeekRange,
  MONTH_OPTIONS,
  QUARTER_OPTIONS,
} from "../../../utils/monthPeriod";
import styles from "./WeekRangeSelectorWidget.module.scss";

type PeriodType = "month" | "range" | "quarter" | "year";

interface ISelectOption {
  key: number | string;
  text: string;
}

const PERIOD_OPTIONS: ISelectOption[] = [
  { key: "month", text: "Tháng" },
  { key: "range", text: "Khoảng tháng" },
  { key: "quarter", text: "Quý" },
  { key: "year", text: "Năm" },
];

interface ISelectFieldProps {
  label: string;
  value: number | string;
  options: ISelectOption[];
  isOpen: boolean;
  onOpen: () => void;
  onDismiss: () => void;
  onSelect: (value: number | string) => void;
}

const SelectField: React.FC<ISelectFieldProps> = ({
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
  const listboxIdRef = React.useRef(`period-select-${label.toLowerCase().replace(/\s+/g, "-")}`);
  const [menuWidth, setMenuWidth] = React.useState<number | undefined>(undefined);

  const selectedOption = React.useMemo(
    () => options.find((option) => option.key === value) ?? null,
    [options, value],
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

  return (
    <div className={styles.fieldGroup} ref={containerRef}>
      <span className={styles.fieldLabel}>{label}</span>
      <button
        ref={triggerRef}
        type="button"
        className={`${styles.fieldTrigger} ${isOpen ? styles.fieldTriggerOpen : ""}`}
        onClick={() => (isOpen ? onDismiss() : onOpen())}
        onKeyDown={(event) => {
          if (event.key === "Escape" && isOpen) {
            event.preventDefault();
            onDismiss();
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxIdRef.current : undefined}
        title={selectedOption?.text}
      >
        <span className={styles.fieldValue}>{selectedOption?.text ?? ""}</span>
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
                    className={`${styles.optionButton} ${isSelected ? styles.optionButtonSelected : ""}`}
                    onClick={() => {
                      onSelect(option.key);
                      onDismiss();
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        onDismiss();
                        triggerRef.current?.focus();
                      }
                    }}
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

function normalizePeriodType(period?: IHomeWeekRange): PeriodType {
  if (period?.periodType === "quarter" || period?.periodType === "year" || period?.periodType === "range") {
    return period.periodType;
  }
  return "month";
}

function buildPeriod(
  year: number,
  periodType: PeriodType,
  startMonth: number,
  endMonth: number,
  quarter: 1 | 2 | 3 | 4,
): IHomeWeekRange {
  if (periodType === "year") return getYearWeekRange(year);
  if (periodType === "quarter") return getQuarterWeekRange(year, quarter);
  if (periodType === "range") return getMonthRangeWeekRange(year, startMonth, endMonth);
  return getMonthWeekRange(year, startMonth);
}

export const WeekRangeSelectorWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { selectedPeriod, setSelectedPeriod, loading } = useHomeDashboard();
  const [openField, setOpenField] = React.useState<"type" | "from" | "to" | "quarter" | "year" | null>(null);

  const monthOptions = React.useMemo(
    () => MONTH_OPTIONS.map((month) => ({ key: month.value, text: month.label })),
    [],
  );

  const quarterOptions = React.useMemo(
    () => QUARTER_OPTIONS.map((quarter) => ({ key: quarter.value, text: quarter.label })),
    [],
  );

  const yearOptions = React.useMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 9 }, (_, index) => currentYear - 4 + index).map((year) => ({
      key: year,
      text: String(year),
    }));
  }, []);

  if (loading) {
    return (
      <HomeCell
        title="Kỳ báo cáo"
        iconName="Calendar"
        size={size}
        isAutoHeight={true}
        isLoading={true}
      />
    );
  }

  if (!selectedPeriod) return null;

  const selectedType = normalizePeriodType(selectedPeriod);
  const selectedStartMonth = selectedPeriod.startMonth || selectedPeriod.month || new Date().getMonth() + 1;
  const selectedEndMonth = Math.max(selectedPeriod.endMonth || selectedStartMonth, selectedStartMonth);
  const selectedQuarter = (selectedPeriod.quarter || Math.ceil(selectedStartMonth / 3)) as 1 | 2 | 3 | 4;

  const applyPeriod = (
    nextType: PeriodType,
    nextStartMonth = selectedStartMonth,
    nextEndMonth = selectedEndMonth,
    nextQuarter = selectedQuarter,
    nextYear = selectedPeriod.year,
  ) => {
    setSelectedPeriod(buildPeriod(nextYear, nextType, nextStartMonth, nextEndMonth, nextQuarter));
  };

  const applyPreset = (preset: "thisMonth" | "previousMonth" | "thisQuarter" | "thisYear") => {
    const now = new Date();
    const currentMonth = now.getMonth() + 1;
    const currentYear = now.getFullYear();

    if (preset === "thisMonth") {
      setSelectedPeriod(getMonthWeekRange(currentYear, currentMonth));
      return;
    }

    if (preset === "previousMonth") {
      const previous = new Date(currentYear, currentMonth - 2, 1);
      setSelectedPeriod(getMonthWeekRange(previous.getFullYear(), previous.getMonth() + 1));
      return;
    }

    if (preset === "thisQuarter") {
      const quarter = Math.ceil(currentMonth / 3) as 1 | 2 | 3 | 4;
      setSelectedPeriod(getQuarterWeekRange(currentYear, quarter));
      return;
    }

    setSelectedPeriod(getYearWeekRange(currentYear));
  };

  return (
    <HomeCell title="Kỳ báo cáo" iconName="Calendar" size={size} isAutoHeight={true}>
      <div className={styles.widgetBody}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
          {[
            { key: "thisMonth", text: "Tháng này" },
            { key: "previousMonth", text: "Tháng trước" },
            { key: "thisQuarter", text: "Quý này" },
            { key: "thisYear", text: "Năm nay" },
          ].map((preset) => (
            <button
              key={preset.key}
              type="button"
              onClick={() => applyPreset(preset.key as "thisMonth" | "previousMonth" | "thisQuarter" | "thisYear")}
              style={{
                border: "1px solid #d1d5db",
                background: "#fff",
                color: "#334155",
                borderRadius: 6,
                padding: "6px 10px",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {preset.text}
            </button>
          ))}
        </div>

        <div className={styles.rangeSelectorWrapper}>
          <SelectField
            label="Loại kỳ"
            value={selectedType}
            options={PERIOD_OPTIONS}
            isOpen={openField === "type"}
            onOpen={() => setOpenField("type")}
            onDismiss={() => setOpenField((current) => (current === "type" ? null : current))}
            onSelect={(type) => applyPeriod(type as PeriodType)}
          />

          {selectedType === "month" ? (
            <SelectField
              label="Tháng"
              value={selectedStartMonth}
              options={monthOptions}
              isOpen={openField === "from"}
              onOpen={() => setOpenField("from")}
              onDismiss={() => setOpenField((current) => (current === "from" ? null : current))}
              onSelect={(month) => applyPeriod("month", Number(month), Number(month))}
            />
          ) : null}

          {selectedType === "range" ? (
            <>
              <SelectField
                label="Từ tháng"
                value={selectedStartMonth}
                options={monthOptions}
                isOpen={openField === "from"}
                onOpen={() => setOpenField("from")}
                onDismiss={() => setOpenField((current) => (current === "from" ? null : current))}
                onSelect={(month) =>
                  applyPeriod("range", Number(month), Math.max(Number(month), selectedEndMonth))
                }
              />
              <SelectField
                label="Đến tháng"
                value={selectedEndMonth}
                options={monthOptions.filter((month) => Number(month.key) >= selectedStartMonth)}
                isOpen={openField === "to"}
                onOpen={() => setOpenField("to")}
                onDismiss={() => setOpenField((current) => (current === "to" ? null : current))}
                onSelect={(month) => applyPeriod("range", selectedStartMonth, Number(month))}
              />
            </>
          ) : null}

          {selectedType === "quarter" ? (
            <SelectField
              label="Quý"
              value={selectedQuarter}
              options={quarterOptions}
              isOpen={openField === "quarter"}
              onOpen={() => setOpenField("quarter")}
              onDismiss={() => setOpenField((current) => (current === "quarter" ? null : current))}
              onSelect={(quarter) => applyPeriod("quarter", selectedStartMonth, selectedEndMonth, Number(quarter) as 1 | 2 | 3 | 4)}
            />
          ) : null}

          <SelectField
            label="Năm"
            value={selectedPeriod.year}
            options={yearOptions}
            isOpen={openField === "year"}
            onOpen={() => setOpenField("year")}
            onDismiss={() => setOpenField((current) => (current === "year" ? null : current))}
            onSelect={(year) => applyPeriod(selectedType, selectedStartMonth, selectedEndMonth, selectedQuarter, Number(year))}
          />
        </div>

        <div style={{ marginTop: 10, color: "#64748b", fontSize: 12 }}>
          {getMonthPeriodLabel(selectedPeriod)}: tuần {selectedPeriod.startWeek} - {selectedPeriod.endWeek}
        </div>
      </div>
    </HomeCell>
  );
};
