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

import type { ISlaProjectSlaMapping } from "../../models/ISlaMapping";
import {
  getProjectSlaEffectiveEndDate,
} from "../../policies/ProjectSlaMappingEffectivePeriodPolicy";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { SlaMappingFlow } from "../forms";
import { slaSeverityLabel } from "../SlaUiLabels";
import { SlaCustomerMappingTree, type ICustomerMappingGroup } from "./SlaCustomerMappingTree";
import styles from "../../styles/SlaManagementPage.module.scss";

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

  // Nhóm toàn bộ vm.mappings theo khách hàng
  const allCustomerGroups = React.useMemo<ICustomerMappingGroup[]>(() => {
    const groupMap = new Map<string, ICustomerMappingGroup>();

    vm.mappings.forEach((mapping) => {
      const project = projectById.get(mapping.projectId);
      let key: string;
      let customerId: number | undefined;
      let customerCode: string | undefined;
      let customerName: string;

      if (project?.customerId && project.customerId > 0) {
        customerId = project.customerId;
        key = `id:${customerId}`;
        customerCode = project.customerCode?.trim() || undefined;
        customerName =
          project.customerName?.trim() ||
          customerCode ||
          `Khách hàng #${customerId}`;
      } else if (project?.customerCode && project.customerCode.trim()) {
        const code = project.customerCode.trim();
        key = `code:${code.toLowerCase()}`;
        customerCode = code;
        customerName = project.customerName?.trim() || code;
      } else if (project?.customerName && project.customerName.trim()) {
        const name = project.customerName.trim();
        key = `name:${name.toLowerCase()}`;
        customerName = name;
      } else {
        key = "unidentified";
        customerName = "Chưa xác định khách hàng";
      }

      const existing = groupMap.get(key);
      if (existing) {
        existing.mappings.push(mapping);
      } else {
        groupMap.set(key, {
          key,
          customerId,
          customerCode,
          customerName,
          mappings: [mapping],
        });
      }
    });

    return Array.from(groupMap.values());
  }, [projectById, vm.mappings]);

  // Bộ lọc tìm kiếm và mức độ nghiêm trọng
  const filteredCustomerGroups = React.useMemo<ICustomerMappingGroup[]>(() => {
    const query = searchText.trim().toLowerCase();
    const result: ICustomerMappingGroup[] = [];

    allCustomerGroups.forEach((group) => {
      // 1. Lọc theo severity
      const severityMatchedMappings = group.mappings.filter(
        (m) => selectedSeverity === "all" || m.severity === selectedSeverity,
      );
      if (severityMatchedMappings.length === 0) {
        return;
      }

      // 2. Lọc theo search query
      if (!query) {
        result.push({
          ...group,
          mappings: severityMatchedMappings,
        });
        return;
      }

      const isCustomerMatch =
        Boolean(group.customerName && group.customerName.toLowerCase().indexOf(query) >= 0) ||
        Boolean(group.customerCode && group.customerCode.toLowerCase().indexOf(query) >= 0);

      if (isCustomerMatch) {
        // Tên hoặc mã khách hàng khớp: hiển thị toàn bộ dự án còn phù hợp với bộ lọc mức độ
        result.push({
          ...group,
          mappings: severityMatchedMappings,
        });
      } else {
        // Chỉ dự án khớp: hiển thị khách hàng và chỉ các dự án khớp
        const matchedMappings = severityMatchedMappings.filter((m) => {
          const project = projectById.get(m.projectId);
          const nameMatches = Boolean(project?.name && project.name.toLowerCase().indexOf(query) >= 0);
          const codeMatches = Boolean(project?.code && project.code.toLowerCase().indexOf(query) >= 0);
          const severityMatches = Boolean(
            (m.severity && m.severity.toLowerCase().indexOf(query) >= 0) ||
            (slaSeverityLabel(m.severity) && slaSeverityLabel(m.severity).toLowerCase().indexOf(query) >= 0),
          );
          return nameMatches || codeMatches || severityMatches;
        });

        if (matchedMappings.length > 0) {
          result.push({
            ...group,
            mappings: matchedMappings,
          });
        }
      }
    });

    // Sắp xếp: Khách hàng có tên theo thứ tự tiếng Việt, nhóm "Chưa xác định khách hàng" xếp cuối
    result.sort((a, b) => {
      if (a.key === "unidentified") return 1;
      if (b.key === "unidentified") return -1;
      return a.customerName.localeCompare(b.customerName, "vi-VN");
    });

    return result;
  }, [allCustomerGroups, projectById, searchText, selectedSeverity]);

  // Quản lý trạng thái mở/đóng cây
  const [userExpandedKeys, setUserExpandedKeys] = React.useState<Set<string>>(() => new Set());
  const [searchOverrides, setSearchOverrides] = React.useState<Map<string, boolean>>(() => new Map());

  // Khi xóa nội dung tìm kiếm, xóa override để trở về trạng thái mở/đóng do người dùng chọn trước đó
  React.useEffect(() => {
    if (!searchText.trim()) {
      setSearchOverrides(new Map());
    }
  }, [searchText]);

  const isSearching = Boolean(searchText.trim());

  const effectiveExpandedKeys = React.useMemo<Set<string>>(() => {
    if (isSearching) {
      const keys = new Set<string>();
      filteredCustomerGroups.forEach((group) => {
        const override = searchOverrides.get(group.key);
        if (override !== false) {
          keys.add(group.key);
        }
      });
      return keys;
    }
    return userExpandedKeys;
  }, [filteredCustomerGroups, isSearching, searchOverrides, userExpandedKeys]);

  const toggleGroup = React.useCallback((key: string) => {
    if (isSearching) {
      setSearchOverrides((prev) => {
        const next = new Map(prev);
        const currentlyExpanded = effectiveExpandedKeys.has(key);
        next.set(key, !currentlyExpanded);
        return next;
      });
    } else {
      setUserExpandedKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) {
          next.delete(key);
        } else {
          next.add(key);
        }
        return next;
      });
    }
  }, [effectiveExpandedKeys, isSearching]);

  // Dropdown lọc mức độ nghiêm trọng
  const severities = React.useMemo(
    () => Array.from(new Set(vm.mappings.map((item) => item.severity))).sort(),
    [vm.mappings],
  );
  const severityOptions = React.useMemo<IDropdownOption[]>(() => [
    { value: "all", label: "Tất cả mức độ nghiêm trọng" },
    ...severities.map((severity) => ({
      value: severity,
      label: slaSeverityLabel(severity),
    })),
  ], [severities]);

  // Phân trang nhóm khách hàng bằng hook chuẩn của core.
  const customerPagination = usePagination(filteredCustomerGroups, 10, [
    searchText,
    selectedSeverity,
  ]);

  return (
    <>
      <div className={styles.sectionToolbar}>
        <div className={styles.toolbarSearchField}>
          <SearchBox
            placeholder="Tìm theo khách hàng, mã hoặc tên dự án..."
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
        <SlaCustomerMappingTree
          groups={customerPagination.paginatedItems}
          expandedGroupKeys={effectiveExpandedKeys}
          onToggleGroup={toggleGroup}
          canManageMapping={vm.canManageMapping}
          onEditMapping={(mapping) => {
            setSeed(mapping);
            setFormOpen(true);
          }}
          policies={vm.policies}
          projectById={projectById}
          projectionByMappingId={projectionByMappingId}
          getEffectiveTo={getEffectiveTo}
          isCompactViewport={isCompactViewport}
          isMobile={isMobile}
          emptyTitle="Chưa có liên kết dự án"
          emptyDescription="Tạo liên kết dự án và mức độ nghiêm trọng để hệ thống chọn SLA."
          isFiltered={Boolean(searchText.trim() || selectedSeverity !== "all")}
          scrollMode="page"
        />

        <PaginationControls
          className={styles.catalogPagination}
          currentPage={customerPagination.currentPage}
          onPageChange={customerPagination.setCurrentPage}
          onPageSizeChange={customerPagination.setPageSize}
          pageSize={customerPagination.pageSize}
          pageSizeOptions={[10, 20, 50]}
          totalItems={filteredCustomerGroups.length}
          totalPages={customerPagination.totalPages}
          unit="khách hàng"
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
          const outsideProjectPeriod = (result.projections || [])
            .filter((projection) => projection.status === "OutsideProjectPeriod")
            .length;
          const summary = `Đã làm mới ${result.total} liên kết, còn hạn ${result.active}, hết hạn ${result.expired}.`;
          const notices = [
            outsideProjectPeriod
              ? `Có ${outsideProjectPeriod} liên kết ngoài thời hạn dự án`
              : "",
            result.failed ? `Có ${result.failed} liên kết lỗi cấu hình` : "",
          ].filter(Boolean);
          if (notices.length) {
            toast.warning(`${summary} ${notices.join("; ")}.`);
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
        onSave={async (mappings) => {
          for (const mapping of mappings) {
            if (!await vm.saveMapping(mapping)) {
              toast.error(vm.error || "Không thể lưu liên kết dự án. Kiểm tra SLA đã phát hành, dự án và khoảng hiệu lực.");
              return false;
            }
          }
          const firstMapping = mappings[0];
          toast.success(firstMapping?.id > 0
            ? "Cập nhật ánh xạ dự án thành công."
            : mappings.length > 1
              ? `Đã tạo ${mappings.length} ánh xạ dự án thành công.`
              : "Tạo ánh xạ dự án thành công.");
          return true;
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
