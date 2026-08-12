import * as React from "react";

import {
  Layer,
  MessageBar,
  MessageBarButton,
  MessageBarType,
} from "@fluentui/react";
import { AuditHistoryPanel } from "@core/ui/AuditHistoryPanel";
import { ActionButton } from "@core/ui/buttons";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import { formatSlaInstant } from "../../services/SlaEffectivePeriodPolicy";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { slaCatalogStatusLabel, slaSeverityLabel } from "../SlaUiLabels";
import { SlaDefinitionFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../pages/SlaManagementPage.module.scss";

const formatMinutes = (value?: number): string =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? `${value} phút`
    : "—";

export const SlaDefinitionsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const toast = useToast();
  const [seed, setSeed] =
    React.useState<ISlaPolicyAdministrationRecord>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedMonth, setSelectedMonth] = React.useState("all");
  const [selectedYear, setSelectedYear] = React.useState("all");

  const years = React.useMemo(() => Array.from(new Set(vm.policies
    .map((policy) => policy.effectiveFrom.slice(0, 4))
    .filter((year) => /^\d{4}$/.test(year))))
    .sort((left, right) => right.localeCompare(left)), [vm.policies]);

  const filteredPolicies = React.useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return vm.policies.filter((policy) => {
      const effective = policy.effectiveFrom || "";
      const matchesMonth = selectedMonth === "all" || effective.slice(5, 7) === selectedMonth;
      const matchesYear = selectedYear === "all" || effective.slice(0, 4) === selectedYear;
      const matchesCode = !query || policy.code.toLowerCase().indexOf(query) >= 0;
      return matchesMonth && matchesYear && matchesCode;
    });
  }, [searchText, selectedMonth, selectedYear, vm.policies]);
  const policyPagination = usePagination(filteredPolicies, 10, [
    searchText,
    selectedMonth,
    selectedYear,
  ]);

  const columns = React.useMemo<
    Column<ISlaPolicyAdministrationRecord>[]
  >(() => [
    {
      id: "code",
      title: "Mã SLA",
      width: "150px",
      sortAccessor: (policy) => policy.code,
      render: (policy) => <strong>{policy.code}</strong>,
    },
    {
      id: "severity",
      title: "Mức độ",
      width: "130px",
      render: (policy) => slaSeverityLabel(policy.severity),
    },
    {
      id: "response",
      title: "Phản hồi",
      width: "120px",
      render: (policy) => formatMinutes(policy.responseMinutes),
    },
    {
      id: "onsite",
      title: "Có mặt tại hiện trường",
      width: "120px",
      render: (policy) => formatMinutes(policy.onsiteMinutes),
    },
    {
      id: "workaround",
      title: "Khắc phục tạm thời",
      width: "150px",
      render: (policy) => formatMinutes(policy.workaroundMinutes),
    },
    {
      id: "resolution",
      title: "Xử lý hoàn tất",
      width: "130px",
      render: (policy) => formatMinutes(policy.resolutionMinutes),
    },
    {
      id: "update",
      title: "Chu kỳ cập nhật",
      width: "140px",
      render: (policy) => formatMinutes(policy.updateMinutes),
    },
    {
      id: "effectiveFrom",
      title: "Ngày bắt đầu",
      width: "170px",
      sortAccessor: (policy) => policy.effectiveFrom,
      render: (policy) => (
        <span>
          {formatSlaInstant(policy.effectiveFrom)}
        </span>
      ),
    },
    {
      id: "effectiveTo",
      title: "Ngày kết thúc",
      width: "170px",
      sortAccessor: (policy) => policy.effectiveTo || "",
      render: (policy) => (
        <span>
          {formatSlaInstant(policy.effectiveTo)}
        </span>
      ),
    },
    {
      id: "version",
      title: "Phiên bản",
      width: "110px",
      sortAccessor: (policy) => policy.revisionLabel,
      render: (policy) => policy.revisionLabel,
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "120px",
      render: (policy) => (
        <span
          className={styles.statusBadge}
          data-status={policy.status}
        >
          {slaCatalogStatusLabel(policy.status)}
        </span>
      ),
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "64px",
      align: "center",
      render: (policy) => (
        <SlaOverflowActions
          ariaLabel={`Thao tác với ${policy.code}`}
          actions={[
            {
              key: "history",
              text: "Xem lịch sử phiên bản",
              iconName: "History",
              onClick: () => { void vm.openPolicyHistory(policy); },
            },
            ...(vm.canManageCatalog && policy.status !== "Archived"
              ? [{
                key: "update",
                text: "Cập nhật",
                iconName: "Edit",
                onClick: () => {
                  setSeed(policy);
                  setFormOpen(true);
                },
              }]
              : []),
          ]}
        />
      ),
    },
  ], [vm.canManageCatalog, vm.openPolicyHistory]);

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "Tổng số SLA", value: vm.policies.length },
        {
          label: "Đã phát hành",
          value: vm.policies.filter((item) => item.status === "Published").length,
          tone: "success",
        },
        {
          label: "Bản nháp",
          value: vm.policies.filter((item) => item.status === "Draft").length,
          tone: "warning",
        },
        {
          label: "Đã lưu trữ",
          value: vm.policies.filter((item) => item.status === "Archived").length,
        },
      ]} />
      <div className={`${styles.sectionToolbar} ${styles.definitionsToolbar}`}>
        <div className={styles.definitionsFilters}>
          <select aria-label="Lọc theo tháng" value={selectedMonth} onChange={(event) => setSelectedMonth(event.target.value)}>
            <option value="all">Tất cả tháng</option>
            {Array.from({ length: 12 }, (_, index) => {
              const month = String(index + 1).padStart(2, "0");
              return <option key={month} value={month}>Tháng {index + 1}</option>;
            })}
          </select>
          <select aria-label="Lọc theo năm" value={selectedYear} onChange={(event) => setSelectedYear(event.target.value)}>
            <option value="all">Tất cả năm</option>
            {years.map((year) => <option key={year} value={year}>{year}</option>)}
          </select>
        </div>
        <div className={styles.definitionsActions}>
          <input aria-label="Tìm theo mã SLA" placeholder="Tìm theo mã SLA..." type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
        {vm.canManageCatalog && (
          <ActionButton
            iconName="Add"
            label="Tạo mới"
            onClick={() => {
              setSeed(undefined);
              setFormOpen(true);
            }}
            variant="full"
          />
        )}
        </div>
      </div>

      <DataTable
        columns={columns}
        emptyDescription="Tạo chính sách SLA đầu tiên để bắt đầu danh mục."
        emptyTitle="Chưa có chính sách SLA"
        items={policyPagination.paginatedItems}
      />
      <PaginationControls
        currentPage={policyPagination.currentPage}
        onPageChange={policyPagination.setCurrentPage}
        onPageSizeChange={policyPagination.setPageSize}
        pageSize={policyPagination.pageSize}
        pageSizeOptions={[10, 20, 50]}
        totalItems={filteredPolicies.length}
        totalPages={policyPagination.totalPages}
        unit="chính sách SLA"
      />

      <SlaDefinitionFlow
        calendars={vm.calendars}
        severityOptions={vm.severityOptions}
        onCancel={() => setFormOpen(false)}
        onPublish={async (draft) => {
          const saved = await vm.publish(draft);
          if (saved) {
            await vm.refreshDefinitions();
            toast.success(
            draft.intent === "CreateNewVersion"
              ? "Cập nhật SLA thành công."
              : draft.intent === "UpdateDraft"
                ? "Đã lưu cập nhật bản nháp."
                : "Đã lưu bản nháp SLA.",
          );
          }
          else toast.error(vm.error || "Không thể phát hành SLA.");
          return saved;
        }}
        open={formOpen}
        seed={seed}
      />

      <AuditHistoryPanel
        onDismiss={vm.closePolicyHistory}
        state={vm.policyHistory}
      />

      {vm.policyHistory.isOpen && vm.policyHistory.errorMessage && (
        <Layer>
          <div style={{
            position: "fixed",
            top: 72,
            right: 16,
            left: 16,
            maxWidth: 440,
            marginLeft: "auto",
            zIndex: 1_000_001,
          }}>
            <MessageBar
              actions={(
                <MessageBarButton onClick={() => {
                  void vm.retryPolicyHistory();
                }}>
                  Thử lại
                </MessageBarButton>
              )}
              messageBarType={MessageBarType.error}
            >
              {vm.policyHistory.errorMessage}
            </MessageBar>
          </div>
        </Layer>
      )}

    </>
  );
};

export default SlaDefinitionsSection;
