import * as React from "react";
import { Icon, Callout, DirectionalHint } from "@fluentui/react";
import { formatEffortDays } from "@core/helper";
import styles from "./ManagerSummaryWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";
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

type PeriodType = "month" | "range" | "quarter" | "year";

interface ISelectOption {
  key: number | string;
  text: string;
}

const PERIOD_OPTIONS: ISelectOption[] = [
  { key: "month", text: "Tháng" },
  { key: "range", text: "Khoảng" },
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
          gapSpace={4}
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

function normalizePeriodType(period?: IHomeWeekRange | null): PeriodType {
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

export const ManagerSummaryWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { 
    loading, 
    managerError, 
    managerSummary, 
    managerCardTitle,
    weeklyReports,
    weeklyReportsScopeLabel,
    selectedPeriod,
    setSelectedPeriod,
    missingReporters,
    operationalNarratives
  } = useHomeDashboard();

  const [activeTab, setActiveTab] = React.useState<"missing" | "narratives">("missing");
  const [hoveredNarrative, setHoveredNarrative] = React.useState<"risks" | "plans" | "recommendations" | null>(null);
  const [calloutTarget, setCalloutTarget] = React.useState<HTMLElement | null>(null);

  const totalMissing = missingReporters.reduce((sum, dept) => sum + dept.employees.length, 0);
  const totalRisks = operationalNarratives.risks.length;
  const totalPlans = operationalNarratives.nextPlans.length;
  const totalRecs = operationalNarratives.recommendations.length;
  const totalNarratives = totalRisks + totalPlans + totalRecs;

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

  const totalWorklog = weeklyReports.reduce((sum, r) => sum + (r.totalWorklog || 0), 0);
  const projectEffort = weeklyReports.reduce((sum, r) => sum + (r.projectEffort || 0), 0);
  const learningEffort = weeklyReports.reduce((sum, r) => sum + (r.learningEffort || 0), 0);
  const seminarEffort = weeklyReports.reduce((sum, r) => sum + (r.seminarEffort || 0), 0);
  const otherEffort = weeklyReports.reduce((sum, r) => sum + (r.otherEffort || 0), 0);

  const headcount = managerSummary.headcount;
  const totalEffort = managerSummary.totalEffort;
  const avgEffort = headcount > 0 ? totalEffort / headcount : 0.0;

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

  const renderActions = () => {
    return (
      <div className={styles.rangeSelectorWrapper}>
        <SelectField
          label="Kỳ"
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
              label="Từ"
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
              label="Đến"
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
    );
  };

  const renderContent = () => {
    if (headcount === 0 || totalEffort === 0) {
      return (
        <div className={styles.combinedGrid}>
          <div className={styles.leftColumn}>
            <div className={styles.widgetContainer}>
              <div className={styles.metaText}>
                {weeklyReportsScopeLabel && `Tổng quan ${weeklyReportsScopeLabel.toLowerCase()} • `}
                {getMonthPeriodLabel(selectedPeriod)}: tuần {selectedPeriod.startWeek} - {selectedPeriod.endWeek}
              </div>
              <div className={styles.emptyState}>
                <Icon iconName="Inbox" className={styles.emptyIcon} />
                <span>{`Không có hoạt động nào được ghi nhận cho ${weeklyReportsScopeLabel} trong kỳ.`}</span>
              </div>
            </div>
          </div>
          <div className={styles.rightColumn}>
            {renderMissingReporters()}
          </div>
        </div>
      );
    }

    return (
      <div className={styles.combinedGrid}>
        <div className={styles.leftColumn}>
          <div className={styles.widgetContainer}>
            <div className={styles.metaText}>
              {weeklyReportsScopeLabel && `Tổng quan ${weeklyReportsScopeLabel.toLowerCase()} • `}
              {getMonthPeriodLabel(selectedPeriod)}: tuần {selectedPeriod.startWeek} - {selectedPeriod.endWeek}
            </div>

            <div className={styles.summaryStats}>
              <div className={styles.summaryStat}>
                <span className={styles.summaryValue}>{managerSummary.totalHeadcount}</span>
                <span className={styles.summaryLabel}>Tổng nhân sự</span>
              </div>
              <div className={styles.summaryStat}>
                <span className={styles.summaryValue}>{formatEffortDays(totalEffort)} ngày</span>
                <span className={styles.summaryLabel}>Tổng effort</span>
              </div>
              <div className={styles.summaryStat}>
                <span className={styles.summaryValue}>{formatEffortDays(avgEffort)} ngày</span>
                <span className={styles.summaryLabel}>Effort bình quân / nhân sự</span>
              </div>
              <div className={styles.summaryStat}>
                <span className={styles.summaryValue}>{totalWorklog}</span>
                <span className={styles.summaryLabel}>Tổng worklog</span>
              </div>
            </div>

            <div className={styles.activityChips}>
              <div className={styles.activityChip}>
                <span className={styles.chipLabel}>Dự án</span>
                <div className={styles.chipStat}>
                  <span className={styles.chipValue}>{formatEffortDays(projectEffort)} ngày</span>
                  <span className={styles.chipPercent}>({((projectEffort / totalEffort) * 100).toFixed(0)}%)</span>
                </div>
              </div>
              <div className={styles.activityChip}>
                <span className={styles.chipLabel}>Học tập</span>
                <div className={styles.chipStat}>
                  <span className={styles.chipValue}>{formatEffortDays(learningEffort)} ngày</span>
                  <span className={styles.chipPercent}>({((learningEffort / totalEffort) * 100).toFixed(0)}%)</span>
                </div>
              </div>
              <div className={styles.activityChip}>
                <span className={styles.chipLabel}>Hội thảo</span>
                <div className={styles.chipStat}>
                  <span className={styles.chipValue}>{formatEffortDays(seminarEffort)} ngày</span>
                  <span className={styles.chipPercent}>({((seminarEffort / totalEffort) * 100).toFixed(0)}%)</span>
                </div>
              </div>
              <div className={styles.activityChip}>
                <span className={styles.chipLabel}>Khác</span>
                <div className={styles.chipStat}>
                  <span className={styles.chipValue}>{formatEffortDays(otherEffort)} ngày</span>
                  <span className={styles.chipPercent}>({((otherEffort / totalEffort) * 100).toFixed(0)}%)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div className={styles.rightColumn}>
          {renderMissingReporters()}
        </div>

        {calloutTarget && hoveredNarrative && (
          <Callout
            className={styles.callout}
            target={calloutTarget}
            isBeakVisible={false}
            directionalHint={DirectionalHint.bottomLeftEdge}
            gapSpace={4}
            onDismiss={() => {
              setCalloutTarget(null);
              setHoveredNarrative(null);
            }}
          >
            <div className={styles.popupExpandedDetails}>
              <div className={styles.detailsHeader}>
                <h4>
                  {hoveredNarrative === "risks" && "Chi tiết Rủi ro / Vấn đề phát sinh"}
                  {hoveredNarrative === "plans" && "Chi tiết Kế hoạch tuần tiếp theo"}
                  {hoveredNarrative === "recommendations" && "Chi tiết Kiến nghị / Đề xuất"}
                </h4>
              </div>
              <div className={styles.popupDetailsList}>
                {hoveredNarrative === "risks" &&
                  operationalNarratives.risks.map((item, idx) => (
                    <div 
                      key={idx} 
                      className={styles.detailItem} 
                      style={{ cursor: "pointer" }}
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('SCROLL_TO_NARRATIVE', { detail: { id: `risk-${item.worklogId}` } }));
                        setCalloutTarget(null);
                        setHoveredNarrative(null);
                      }}
                    >
                      <div className={styles.detailMeta}>
                        <strong className={styles.detailEmpName}>{item.employeeName}</strong>
                        {item.projectTitle && <span className={styles.projectTag}>{item.projectTitle}</span>}
                      </div>
                      <div className={styles.detailText}>{item.text}</div>
                    </div>
                  ))}
                {hoveredNarrative === "plans" &&
                  operationalNarratives.nextPlans.map((item, idx) => (
                    <div 
                      key={idx} 
                      className={styles.detailItem}
                      style={{ cursor: "pointer" }}
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('SCROLL_TO_NARRATIVE', { detail: { id: `nextPlan-${item.worklogId}` } }));
                        setCalloutTarget(null);
                        setHoveredNarrative(null);
                      }}
                    >
                      <div className={styles.detailMeta}>
                        <strong className={styles.detailEmpName}>{item.employeeName}</strong>
                        {item.projectTitle && <span className={styles.projectTag}>{item.projectTitle}</span>}
                      </div>
                      <div className={styles.detailText}>{item.text}</div>
                    </div>
                  ))}
                {hoveredNarrative === "recommendations" &&
                  operationalNarratives.recommendations.map((item, idx) => (
                    <div 
                      key={idx} 
                      className={styles.detailItem}
                      style={{ cursor: "pointer" }}
                      onClick={() => {
                        window.dispatchEvent(new CustomEvent('SCROLL_TO_NARRATIVE', { detail: { id: `recommendation-${item.worklogId}` } }));
                        setCalloutTarget(null);
                        setHoveredNarrative(null);
                      }}
                    >
                      <div className={styles.detailMeta}>
                        <strong className={styles.detailEmpName}>{item.employeeName}</strong>
                        {item.projectTitle && <span className={styles.projectTag}>{item.projectTitle}</span>}
                      </div>
                      <div className={styles.detailText}>{item.text}</div>
                    </div>
                  ))}
              </div>
            </div>
          </Callout>
        )}
      </div>
    );
  };

  const renderMissingReporters = () => {
    return (
      <div className={styles.alertsContainer}>
        <div className={styles.missingHeader}>
          <div className={styles.missingHeaderLeft}>
            <span className={styles.missingTitle}>Danh sách Chưa báo cáo</span>
            {totalMissing > 0 && <span className={styles.tabBadgeRed}>{totalMissing}</span>}
          </div>
          {totalNarratives > 0 && (
            <div className={styles.narrativeBadgesRow}>
              {totalRisks > 0 && (
                <div
                  className={`${styles.narrativeBadge} ${styles.riskBadge}`}
                  onClick={(e) => {
                    if (hoveredNarrative === "risks") {
                      setCalloutTarget(null);
                      setHoveredNarrative(null);
                    } else {
                      setCalloutTarget(e.currentTarget);
                      setHoveredNarrative("risks");
                    }
                  }}
                >
                  <Icon iconName="Warning" /> {totalRisks}
                </div>
              )}
              {totalPlans > 0 && (
                <div
                  className={`${styles.narrativeBadge} ${styles.planBadge}`}
                  onClick={(e) => {
                    if (hoveredNarrative === "plans") {
                      setCalloutTarget(null);
                      setHoveredNarrative(null);
                    } else {
                      setCalloutTarget(e.currentTarget);
                      setHoveredNarrative("plans");
                    }
                  }}
                >
                  <Icon iconName="CalendarWorkWeek" /> {totalPlans}
                </div>
              )}
              {totalRecs > 0 && (
                <div
                  className={`${styles.narrativeBadge} ${styles.recBadge}`}
                  onClick={(e) => {
                    if (hoveredNarrative === "recommendations") {
                      setCalloutTarget(null);
                      setHoveredNarrative(null);
                    } else {
                      setCalloutTarget(e.currentTarget);
                      setHoveredNarrative("recommendations");
                    }
                  }}
                >
                  <Icon iconName="Lightbulb" /> {totalRecs}
                </div>
              )}
            </div>
          )}
        </div>
        <div className={styles.tabContent}>
          {totalMissing === 0 ? (
            <div className={styles.emptyState}>
              <Icon iconName="Completed" className={styles.emptyIconSuccess} />
              <span>100% nhân sự đã nộp báo cáo tuần!</span>
            </div>
          ) : (
            <div className={styles.scrollableArea}>
              {missingReporters.map((dept) => (
                <div key={dept.departmentName} className={styles.deptGroup}>
                  <div className={styles.deptHeader}>
                    <Icon iconName="FabricFolder" className={styles.deptIcon} />
                    <span className={styles.deptTitle}>{dept.departmentName}</span>
                    <span className={styles.deptCount}>({dept.employees.length})</span>
                  </div>
                  <div className={styles.deptChips}>
                    {dept.employees.map((emp) => (
                      <div key={emp.email} className={styles.empChip} title={emp.email}>
                        <span className={styles.empDot} />
                        <span className={styles.empName}>{emp.name}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <HomeCell
      title={managerCardTitle}
      iconName="Teamwork"
      size={size}
      isLoading={loading}
      errorMessage={managerError}
      actions={renderActions()}
      className={styles.compactHomeCell}
    >
      {renderContent()}
    </HomeCell>
  );
};
