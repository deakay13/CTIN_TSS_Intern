import * as React from "react";
import { Icon } from "@fluentui/react";
import styles from "./OperationalAlertsWidget.module.scss";
import { HomeCell } from "../../ui/HomeCell/HomeCell";
import type { IHomeWidgetProps } from "../../../models/IHomeWidget";
import { useHomeDashboard } from "../../../context/HomeDashboardContext";

export const OperationalAlertsWidget: React.FC<IHomeWidgetProps> = ({ size }) => {
  const { loading, missingReporters, operationalNarratives } = useHomeDashboard();
  const [activeTab, setActiveTab] = React.useState<"missing" | "narratives">("missing");
  const [expandedNarrative, setExpandedNarrative] = React.useState<"risks" | "plans" | "recommendations" | null>(null);

  const totalMissing = missingReporters.reduce((sum, dept) => sum + dept.employees.length, 0);
  const totalRisks = operationalNarratives.risks.length;
  const totalPlans = operationalNarratives.nextPlans.length;
  const totalRecs = operationalNarratives.recommendations.length;
  const totalNarratives = totalRisks + totalPlans + totalRecs;

  const renderContent = () => {
    return (
      <div className={styles.widgetContainer}>
        {/* Compact Selector Tabs */}
        <div className={styles.tabContainer}>
          <button
            type="button"
            className={`${styles.tabButton} ${activeTab === "missing" ? styles.tabActive : ""}`}
            onClick={() => setActiveTab("missing")}
          >
            <span>Chưa báo cáo</span>
            {totalMissing > 0 && <span className={styles.tabBadgeRed}>{totalMissing}</span>}
          </button>
          <button
            type="button"
            className={`${styles.tabButton} ${activeTab === "narratives" ? styles.tabActive : ""}`}
            onClick={() => {
              setActiveTab("narratives");
              setExpandedNarrative(null);
            }}
          >
            <span>Nhận định vận hành</span>
            {totalNarratives > 0 && <span className={styles.tabBadgeBlue}>{totalNarratives}</span>}
          </button>
        </div>

        {/* Tab Content */}
        <div className={styles.tabContent}>
          {activeTab === "missing" ? (
            totalMissing === 0 ? (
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
            )
          ) : (
            // Narratives Tab
            <div className={styles.narrativesContainer}>
              <div className={styles.narrativeCards}>
                {/* Risks Card */}
                <button
                  type="button"
                  className={`${styles.narrativeCard} ${styles.riskCard} ${
                    expandedNarrative === "risks" ? styles.narrativeCardActive : ""
                  }`}
                  onClick={() => setExpandedNarrative(expandedNarrative === "risks" ? null : "risks")}
                >
                  <div className={styles.cardHeader}>
                    <Icon iconName="Warning" />
                    <span className={styles.cardTitle}>Rủi ro / Vấn đề</span>
                  </div>
                  <span className={styles.cardCount}>{totalRisks}</span>
                </button>

                {/* Next Plans Card */}
                <button
                  type="button"
                  className={`${styles.narrativeCard} ${styles.planCard} ${
                    expandedNarrative === "plans" ? styles.narrativeCardActive : ""
                  }`}
                  onClick={() => setExpandedNarrative(expandedNarrative === "plans" ? null : "plans")}
                >
                  <div className={styles.cardHeader}>
                    <Icon iconName="CalendarWorkWeek" />
                    <span className={styles.cardTitle}>Kế hoạch tuần tới</span>
                  </div>
                  <span className={styles.cardCount}>{totalPlans}</span>
                </button>

                {/* Recommendations Card */}
                <button
                  type="button"
                  className={`${styles.narrativeCard} ${styles.recCard} ${
                    expandedNarrative === "recommendations" ? styles.narrativeCardActive : ""
                  }`}
                  onClick={() => setExpandedNarrative(expandedNarrative === "recommendations" ? null : "recommendations")}
                >
                  <div className={styles.cardHeader}>
                    <Icon iconName="Lightbulb" />
                    <span className={styles.cardTitle}>Kiến nghị / Đề xuất</span>
                  </div>
                  <span className={styles.cardCount}>{totalRecs}</span>
                </button>
              </div>

              {/* Expanded Narrative Details List */}
              {expandedNarrative && (
                <div className={styles.expandedDetails}>
                  <div className={styles.detailsHeader}>
                    <h4>
                      {expandedNarrative === "risks" && "Chi tiết Rủi ro / Vấn đề phát sinh"}
                      {expandedNarrative === "plans" && "Chi tiết Kế hoạch tuần tiếp theo"}
                      {expandedNarrative === "recommendations" && "Chi tiết Kiến nghị / Đề xuất"}
                    </h4>
                    <button
                      type="button"
                      className={styles.closeDetailsButton}
                      onClick={() => setExpandedNarrative(null)}
                    >
                      <Icon iconName="Cancel" />
                    </button>
                  </div>
                  <div className={styles.detailsList}>
                    {expandedNarrative === "risks" &&
                      (totalRisks === 0 ? (
                        <div className={styles.noDetails}>Không ghi nhận rủi ro nào.</div>
                      ) : (
                        operationalNarratives.risks.map((item, idx) => (
                          <div 
                            key={idx} 
                            className={styles.detailItem}
                            style={{ cursor: "pointer" }}
                            onClick={() => {
                              window.dispatchEvent(new CustomEvent('SCROLL_TO_NARRATIVE', { detail: { id: `risk-${item.worklogId}` } }));
                            }}
                          >
                            <div className={styles.detailMeta}>
                              <strong className={styles.detailEmpName}>{item.employeeName}</strong>
                              {item.projectTitle && <span className={styles.projectTag}>{item.projectTitle}</span>}
                            </div>
                            <div className={styles.detailText}>{item.text}</div>
                          </div>
                        ))
                      ))}
                    {expandedNarrative === "plans" &&
                      (totalPlans === 0 ? (
                        <div className={styles.noDetails}>Không ghi nhận kế hoạch nào.</div>
                      ) : (
                        operationalNarratives.nextPlans.map((item, idx) => (
                          <div 
                            key={idx} 
                            className={styles.detailItem}
                            style={{ cursor: "pointer" }}
                            onClick={() => {
                              window.dispatchEvent(new CustomEvent('SCROLL_TO_NARRATIVE', { detail: { id: `nextPlan-${item.worklogId}` } }));
                            }}
                          >
                            <div className={styles.detailMeta}>
                              <strong className={styles.detailEmpName}>{item.employeeName}</strong>
                              {item.projectTitle && <span className={styles.projectTag}>{item.projectTitle}</span>}
                            </div>
                            <div className={styles.detailText}>{item.text}</div>
                          </div>
                        ))
                      ))}
                    {expandedNarrative === "recommendations" &&
                      (totalRecs === 0 ? (
                        <div className={styles.noDetails}>Không ghi nhận kiến nghị nào.</div>
                      ) : (
                        operationalNarratives.recommendations.map((item, idx) => (
                          <div 
                            key={idx} 
                            className={styles.detailItem}
                            style={{ cursor: "pointer" }}
                            onClick={() => {
                              window.dispatchEvent(new CustomEvent('SCROLL_TO_NARRATIVE', { detail: { id: `recommendation-${item.worklogId}` } }));
                            }}
                          >
                            <div className={styles.detailMeta}>
                              <strong className={styles.detailEmpName}>{item.employeeName}</strong>
                              {item.projectTitle && <span className={styles.projectTag}>{item.projectTitle}</span>}
                            </div>
                            <div className={styles.detailText}>{item.text}</div>
                          </div>
                        ))
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <HomeCell
      title="Giám sát vận hành"
      iconName="CRMServices"
      size={size}
      isLoading={loading}
      className={styles.compactHomeCell}
    >
      {renderContent()}
    </HomeCell>
  );
};
