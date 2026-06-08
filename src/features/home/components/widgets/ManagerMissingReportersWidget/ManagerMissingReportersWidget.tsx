import * as React from "react";
import { Icon, Callout, DirectionalHint } from "@fluentui/react";
import { getWeeksInYear } from "@features/reports";
import styles from "./ManagerMissingReportersWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";

interface ISelectOption {
  key: number | string;
  text: string;
}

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
  const listboxIdRef = React.useRef(`week-select-${label.toLowerCase().replace(/\s+/g, "-")}`);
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

export const ManagerMissingReportersWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const {
    loading,
    managerError,
    missingReporters,
    operationalNarratives,
    unreportedWeek,
    setUnreportedWeek,
  } = useHomeDashboard();

  const [hoveredNarrative, setHoveredNarrative] = React.useState<"risks" | "plans" | "recommendations" | null>(null);
  const [calloutTarget, setCalloutTarget] = React.useState<HTMLElement | null>(null);
  const [isWeekDropdownOpen, setIsWeekDropdownOpen] = React.useState<boolean>(false);

  const totalMissing = missingReporters.reduce((sum, dept) => sum + dept.employees.length, 0);
  const totalRisks = operationalNarratives.risks.length;
  const totalPlans = operationalNarratives.nextPlans.length;
  const totalRecs = operationalNarratives.recommendations.length;
  const totalNarratives = totalRisks + totalPlans + totalRecs;

  const currentYear = unreportedWeek?.year || new Date().getFullYear();

  const weekOptions = React.useMemo(() => {
    const isCurrentYear = currentYear === new Date().getFullYear();
    // Lấy toàn bộ tuần trong năm hiện tại, giới hạn tới tuần hiện tại để không chọn tương lai
    return getWeeksInYear(currentYear, isCurrentYear).map((w) => ({
      key: w.value,
      text: `Tuần ${w.value}`,
    }));
  }, [currentYear]);

  const renderActions = () => {
    if (!unreportedWeek) return null;

    return (
      <div className={styles.missingHeaderRight}>
        <div className={styles.rangeSelectorWrapper}>
          <SelectField
            label="Tuần"
            value={unreportedWeek.week}
            options={weekOptions}
            isOpen={isWeekDropdownOpen}
            onOpen={() => setIsWeekDropdownOpen(true)}
            onDismiss={() => setIsWeekDropdownOpen(false)}
            onSelect={(weekNum) => {
              setUnreportedWeek({
                week: Number(weekNum),
                year: currentYear,
              });
            }}
          />
        </div>
        {totalNarratives > 0 && (
          <div className={styles.narrativeBadgesRow}>
            {totalRisks > 0 && (
              <button
                type="button"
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
              </button>
            )}
            {totalPlans > 0 && (
              <button
                type="button"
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
              </button>
            )}
            {totalRecs > 0 && (
              <button
                type="button"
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
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderContent = () => {
    return (
      <div className={styles.tabContent}>
        {totalMissing === 0 ? (
          <div className={styles.emptyState}>
            <Icon iconName="Completed" className={styles.emptyIconSuccess} />
            <span>100% nhân sự đã nộp báo cáo tuần!</span>
          </div>
        ) : (
          <div className={styles.scrollableArea}>
            <div className={styles.departmentsGrid}>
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
          </div>
        )}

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
                        window.dispatchEvent(
                          new CustomEvent("SCROLL_TO_NARRATIVE", { detail: { id: `risk-${item.worklogId}` } })
                        );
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
                        window.dispatchEvent(
                          new CustomEvent("SCROLL_TO_NARRATIVE", { detail: { id: `nextPlan-${item.worklogId}` } })
                        );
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
                        window.dispatchEvent(
                          new CustomEvent("SCROLL_TO_NARRATIVE", {
                            detail: { id: `recommendation-${item.worklogId}` },
                          })
                        );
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

  return (
    <HomeCell
      title={
        <div className={styles.titleContainer}>
          <span>Danh sách Chưa báo cáo</span>
          {totalMissing > 0 && <span className={styles.tabBadgeRed}>{totalMissing}</span>}
        </div>
      }
      iconName="People"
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
