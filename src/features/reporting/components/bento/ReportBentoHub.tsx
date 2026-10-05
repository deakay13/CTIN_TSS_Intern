import * as React from "react";
import { DefaultButton, Icon, Shimmer, ShimmerElementType } from "@fluentui/react";
import { EmployeeAvatar } from "@core/ui/EmployeeAvatar";
import { ViewButton } from "@core/ui/buttons";

import type {
  IReportCustomerProjectMetrics,
  IReportWorkloadRow,
} from "../../domain/models/ReportDetailModels";
import type { IReportWorkloadState } from "../../viewmodels/useReportWorkloadVM";
import type { IReportCustomerProjectState } from "../../viewmodels/useReportCustomerProjectVM";

import styles from "../../styles/ReportPhase2.module.scss";
import ReportDataQualityNotice from "../ReportDataQualityNotice";

export interface IReportBentoHubProps {
  readonly workloadState?: IReportWorkloadState;
  readonly customerProjectState?: IReportCustomerProjectState;
  readonly canViewWorkload?: boolean;
  readonly canViewCustomerProject?: boolean;
  readonly canDrilldown?: boolean;
  readonly unassignedCount?: number;
  onRetryWorkload?(): void;
  onRetryCustomerProject?(): void;
  onSelectTab(tabKey: "workload" | "customer-project"): void;
  onOpenEngineer?(row: IReportWorkloadRow): void;
  onOpenUnassigned?(): void;
  onOpenCustomer?(row: IReportCustomerProjectMetrics): void;
}

const renderSkeletonList = () => (
  <div className={styles.bentoSkeletonList}>
    {[1, 2, 3, 4, 5].map((item) => (
      <div className={styles.bentoSkeletonRow} key={item}>
        <Shimmer
          shimmerElements={[
            { type: ShimmerElementType.circle, height: 32 },
            { type: ShimmerElementType.gap, width: 12 },
            { type: ShimmerElementType.line, height: 16, width: "50%" },
            { type: ShimmerElementType.gap, width: "auto" },
            { type: ShimmerElementType.line, height: 20, width: 60 },
          ]}
        />
      </div>
    ))}
  </div>
);

export const ReportBentoHub: React.FC<IReportBentoHubProps> = ({
  workloadState,
  customerProjectState,
  canViewWorkload = true,
  canViewCustomerProject = true,
  canDrilldown = true,
  onSelectTab,
  onOpenEngineer,
  onOpenUnassigned,
  onOpenCustomer,
  onRetryWorkload,
  onRetryCustomerProject,
  unassignedCount,
}) => {

  // Process engineer workload data
  const engineerRows = React.useMemo(() => {
    if (!workloadState || workloadState.kind !== "ready") return [];
    return workloadState.rows
      .filter((r) => r.groupKind === "Engineer")
      .sort((a, b) => b.assigned - a.assigned);
  }, [workloadState]);

  const totalEngineers = engineerRows.length;
  const topEngineers = React.useMemo(() => engineerRows.slice(0, 5), [engineerRows]);
  const unassigned = unassignedCount ?? 0;
  const hasUnassignedMetric = unassignedCount !== undefined;
  const maxAssigned = React.useMemo(() => {
    return Math.max(...topEngineers.map((r) => r.assigned), unassigned, 1);
  }, [topEngineers, unassigned]);
  const hasEngineerWorkload = topEngineers.length > 0 || hasUnassignedMetric;

  // Process customer partner data
  const customerRows = React.useMemo(() => {
    if (!customerProjectState || customerProjectState.kind !== "ready") return [];
    return customerProjectState.rows
      .filter((r) => !r.isOutOfScope && r.grain === "CustomerProject")
      .sort((a, b) => b.ticketVolume - a.ticketVolume);
  }, [customerProjectState]);

  const totalPartners = customerRows.length;
  const topPartners = React.useMemo(() => customerRows.slice(0, 5), [customerRows]);

  if (!canViewWorkload && !canViewCustomerProject) return null;

  return (
    <section
      aria-label="Tóm tắt phân bổ trọng điểm"
      className={styles.bentoHub}
      data-layout="bento-hub"
    >
      {/* Thẻ Bento 1: Khối lượng Kỹ sư */}
      {canViewWorkload && (
        <article className={styles.bentoCard} aria-labelledby="bento-workload-title">
          <header className={styles.bentoHeader}>
            <div className={styles.bentoTitleGroup}>
              <div className={`${styles.bentoIconBadge} ${styles.bentoIconEngineer}`}>
                <Icon iconName="People" aria-hidden="true" />
              </div>
              <div>
                <h3 className={styles.bentoTitle} id="bento-workload-title">
                  Khối lượng kỹ sư
                </h3>
                <p className={styles.bentoSubtitle}>Top kỹ sư phụ trách nhiều phiếu phát sinh trong kỳ báo cáo</p>
              </div>
            </div>

            <DefaultButton
              className={styles.bentoViewAllButton}
              iconProps={{ iconName: "View" }}
              onClick={() => onSelectTab("workload")}
              text={totalEngineers > 0 ? `Xem tất cả (${totalEngineers} kỹ sư)` : "Xem chi tiết khối lượng"}
            />
          </header>

          <div className={styles.bentoContent}>
            {workloadState?.kind === "ready" && <ReportDataQualityNotice compact dataQuality={workloadState.dataQuality} />}
            {(!workloadState || workloadState.kind === "loading" || workloadState.kind === "idle") && (
              renderSkeletonList()
            )}

            {workloadState?.kind === "empty" && !hasUnassignedMetric && (
              <div className={styles.bentoEmptyState}>
                <Icon iconName="Info" className={styles.bentoEmptyIcon} aria-hidden="true" />
                <p>Không có phiếu hỗ trợ được phân công cho kỹ sư trong kỳ báo cáo.</p>
              </div>
            )}

            {workloadState?.kind === "error" && (
              <div className={styles.bentoErrorState}>
                <Icon iconName="Warning" className={styles.bentoErrorIcon} aria-hidden="true" />
                <p>Không thể tải khối lượng công việc.</p>
                {onRetryWorkload && <DefaultButton text="Thử lại" onClick={onRetryWorkload} />}
              </div>
            )}

            {workloadState?.kind === "ready" && !hasEngineerWorkload && (
              <div className={styles.bentoEmptyState}>
                <Icon iconName="Info" className={styles.bentoEmptyIcon} aria-hidden="true" />
                <p>Không có phiếu hỗ trợ được phân công cho kỹ sư trong kỳ báo cáo.</p>
              </div>
            )}

            {(workloadState?.kind === "ready" || workloadState?.kind === "empty") && hasEngineerWorkload && (
              <ul className={styles.bentoList} role="list" aria-label="Danh sách kỹ sư nổi bật">
                {topEngineers.map((engineer, idx) => {
                  const relativePercent = Math.min(
                    Math.round((engineer.assigned / maxAssigned) * 100),
                    100,
                  );
                  const overdueCount = engineer.overdue.kind === "count" ? engineer.overdue.value : undefined;
                  return (
                    <li className={styles.bentoListItem} key={engineer.groupKey || idx}>
                      <EmployeeAvatar name={engineer.groupLabel} email={engineer.groupKey} size={32} />
                      <div className={styles.bentoRowMain}>
                        <div className={styles.bentoRowHeader}>
                          <span className={styles.bentoItemName} title={engineer.groupLabel}>
                            {engineer.groupLabel}
                          </span>
                          <span className={styles.bentoItemValue}>
                            {engineer.assigned.toLocaleString("vi-VN")} phiếu
                          </span>
                        </div>

                        {/* Relative Volume Bar */}
                        <div
                          className={styles.bentoProgressBar}
                          role="progressbar"
                          aria-valuenow={engineer.assigned}
                          aria-valuemin={0}
                          aria-valuemax={maxAssigned}
                          aria-label={`Tỷ lệ số phiếu tương đối của ${engineer.groupLabel}`}
                        >
                          <div
                            className={styles.bentoProgressFill}
                            style={{ width: `${relativePercent}%` }}
                          />
                        </div>

                        <div className={styles.bentoItemSub}>
                          <span>Đang xử lý: {engineer.inProgress} · Chờ: {engineer.waiting}</span>
                          {(overdueCount === undefined || overdueCount > 0) && (
                            <span className={styles.bentoOverdueNotice}>
                              · Quá hạn: {overdueCount === undefined ? "Chưa có dữ liệu" : overdueCount}
                            </span>
                          )}
                        </div>
                      </div>

                      {canDrilldown && onOpenEngineer && (
                        <ViewButton
                          aria-label={`Xem phiếu của kỹ sư ${engineer.groupLabel}`}
                          title={`Xem phiếu của kỹ sư ${engineer.groupLabel}`}
                          variant="icon"
                          onClick={() => onOpenEngineer(engineer)}
                        />
                      )}
                    </li>
                  );
                })}
                {hasUnassignedMetric && (
                  <li className={styles.bentoListItem} key="unassigned">
                    <EmployeeAvatar name="Chưa phân công" size={32} />
                    <div className={styles.bentoRowMain}>
                      <div className={styles.bentoRowHeader}>
                        <span className={styles.bentoItemName}>Chưa phân công</span>
                        <span className={styles.bentoItemValue}>
                          {unassigned.toLocaleString("vi-VN")} phiếu
                        </span>
                      </div>
                      <div
                        aria-label="Tỷ lệ số phiếu chưa phân công tương đối"
                        aria-valuemax={maxAssigned}
                        aria-valuemin={0}
                        aria-valuenow={unassigned}
                        className={styles.bentoProgressBar}
                        role="progressbar"
                      >
                        <div
                          className={styles.bentoProgressFill}
                          style={{ width: `${Math.min(Math.round((unassigned / maxAssigned) * 100), 100)}%` }}
                        />
                      </div>
                      <div className={styles.bentoItemSub}>Chưa có kỹ sư phụ trách</div>
                    </div>
                    {canDrilldown && onOpenUnassigned && (
                      <ViewButton
                        aria-label="Xem phiếu chưa phân công"
                        title="Xem phiếu chưa phân công"
                        variant="icon"
                        onClick={onOpenUnassigned}
                      />
                    )}
                  </li>
                )}
              </ul>
            )}
          </div>


        </article>
      )}

      {/* Thẻ Bento 2: Khách hàng & Dự án */}
      {canViewCustomerProject && (
        <article className={styles.bentoCard} aria-labelledby="bento-customer-title">
          <header className={styles.bentoHeader}>
            <div className={styles.bentoTitleGroup}>
              <div className={`${styles.bentoIconBadge} ${styles.bentoIconCustomer}`}>
                <Icon iconName="CityNext" aria-hidden="true" />
              </div>
              <div>
                <h3 className={styles.bentoTitle} id="bento-customer-title">
                  Khách hàng & Dự án
                </h3>
                <p className={styles.bentoSubtitle}>Phiếu phát sinh trong kỳ báo cáo theo khách hàng và dự án</p>
              </div>
            </div>

            <DefaultButton
              className={styles.bentoViewAllButton}
              iconProps={{ iconName: "View" }}
              onClick={() => onSelectTab("customer-project")}
              text={totalPartners > 0 ? `Xem tất cả (${totalPartners} nhóm khách hàng/dự án)` : "Xem chi tiết đối tác"}
            />
          </header>

          <div className={styles.bentoContent}>
            {customerProjectState?.kind === "ready" && <ReportDataQualityNotice compact dataQuality={customerProjectState.dataQuality} />}
            {(!customerProjectState || customerProjectState.kind === "loading" || customerProjectState.kind === "idle") && (
              renderSkeletonList()
            )}

            {customerProjectState?.kind === "empty" && (
              <div className={styles.bentoEmptyState}>
                <Icon iconName="Info" className={styles.bentoEmptyIcon} aria-hidden="true" />
                <p>Không có khách hàng hoặc dự án phát sinh phiếu trong kỳ báo cáo.</p>
              </div>
            )}

            {customerProjectState?.kind === "error" && (
              <div className={styles.bentoErrorState}>
                <Icon iconName="Warning" className={styles.bentoErrorIcon} aria-hidden="true" />
                <p>Không thể nạp dữ liệu đối tác.</p>
                {onRetryCustomerProject && <DefaultButton text="Thử lại" onClick={onRetryCustomerProject} />}
              </div>
            )}

            {customerProjectState?.kind === "ready" && topPartners.length === 0 && (
              <div className={styles.bentoEmptyState}>
                <Icon iconName="Info" className={styles.bentoEmptyIcon} aria-hidden="true" />
                <p>Chưa có đối tác trong phạm vi báo cáo.</p>
              </div>
            )}

            {customerProjectState?.kind === "ready" && topPartners.length > 0 && (
              <>
              <ul className={styles.partnerCardList} aria-label="Tóm tắt khách hàng và dự án">
                {topPartners.map((customer, idx) => {
                  const totalEvaluated = customer.slaMetCount + customer.slaBreachedCount;
                  const customerName = customer.customerName || customer.customerCode || "Khác";
                  const projectName = customer.projectName || customer.projectCode || "Chưa có dự án";
                  return <li className={styles.partnerCard} key={`${customer.customerCode || idx}/${customer.projectCode || ""}`}>
                    <div className={styles.partnerCardHeader}>
                      <strong className={styles.partnerCardCustomer}>{customerName}</strong>
                      <strong className={styles.partnerCardCount}>{customer.ticketVolume.toLocaleString("vi-VN")} phiếu</strong>
                    </div>
                    <span className={styles.partnerCardProject}>{projectName}</span>
                    <dl className={styles.partnerCardStats}>
                      <div><dt>Đạt SLA / Đã đánh giá</dt><dd>{totalEvaluated > 0 ? `${customer.slaMetCount}/${totalEvaluated} (${Math.round(customer.slaMetCount / totalEvaluated * 100)}%)` : "Chưa có dữ liệu"}</dd></div>
                      <div><dt>Vi phạm</dt><dd>{customer.slaBreachedCount}</dd></div>
                      <div><dt>Chưa cấu hình</dt><dd>{customer.slaNotConfiguredCount}</dd></div>
                    </dl>
                    {canDrilldown && onOpenCustomer && <div className={styles.partnerCardActions}>
                      <ViewButton
                        label="Xem phiếu"
                        variant="full"
                        onClick={() => onOpenCustomer(customer)} />
                    </div>}
                  </li>;
                })}
              </ul>
              <div className={styles.partnerTableScroll} tabIndex={0} role="region" aria-label="Bảng tóm tắt khách hàng và dự án, cuộn ngang khi cần">
                <table className={styles.partnerTable}>
                  <caption>Top 5 khách hàng/dự án theo số phiếu. Tỷ lệ SLA tính trên phiếu đã có kết quả đạt hoặc vi phạm.</caption>
                  <thead><tr>
                    <th scope="col">Khách hàng</th><th scope="col">Dự án</th><th scope="col">Phiếu</th>
                    <th scope="col">Đạt SLA / Đã đánh giá</th><th scope="col">Vi phạm</th><th scope="col">Chưa cấu hình</th>
                    {canDrilldown && onOpenCustomer && <th scope="col">Xem</th>}
                  </tr></thead>
                  <tbody>{topPartners.map((customer, idx) => {
                    const totalEvaluated = customer.slaMetCount + customer.slaBreachedCount;
                    const partnerName = `${customer.customerName || customer.customerCode || "Khác"} / ${customer.projectName || customer.projectCode || "Chưa có dự án"}`;
                    return <tr key={`${customer.customerCode || idx}/${customer.projectCode || ""}`}>
                      <th scope="row">{customer.customerName || customer.customerCode || "Khác"}</th>
                      <td>{customer.projectName || customer.projectCode || "Chưa có dự án"}</td>
                      <td className={styles.bentoItemValue}>{customer.ticketVolume.toLocaleString("vi-VN")}</td>
                      <td className={styles.bentoSlaGrounded}>
                        {totalEvaluated > 0
                          ? `${customer.slaMetCount}/${totalEvaluated} phiếu đã có kết quả (${Math.round(customer.slaMetCount / totalEvaluated * 100)}%)`
                          : "Chưa có dữ liệu đánh giá"}
                      </td>
                      <td>{customer.slaBreachedCount}</td><td aria-label={`Chưa cấu hình: ${customer.slaNotConfiguredCount}`}>{customer.slaNotConfiguredCount}</td>
                      {canDrilldown && onOpenCustomer && <td><ViewButton
                        aria-label={`Xem phiếu của đối tác ${partnerName}`}
                        title={`Xem phiếu của đối tác ${partnerName}`} variant="icon"
                        onClick={() => onOpenCustomer(customer)} /></td>}
                    </tr>;
                  })}</tbody>
                </table>
              </div>
              </>
            )}
          </div>


        </article>
      )}
    </section>
  );
};

export default ReportBentoHub;
