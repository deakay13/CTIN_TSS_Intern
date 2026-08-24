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

import type { ISlaWarningPolicyDefinition } from "../../models/ISlaPolicyAdministration";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import {
  slaCatalogStatusLabel,
  slaNotificationChannelLabel,
  slaWarningActionLabel,
  slaWarningMilestoneLabel,
} from "../SlaUiLabels";
import { SlaWarningFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaMobileCardList } from "../layout/SlaMobileCardList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

const formatSlaThreshold = (thresholdMinutes: number): string => {
  if (thresholdMinutes >= 24 * 60) {
    return `${(thresholdMinutes / (24 * 60)).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} ngày`;
  }
  if (thresholdMinutes >= 60) {
    return `${(thresholdMinutes / 60).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} giờ`;
  }
  return `${thresholdMinutes} phút`;
};

export const SlaWarningsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const toast = useToast();
  const [seed, setSeed] =
    React.useState<ISlaWarningPolicyDefinition>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [isImportingWarnings, setIsImportingWarnings] = React.useState(false);
  const warningImportInputRef = React.useRef<HTMLInputElement>(null);
  const [searchText, setSearchText] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const openCreate = React.useCallback((): void => {
    setSeed(undefined);
    setFormOpen(true);
  }, []);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "sla-warnings:create",
      label: "Tạo cảnh báo",
      iconName: "Add",
      intent: "primary",
      visible: vm.canManageNotifications,
      onInvoke: openCreate,
      ariaLabel: "Tạo chính sách cảnh báo SLA",
    },
    {
      id: "sla-warnings:import",
      label: "Nhập Excel",
      iconName: "Upload",
      visible: vm.canManageNotifications,
      disabled: isImportingWarnings,
      loading: isImportingWarnings,
      onInvoke: () => warningImportInputRef.current?.click(),
      ariaLabel: "Nhập chính sách cảnh báo SLA từ Excel",
    },
  ], [isImportingWarnings, openCreate, vm.canManageNotifications]);
  useRegisterMobileActions("sla-warnings", mobileActions);
  const filteredWarnings = React.useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return vm.warnings.filter((warning) => {
      const policy = vm.policies.find((item) => item.id === warning.slaDefinitionId);
      const matchesStatus = selectedStatus === "all" || (selectedStatus === "active" ? warning.isActive : !warning.isActive);
      const haystack = [
        policy?.code,
        warning.milestone,
        warning.action,
        warning.recipientPermissionSets.map((item) => `${item.code} ${item.title}`).join(" "),
        warning.notificationChannels.join(" "),
      ].join(" ").toLowerCase();
      return matchesStatus && (!query || haystack.indexOf(query) >= 0);
    });
  }, [searchText, selectedStatus, vm.policies, vm.warnings]);
  const warningPagination = usePagination(filteredWarnings, 10, [
    searchText,
    selectedStatus,
  ]);

  const warningColumns = React.useMemo<
    Column<ISlaWarningPolicyDefinition>[]
  >(() => [
    {
      id: "sla",
      title: "SLA",
      width: "160px",
      render: (warning) => (
        <strong>
          {vm.policies.find((item) =>
            item.id === warning.slaDefinitionId)?.code ||
            warning.slaDefinitionId}
        </strong>
      ),
    },
    {
      id: "milestone",
      title: "Mốc SLA",
      width: "140px",
      render: (warning) => slaWarningMilestoneLabel(warning.milestone),
    },
    {
      id: "threshold",
      title: "Ngưỡng cảnh báo",
      width: "110px",
      render: (warning) => formatSlaThreshold(warning.thresholdMinutes),
    },
    {
      id: "action",
      title: "Hành động",
      width: "130px",
      render: (warning) => slaWarningActionLabel(warning.action),
    },
    {
      id: "recipients",
      title: "Người tiếp nhận",
      width: "220px",
      wrapText: true,
      render: (warning) => warning.recipientPermissionSets.length
        ? warning.recipientPermissionSets.map((item) => item.title || item.code).join(", ")
        : "Chưa cấu hình",
    },
    {
      id: "channels",
      title: "Kênh gửi",
      width: "140px",
      wrapText: true,
      render: (warning) => warning.notificationChannels
        .map((channel) => slaNotificationChannelLabel(channel))
        .join(", ") || "Chưa cấu hình",
    },
    {
      id: "status",
      title: "Trạng thái chính sách",
      width: "100px",
      render: (warning) => {
        const status = warning.isActive ? "Active" : "Inactive";
        return (
          <span className={styles.statusBadge} data-status={status}>
            {slaCatalogStatusLabel(status)}
          </span>
        );
      },
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "64px",
      align: "center",
      render: (warning) => vm.canManageNotifications ? (
        <SlaOverflowActions
          ariaLabel="Thao tác với chính sách cảnh báo"
          actions={[{
            key: "edit",
            text: "Chỉnh sửa",
            iconName: "Edit",
            onClick: () => { setSeed(warning); setFormOpen(true); },
          }]}
        />
      ) : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
    },
  ], [vm.canManageNotifications, vm.policies]);

  const visibleWarningColumns = React.useMemo(
    () => isCompactViewport
      ? warningColumns.filter((column) => ["sla", "milestone", "threshold", "status", "actions"].includes(column.id || ""))
      : warningColumns,
    [warningColumns, isCompactViewport],
  );

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "T\u1ed5ng c\u1ea3nh b\u00e1o", value: vm.warnings.length },
        {
          label: "\u0110ang ho\u1ea1t \u0111\u1ed9ng",
          value: vm.warnings.filter((item) => item.isActive).length,
          tone: "success",
        },
        {
          label: "Quy t\u1eafc chuy\u1ec3n c\u1ea5p",
          value: vm.warnings.filter((item) => item.action !== "Warn").length,
        },
        {
          label: "Ch\u01b0a c\u1ea5u h\u00ecnh ng\u01b0\u1eddi nh\u1eadn",
          value: vm.warnings.filter((item) => item.recipientPermissionSets.length === 0).length,
          tone: "warning",
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <div className={styles.catalogFilters}>
          <select aria-label="Lọc trạng thái cảnh báo" value={selectedStatus} onChange={(event) => setSelectedStatus(event.target.value)}>
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng hoạt động</option>
          </select>
        </div>
        <div className={styles.catalogActions}>
          <input className={styles.catalogSearch} aria-label="Tìm kiếm chính sách cảnh báo" placeholder="Tìm kiếm cảnh báo..." type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
          {!isMobile && vm.canManageNotifications && (
            <ActionButton
              iconName="Add"
              label="Tạo cảnh báo"
              onClick={openCreate}
              variant="full"
            />
          )}
          {!isMobile && vm.canManageNotifications && (
            <>
              <input
                ref={warningImportInputRef}
                accept=".xlsx"
                aria-label="Chọn file Excel chính sách cảnh báo SLA"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (!file) return;
                  setIsImportingWarnings(true);
                  void vm.importWarnings(file).then((result) => {
                    toast.success(`Đã nhập ${result.imported.length} chính sách cảnh báo; bỏ qua ${result.skipped.length}, lỗi ${result.invalid.length}.`);
                  }).catch((error) => {
                    toast.error(error instanceof Error ? error.message : "Không thể nhập chính sách cảnh báo từ Excel.");
                  }).finally(() => setIsImportingWarnings(false));
                }}
                style={{ display: "none" }}
                type="file"
              />
              <ActionButton
                iconName="Upload"
                label="Nhập cảnh báo Excel"
                loading={isImportingWarnings}
                onClick={() => warningImportInputRef.current?.click()}
                variant="full"
              />
            </>
          )}
        </div>
      </div>

      {!isCompactViewport && <div className={styles.slaDesktopTable}>
        <DataTable
          columns={visibleWarningColumns}
          emptyDescription="Tạo quy tắc cảnh báo hoặc chuyển cấp cho SLA đã phát hành."
          emptyTitle="Chưa có chính sách cảnh báo"
          items={warningPagination.paginatedItems}
        />
      </div>}
      {isCompactViewport && <SlaMobileCardList
        cards={warningPagination.paginatedItems.map((warning) => {
            const status = warning.isActive ? "Active" : "Inactive";
            return {
              key: String(warning.id),
              title: vm.policies.find((item) => item.id === warning.slaDefinitionId)?.code || String(warning.slaDefinitionId),
              subtitle: slaWarningMilestoneLabel(warning.milestone),
              status: <span className={styles.statusBadge} data-status={status}>{slaCatalogStatusLabel(status)}</span>,
              actions: vm.canManageNotifications ? <SlaOverflowActions ariaLabel="Thao tác với chính sách cảnh báo" actions={[{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => { setSeed(warning); setFormOpen(true); } }]} /> : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
              fields: [
                { label: "Ngưỡng cảnh báo", value: formatSlaThreshold(warning.thresholdMinutes) },
                { label: "Hành động", value: slaWarningActionLabel(warning.action) },
                { label: "Người tiếp nhận", value: warning.recipientPermissionSets.length ? warning.recipientPermissionSets.map((item) => item.title || item.code).join(", ") : "Chưa cấu hình" },
                { label: "Kênh gửi", value: warning.notificationChannels.map((channel) => slaNotificationChannelLabel(channel)).join(", ") || "Chưa cấu hình" },
              ],
              item: warning,
            };
        })}
      />}
      <PaginationControls
        currentPage={warningPagination.currentPage}
        onPageChange={warningPagination.setCurrentPage}
        onPageSizeChange={warningPagination.setPageSize}
        pageSize={warningPagination.pageSize}
        pageSizeOptions={[10, 20, 50]}
        totalItems={filteredWarnings.length}
        totalPages={warningPagination.totalPages}
        unit="chính sách cảnh báo"
      />

      <SlaWarningFlow
        onCancel={() => setFormOpen(false)}
        onSave={async (warning) => {
          const saved = await vm.saveWarning(warning);
          if (saved) toast.success(seed
            ? "Cập nhật chính sách cảnh báo thành công."
            : "Tạo chính sách cảnh báo thành công.");
          else toast.error(vm.error || "Không thể lưu chính sách cảnh báo. Kiểm tra SLA đã phát hành và ngưỡng cảnh báo.");
          return saved;
        }}
        open={formOpen}
        policies={vm.policies}
        permissionSets={vm.recipientPermissionSets}
        seed={seed}
      />
    </>
  );
};

export default SlaWarningsSection;
