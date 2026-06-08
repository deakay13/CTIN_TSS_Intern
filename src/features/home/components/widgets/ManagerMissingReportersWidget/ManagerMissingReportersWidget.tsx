import * as React from "react";
import { Icon, Callout, DirectionalHint } from "@fluentui/react";
import { WeekSelector } from "@features/reports";
import styles from "./ManagerMissingReportersWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";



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

  const totalMissing = missingReporters.reduce((sum, dept) => sum + dept.employees.length, 0);
  const totalRisks = operationalNarratives.risks.length;
  const totalPlans = operationalNarratives.nextPlans.length;
  const totalRecs = operationalNarratives.recommendations.length;
  const totalNarratives = totalRisks + totalPlans + totalRecs;



  const renderActions = () => {
    if (!unreportedWeek) return null;

    return (
      <div className={styles.missingHeaderRight}>
        <div className={styles.rangeSelectorWrapper}>
          <WeekSelector
            week={unreportedWeek.week}
            year={unreportedWeek.year}
            onChange={(weekNum, yearNum) => {
              setUnreportedWeek({
                week: weekNum,
                year: yearNum,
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
