import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { SlaDefinitionFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import styles from "../../pages/SlaManagementPage.module.scss";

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
      const haystack = [policy.code, policy.severity, policy.status].join(" ").toLowerCase();
      return matchesMonth && matchesYear && (!query || haystack.indexOf(query) >= 0);
    });
  }, [searchText, selectedMonth, selectedYear, vm.policies]);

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
      title: "Severity",
      width: "130px",
      render: (policy) => policy.severity,
    },
    {
      id: "response",
      title: "Response",
      width: "120px",
      render: (policy) => `${policy.responseMinutes}m`,
    },
    {
      id: "resolution",
      title: "Resolution",
      width: "130px",
      render: (policy) => policy.resolutionMinutes
        ? `${policy.resolutionMinutes}m`
        : "—",
    },
    {
      id: "effective",
      title: "Hiệu lực",
      width: "150px",
      sortAccessor: (policy) => policy.effectiveFrom,
      render: (policy) => (
        <span>{policy.effectiveFrom}</span>
      ),
    },
    {
      id: "version",
      title: "Version",
      width: "90px",
      sortAccessor: (policy) => policy.version,
      render: (policy) => `v${policy.version}`,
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
          {policy.status}
        </span>
      ),
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "210px",
      render: (policy) => (
        <div className={styles.compactActions}>
          {vm.canManageCatalog && policy.status !== "Archived" && (
            <ActionButton
              iconName="BranchFork2"
              label="Cập nhật"
              onClick={() => {
                setSeed(policy);
                setFormOpen(true);
              }}
              size="small"
              variant="ghost"
            />
          )}
        </div>
      ),
    },
  ], [vm.canManageCatalog]);

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "T\u1ed5ng s\u1ed1 version", value: vm.policies.length },
        {
          label: "Published",
          value: vm.policies.filter((item) => item.status === "Published").length,
          tone: "success",
        },
        {
          label: "Draft",
          value: vm.policies.filter((item) => item.status === "Draft").length,
          tone: "warning",
        },
        {
          label: "Archived",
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
          <input aria-label="Tìm kiếm SLA" placeholder="Tìm kiếm SLA..." type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
        <span>
          Published version là immutable; cập nhật Published sẽ tạo version mới.
        </span>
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
        emptyDescription="Tạo SLA Definition đầu tiên để bắt đầu catalog."
        emptyTitle="Chưa có SLA Definition"
        items={[...filteredPolicies]}
      />

      <SlaDefinitionFlow
        calendars={vm.calendars}
        onCancel={() => setFormOpen(false)}
        onPublish={async (draft) => {
          const saved = await vm.publish(draft);
          if (saved) {
            await vm.refreshDefinitions();
            toast.success(
            draft.intent === "CreateNewVersion"
              ? "Cập nhật SLA thành công."
              : draft.intent === "UpdateDraft"
                ? "Đã lưu cập nhật Draft."
                : "Đã lưu SLA Draft.",
          );
          }
          else toast.error(vm.error || "Không thể publish SLA.");
          return saved;
        }}
        open={formOpen}
        seed={seed}
      />

    </>
  );
};

export default SlaDefinitionsSection;
