import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import { ActionButton } from "@core/ui/buttons";
import { SearchBox } from "@core/ui/SearchBox";
import { ConfirmDialog, DropdownField } from "@core/ui/fields";
import type { IDropdownOption } from "@core/models";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import type {
  ISlaProjectLinkProjection,
  SlaProjectLinkStatus,
} from "../../models/ISlaProjectMappingSynchronization";
import {
  getProjectSlaEffectiveEndDate,
  PROJECT_OPEN_ENDED_DATE_KEY,
} from "../../policies/ProjectSlaMappingEffectivePeriodPolicy";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { SlaMappingFlow } from "../forms";
import { slaSeverityLabel } from "../SlaUiLabels";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaMobileCardList, SlaStatusDotBadge, type SlaStatusDotTone } from "../layout/SlaMobileCardList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

const formatProjectName = (value: string): string => {
  const normalized = value.trim().toLocaleLowerCase("vi-VN");
  return normalized
    ? normalized.charAt(0).toLocaleUpperCase("vi-VN") + normalized.slice(1)
    : "";
};

const LINK_STATUS_LABELS: Record<SlaProjectLinkStatus, string> = {
  Active: "Còn hạn",
  Expired: "Hết hạn",
  NotStarted: "Chưa hiệu lực",
  ConfigurationError: "Lỗi cấu hình",
};

const getLinkStatusTone = (status: SlaProjectLinkStatus): SlaStatusDotTone => {
  if (status === "Active") return "success";
  if (status === "Expired" || status === "ConfigurationError") return "danger";
  if (status === "NotStarted") return "info";
  return "neutral";
};

export const SlaMappingsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const toast = useToast();
  const [seed, setSeed] = React.useState<ISlaProjectSlaMapping>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [syncConfirmOpen, setSyncConfirmOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedSeverity, setSelectedSeverity] = React.useState("all");
  const openCreate = React.useCallback((): void => {
    setSeed(undefined);
    setFormOpen(true);
  }, []);
  const openSynchronization = React.useCallback((): void => {
    setSyncConfirmOpen(true);
  }, []);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [{
    id: "sla-mappings:synchronize",
    label: "Đồng bộ liên kết dự án",
    iconName: "Sync",
    intent: "primary",
    visible: vm.canManageMapping,
    disabled: vm.mappings.length === 0,
    loading: vm.isSynchronizingMappings,
    onInvoke: openSynchronization,
    ariaLabel: "Đồng bộ trạng thái hiệu lực của liên kết dự án",
  }, {
    id: "sla-mappings:create",
    label: "Tạo liên kết",
    iconName: "Add",
    intent: "primary",
    visible: vm.canManageMapping,
    onInvoke: openCreate,
    ariaLabel: "Tạo liên kết dự án và SLA",
  }], [
    openCreate,
    openSynchronization,
    vm.canManageMapping,
    vm.isSynchronizingMappings,
    vm.mappings.length,
  ]);
  useRegisterMobileActions("sla-mappings", mobileActions);
  const projectionByMappingId = React.useMemo(() => new Map(
    vm.mappingLinkProjections.map((projection) => [projection.mappingId, projection]),
  ), [vm.mappingLinkProjections]);
  const projectById = React.useMemo(() => new Map(
    vm.projects.map((project) => [project.id, project]),
  ), [vm.projects]);
  const getEffectiveTo = React.useCallback(
    (mapping: ISlaProjectSlaMapping): string | undefined =>
      getProjectSlaEffectiveEndDate(mapping, projectById.get(mapping.projectId)),
    [projectById],
  );
  const effectiveMappings = vm.mappingLinkProjections.filter((projection) =>
    projection.status === "Active");
  const expiredMappings = vm.mappingLinkProjections.filter((projection) =>
    projection.status === "Expired");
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
  const severityOptions = React.useMemo<IDropdownOption[]>(() => [
    { value: "all", label: "Tất cả mức độ nghiêm trọng" },
    ...severities.map((severity) => ({
      value: severity,
      label: slaSeverityLabel(severity),
    })),
  ], [severities]);
  const mappingPagination = usePagination(filteredMappings, 10, [
    searchText,
    selectedSeverity,
  ]);

  const statusTitle = React.useCallback((
    projection: ISlaProjectLinkProjection | undefined,
  ): string => {
    if (!projection) return "Chưa xác định trạng thái liên kết";
    if (projection.issue) return projection.issue;
    const date = projection.effectiveTo
      ? ` đến ${projection.effectiveTo}`
      : "";
    const timeZone = projection.timeZone
      ? ` · ${projection.timeZone}`
      : "";
    return `${LINK_STATUS_LABELS[projection.status]}${date}${timeZone}`;
  }, []);

  const renderStatus = React.useCallback((mapping: ISlaProjectSlaMapping) => {
    const projection = projectionByMappingId.get(mapping.id);
    const status = projection?.status || "ConfigurationError";
    const title = statusTitle(projection);
    return (
      <span
        aria-label={title}
        className={styles.statusBadge}
        data-status={status}
        title={title}
      >
        {LINK_STATUS_LABELS[status]}
      </span>
    );
  }, [projectionByMappingId, statusTitle]);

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
      sortAccessor: (mapping) => getEffectiveTo(mapping) || PROJECT_OPEN_ENDED_DATE_KEY,
      render: (mapping) => getEffectiveTo(mapping) || "Không giới hạn",
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "120px",
      sortAccessor: (mapping) =>
        projectionByMappingId.get(mapping.id)?.status || "ConfigurationError",
      render: renderStatus,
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
  ], [getEffectiveTo, projectLabel, projectionByMappingId, renderStatus, vm.canManageMapping, vm.policies]);

  const visibleColumns = React.useMemo(
    () => isCompactViewport
      ? columns.filter((column) => ["project", "severity", "sla", "status", "actions"].includes(column.id || ""))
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
          label: "Hết hạn",
          value: expiredMappings.length,
          tone: expiredMappings.length ? "danger" : "default",
        },
        {
          label: "D\u1ef1 \u00e1n \u0111\u01b0\u1ee3c \u00e1p d\u1ee5ng",
          value: new Set(vm.mappings.map((item) => item.projectId)).size,
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <div className={styles.toolbarSearchField}>
          <SearchBox
            placeholder="Tìm theo mã, tên dự án hoặc mức độ..."
            value={searchText}
            onChange={setSearchText}
          />
        </div>
        <div className={styles.toolbarControlsGroup}>
          <DropdownField
            placeholder="Tất cả mức độ nghiêm trọng"
            value={selectedSeverity}
            options={severityOptions}
            onChange={setSelectedSeverity}
          />
          {!isMobile && vm.canManageMapping && (
            <>
              <ActionButton
                aria-label="Đồng bộ trạng thái hiệu lực của liên kết dự án"
                disabled={vm.mappings.length === 0}
                iconName="Sync"
                label="Đồng bộ liên kết dự án"
                loading={vm.isSynchronizingMappings}
                onClick={openSynchronization}
                variant="full"
              />
              <ActionButton
                iconName="Add"
                label="Tạo liên kết"
                onClick={openCreate}
                variant="full"
              />
            </>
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
            scrollMode="page"
          />
        </div>}
        {isCompactViewport && <SlaMobileCardList
          cards={mappingPagination.paginatedItems.map((mapping) => {
            const projection = projectionByMappingId.get(mapping.id);
            const status = projection?.status || "ConfigurationError";
            return {
              key: String(mapping.id),
              title: formatProjectName(projectLabel(mapping.projectId)),
              subtitle: slaSeverityLabel(mapping.severity),
              status: (
                <SlaStatusDotBadge
                  label={LINK_STATUS_LABELS[status]}
                  tone={getLinkStatusTone(status)}
                />
              ),
              footerActions: vm.canManageMapping ? [
                {
                  key: "edit",
                  label: "Chỉnh sửa",
                  iconName: "Edit",
                  isPrimary: true,
                  onClick: () => { setSeed(mapping); setFormOpen(true); },
                },
              ] : undefined,
              fields: [
                { label: "Mức độ", value: slaSeverityLabel(mapping.severity) },
                { label: "Áp dụng SLA", value: vm.policies.find((item) => item.id === mapping.slaDefinitionId)?.code || "Không tìm thấy SLA" },
                { label: "Mức độ ưu tiên dự án", value: String(mapping.priority) },
                { label: "Hiệu lực từ", value: mapping.effectiveFrom },
                { label: "Hiệu lực đến", value: getEffectiveTo(mapping) || "Không giới hạn" },
              ],
              item: mapping,
            };
          })}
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

      <ConfirmDialog
        cancelDisabled={vm.isSynchronizingMappings}
        confirmDisabled={vm.isSynchronizingMappings || vm.mappings.length === 0}
        confirmLabel={vm.isSynchronizingMappings ? "Đang đồng bộ..." : "Đồng bộ"}
        isConfirmLoading={vm.isSynchronizingMappings}
        onCancel={() => setSyncConfirmOpen(false)}
        onConfirm={async () => {
          const result = await vm.synchronizeMappings();
          if (!result) {
            toast.error(vm.error || "Không thể đồng bộ liên kết dự án.");
            return;
          }
          setSyncConfirmOpen(false);
          const summary = `Đã làm mới ${result.total} liên kết, còn hạn ${result.active}, hết hạn ${result.expired}.`;
          if (result.failed) {
            toast.warning(`${summary} Có ${result.failed} liên kết lỗi cấu hình.`);
          } else {
            toast.success(summary);
          }
        }}
        open={syncConfirmOpen}
        subText="Hệ thống sẽ đọc lại ngày kết thúc dịch vụ của dự án để tính Hiệu lực thực tế đến và trạng thái Còn hạn/Hết hạn. EffectiveTo gốc của liên kết không bị thay đổi; ngày thực tế là mốc sớm hơn giữa liên kết và dự án."
        title="Đồng bộ liên kết dự án?"
      />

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
        seed={seed}
      />
    </>
  );
};

export default SlaMappingsSection;
