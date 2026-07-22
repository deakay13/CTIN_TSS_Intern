import * as React from "react";

import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import type { ISupportAccess } from "@features/supportAccess";

import type { IOperationsDashboardDataSource } from "../models/IOperationsDashboardDataSource";
import { useOperationsDashboardVM } from "../viewmodels/useOperationsDashboardVM";

export interface IOperationsDashboardPageProps {
  access: ISupportAccess;
  dataSource: IOperationsDashboardDataSource;
}

interface IMetricCardProps {
  metric: string;
  label: string;
  value: number;
}

const MetricCard: React.FC<IMetricCardProps> = ({ metric, label, value }) => (
  <li data-metric={metric}>
    <span>{label}</span>
    <strong>{value}</strong>
  </li>
);

export const OperationsDashboardPage: React.FC<IOperationsDashboardPageProps> = ({ access, dataSource }) => {
  const vm = useOperationsDashboardVM({ access, dataSource });

  return (
    <PageLayout
      title="Điều hành HTKT"
      description="Theo dõi workload và rủi ro SLA trong phạm vi được phân quyền."
      actions={<button type="button" aria-label="Làm mới số liệu" onClick={() => { void vm.reload(); }}>Làm mới</button>}
    >
      {vm.isLoading && <PageState kind="loading" message="Đang tải số liệu vận hành." />}
      {vm.error && <PageState kind="error" message={vm.error} action={{ label: "Thử lại", onClick: () => { void vm.reload(); } }} />}
      {vm.metrics && (
        <>
          <ul aria-label="Chỉ số vận hành">
            <MetricCard metric="total" label="Tổng yêu cầu" value={vm.metrics.totalTicketCount} />
            <MetricCard metric="active" label="Đang xử lý" value={vm.metrics.activeTicketCount} />
            <MetricCard metric="at-risk" label="Có rủi ro SLA" value={vm.metrics.atRiskTicketCount} />
            <MetricCard metric="breached" label="Vi phạm SLA" value={vm.metrics.breachedTicketCount} />
            <MetricCard metric="critical" label="Mức nghiêm trọng" value={vm.metrics.criticalTicketCount} />
            <MetricCard metric="major" label="Mức cao" value={vm.metrics.majorTicketCount} />
          </ul>
          <section aria-labelledby="workload-title">
            <h2 id="workload-title">Khối lượng theo người xử lý</h2>
            {vm.metrics.workloadByAssignee.length === 0 ? (
              <PageState kind="empty" message="Chưa có yêu cầu đang được phân công." />
            ) : (
              <ul>
                {vm.metrics.workloadByAssignee.map((workload) => (
                  <li key={workload.assigneeEmail} data-assignee={workload.assigneeEmail}>
                    {workload.assigneeEmail}: {workload.ticketCount}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </PageLayout>
  );
};
