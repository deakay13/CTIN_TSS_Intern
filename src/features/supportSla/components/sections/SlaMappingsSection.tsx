import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import { ActionButton } from "@core/ui/buttons";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { SlaMappingFlow } from "../forms";
import { slaSeverityLabel } from "../SlaUiLabels";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaMobileCardList } from "../layout/SlaMobileCardList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

const formatProjectName = (value: string): string => {
  const normalized = value.trim().toLocaleLowerCase("vi-VN");
  return normalized
    ? normalized.charAt(0).toLocaleUpperCase("vi-VN") + normalized.slice(1)
    : "";
};

export const SlaMappingsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const toast = useToast();
  const [seed, setSeed] = React.useState<ISlaProjectSlaMapping>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedSeverity, setSelectedSeverity] = React.useState("all");
  const openCreate = React.useCallback((): void => {
    setSeed(undefined);
    setFormOpen(true);
  }, []);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [{
    id: "sla-mappings:create",
    label: "Tạo liên kết",
    iconName: "Add",
    intent: "primary",
    visible: vm.canManageMapping,
    onInvoke: openCreate,
    ariaLabel: "Tạo liên kết dự án và SLA",
  }], [openCreate, vm.canManageMapping]);
  useRegisterMobileActions("sla-mappings", mobileActions);
  const today = new Date().toISOString().slice(0, 10);
  const effectiveMappings = vm.mappings.filter((mapping) =>
    mapping.effectiveFrom <= today &&
    (!mapping.effectiveTo || mapping.effectiveTo > today));
  const projectLabel = React.useCallback((projectId: number): string => {
    const project = vm.projects.find((item) => item.id === projectId);
    return project?.name || "Không tìm thấy tên dự án";
  }, [vm.projects]);
  const projectName = React.useCallback((projectId: number): string => {
    return formatProjectName(vm.projects.find((item) => item.id === projectId)?.name || "");
  }, [vm.projects]);
  const filteredMappings = React.useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return vm.mappings.filter((mapping) => {
      const matchesSeverity = selectedSeverity === "all" || mapping.severity === selectedSeverity;
      const matchesProjectName = !query || projectName(mapping.projectId).toLowerCase().indexOf(query) >= 0;
      return matchesSeverity && matchesProjectName;
    });
  }, [projectName, searchText, selectedSeverity, vm.mappings]);
  const severities = React.useMemo(() => Array.from(new Set(vm.mappings.map((item) => item.severity))).sort(), [vm.mappings]);
  const mappingPagination = usePagination(filteredMappings, 10, [
    searchText,
    selectedSeverity,
  ]);

  const columns = React.useMemo<Column<ISlaProjectSlaMapping>[]>(() => [
    {
      id: "project",
      title: "Dự án",
      width: "100px",
      sortAccessor: (mapping) => mapping.projectId,
       render: (mapping) => formatProjectName(projectLabel(mapping.projectId)),
    },
    {
      id: "severity",
      title: "Mức độ",
      width: "110px",
      render: (mapping) => slaSeverityLabel(mapping.severity),
    },
    {
      id: "sla",
      title: "Áp dụng SLA",
      width: "170px",
      render: (mapping) => {
        const policy = vm.policies.find((item) =>
          item.id === mapping.slaDefinitionId);
        return policy
          ? policy.code
          : "Không tìm thấy SLA";
      },
    },
    {
      id: "priority",
      title: "Mức độ ưu tiên dự án",
      width: "170px",
      sortAccessor: (mapping) => mapping.priority,
      render: (mapping) => String(mapping.priority),
    },
    {
      id: "effectiveFrom",
      title: "Hiệu lực từ",
      width: "120px",
      sortAccessor: (mapping) => mapping.effectiveFrom,
      render: (mapping) => mapping.effectiveFrom,
    },
    {
      id: "effectiveTo",
      title: "Hiệu lực đến",
      width: "120px",
      sortAccessor: (mapping) => mapping.effectiveTo || "9999-12-31",
      render: (mapping) => mapping.effectiveTo || "Không giới hạn",
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "64px",
      align: "center",
      render: (mapping) => vm.canManageMapping ? (
        <SlaOverflowActions
          ariaLabel={`Thao tác với liên kết ${mapping.projectId}`}
          actions={[{
            key: "edit",
            text: "Chỉnh sửa",
            iconName: "Edit",
            onClick: () => { setSeed(mapping); setFormOpen(true); },
          }]}
        />
      ) : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
    },
  ], [projectLabel, vm.canManageMapping, vm.policies]);

  const visibleColumns = React.useMemo(
    () => isCompactViewport
      ? columns.filter((column) => ["project", "severity", "sla", "priority", "actions"].includes(column.id || ""))
      : columns,
    [columns, isCompactViewport],
  );

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "T\u1ed5ng li\u00ean k\u1ebft", value: vm.mappings.length },
        {
          label: "\u0110ang hi\u1ec7u l\u1ef1c",
          value: effectiveMappings.length,
          tone: "success",
        },
        {
          label: "D\u1ef1 \u00e1n \u0111\u01b0\u1ee3c \u00e1p d\u1ee5ng",
          value: new Set(vm.mappings.map((item) => item.projectId)).size,
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <div className={styles.catalogFilters}>
          <select aria-label="Lọc theo mức độ nghiêm trọng" value={selectedSeverity} onChange={(event) => setSelectedSeverity(event.target.value)}>
            <option value="all">Tất cả mức độ nghiêm trọng</option>
            {severities.map((severity) => <option key={severity} value={severity}>{slaSeverityLabel(severity)}</option>)}
          </select>
        </div>
        <div className={styles.catalogActions}>
          <input className={styles.catalogSearch} aria-label="Tìm theo tên dự án" placeholder="Tìm theo tên dự án..." type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
          {!isMobile && vm.canManageMapping && (
            <ActionButton
              iconName="Add"
              label="Tạo liên kết"
              onClick={openCreate}
              variant="full"
            />
          )}
        </div>
      </div>

      <div className={styles.catalogTableArea}>
        {!isCompactViewport && <div className={styles.slaDesktopTable}>
          <DataTable
            columns={visibleColumns}
            emptyDescription="Tạo liên kết dự án và mức độ nghiêm trọng để hệ thống chọn SLA."
            emptyTitle="Chưa có liên kết dự án"
            items={mappingPagination.paginatedItems}
          />
        </div>}
        {isCompactViewport && <SlaMobileCardList
          cards={mappingPagination.paginatedItems.map((mapping) => ({
            key: String(mapping.id),
            title: formatProjectName(projectLabel(mapping.projectId)),
            subtitle: slaSeverityLabel(mapping.severity),
            actions: vm.canManageMapping ? (
              <SlaOverflowActions
                ariaLabel={`Thao tác với liên kết ${mapping.projectId}`}
                actions={[{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => { setSeed(mapping); setFormOpen(true); } }]}
              />
            ) : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
            fields: [
              { label: "Mức độ", value: slaSeverityLabel(mapping.severity) },
              { label: "Áp dụng SLA", value: vm.policies.find((item) => item.id === mapping.slaDefinitionId)?.code || "Không tìm thấy SLA" },
              { label: "Mức độ ưu tiên dự án", value: String(mapping.priority) },
              { label: "Hiệu lực từ", value: mapping.effectiveFrom },
              { label: "Hiệu lực đến", value: mapping.effectiveTo || "Không giới hạn" },
            ],
            item: mapping,
          }))}
        />}
        <PaginationControls
          className={styles.catalogPagination}
          currentPage={mappingPagination.currentPage}
          onPageChange={mappingPagination.setCurrentPage}
          onPageSizeChange={mappingPagination.setPageSize}
          pageSize={mappingPagination.pageSize}
          pageSizeOptions={[10, 20, 50]}
          totalItems={filteredMappings.length}
          totalPages={mappingPagination.totalPages}
          unit="liên kết"
        />
      </div>

      <SlaMappingFlow
        onCancel={() => setFormOpen(false)}
        onSave={async (mapping) => {
          const saved = await vm.saveMapping(mapping);
          if (saved) toast.success(mapping.id > 0
            ? "Cập nhật ánh xạ dự án thành công."
            : "Tạo ánh xạ dự án thành công.");
          else toast.error(vm.error || "Không thể lưu liên kết dự án. Kiểm tra SLA đã phát hành, dự án và khoảng hiệu lực.");
          return saved;
        }}
        open={formOpen}
        policies={vm.policies}
        projects={vm.projects}
        severityOptions={vm.severityOptions}
        seed={seed}
      />
    </>
  );
};

export default SlaMappingsSection;
