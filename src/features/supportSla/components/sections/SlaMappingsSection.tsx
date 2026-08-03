import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { SlaMappingFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../pages/SlaManagementPage.module.scss";

export const SlaMappingsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const toast = useToast();
  const [seed, setSeed] = React.useState<ISlaProjectSlaMapping>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedSeverity, setSelectedSeverity] = React.useState("all");
  const today = new Date().toISOString().slice(0, 10);
  const effectiveMappings = vm.mappings.filter((mapping) =>
    mapping.effectiveFrom <= today &&
    (!mapping.effectiveTo || mapping.effectiveTo >= today));
  const filteredMappings = React.useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return vm.mappings.filter((mapping) => {
      const policy = vm.policies.find((item) => item.id === mapping.slaDefinitionId);
      const matchesSeverity = selectedSeverity === "all" || mapping.severity === selectedSeverity;
      const haystack = [mapping.projectId, mapping.severity, policy?.code, policy?.version].join(" ").toLowerCase();
      return matchesSeverity && (!query || haystack.indexOf(query) >= 0);
    });
  }, [searchText, selectedSeverity, vm.mappings, vm.policies]);
  const severities = React.useMemo(() => Array.from(new Set(vm.mappings.map((item) => item.severity))).sort(), [vm.mappings]);

  const columns = React.useMemo<Column<ISlaProjectSlaMapping>[]>(() => [
    {
      id: "project",
      title: "Project",
      width: "100px",
      sortAccessor: (mapping) => mapping.projectId,
      render: (mapping) => mapping.projectId,
    },
    {
      id: "severity",
      title: "Severity",
      width: "110px",
      render: (mapping) => mapping.severity,
    },
    {
      id: "sla",
      title: "SLA snapshot",
      width: "170px",
      render: (mapping) => {
        const policy = vm.policies.find((item) =>
          item.id === mapping.slaDefinitionId);
        return policy
          ? `${policy.code} · v${policy.version}`
          : mapping.slaDefinitionId;
      },
    },
    {
      id: "priority",
      title: "Priority",
      width: "90px",
      sortAccessor: (mapping) => mapping.priority,
      render: (mapping) => mapping.priority,
    },
    {
      id: "effective",
      title: "Hiệu lực",
      width: "170px",
      render: (mapping) => (
        <div className={styles.cellStack}>
          <span>{mapping.effectiveFrom}</span>
          <small>{mapping.effectiveTo || "Không giới hạn"}</small>
        </div>
      ),
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "64px",
      align: "center",
      render: (mapping) => vm.canManageCatalog ? (
        <SlaOverflowActions
          ariaLabel={`Thao tác với mapping ${mapping.projectId}`}
          actions={[{
            key: "edit",
            text: "Chỉnh sửa",
            iconName: "Edit",
            onClick: () => { setSeed(mapping); setFormOpen(true); },
          }]}
        />
      ) : null,
    },
  ], [vm.canManageCatalog, vm.policies]);

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "T\u1ed5ng mapping", value: vm.mappings.length },
        {
          label: "\u0110ang hi\u1ec7u l\u1ef1c",
          value: effectiveMappings.length,
          tone: "success",
        },
        {
          label: "Mapping m\u1eb7c \u0111\u1ecbnh",
          value: vm.mappings.filter((item) => item.isDefault).length,
        },
        {
          label: "Project \u0111\u01b0\u1ee3c ph\u1ee7",
          value: new Set(vm.mappings.map((item) => item.projectId)).size,
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <div className={styles.catalogFilters}>
          <select aria-label="Lọc theo severity" value={selectedSeverity} onChange={(event) => setSelectedSeverity(event.target.value)}>
            <option value="all">Tất cả severity</option>
            {severities.map((severity) => <option key={severity} value={severity}>{severity}</option>)}
          </select>
        </div>
        <div className={styles.catalogActions}>
          <input className={styles.catalogSearch} aria-label="Tìm kiếm Project Mapping" placeholder="Tìm kiếm mapping..." type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
          {vm.canManageCatalog && (
            <ActionButton
              iconName="Add"
              label="Tạo mapping"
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
        emptyDescription="Tạo mapping Project + Severity để resolver chọn SLA."
        emptyTitle="Chưa có Project Mapping"
        items={[...filteredMappings]}
      />

      <SlaMappingFlow
        onCancel={() => setFormOpen(false)}
        onSave={async (mapping) => {
          const saved = await vm.saveMapping(mapping);
          if (saved) toast.success("Lưu Project Mapping thành công.");
          else toast.error(vm.error || "Không thể lưu mapping.");
          return saved;
        }}
        open={formOpen}
        policies={vm.policies}
        seed={seed}
      />
    </>
  );
};

export default SlaMappingsSection;
