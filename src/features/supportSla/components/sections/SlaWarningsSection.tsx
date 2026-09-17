import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import { ActionButton } from "@core/ui/buttons";
import { SearchBox } from "@core/ui/SearchBox";
import { DropdownField } from "@core/ui/fields";
import type { IDropdownOption } from "@core/models";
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
  slaWarningRecipientTargetLabel,
} from "../SlaUiLabels";
import { SlaWarningFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaMobileCardList, SlaStatusDotBadge } from "../layout/SlaMobileCardList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import { SlaWarningImportModal } from "../import/SlaExcelImportModal";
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

const formatRecipientTargets = (warning: ISlaWarningPolicyDefinition): string =>
  warning.recipientTargets.length
    ? warning.recipientTargets.map(slaWarningRecipientTargetLabel).join(", ")
    : "Chưa cấu hình";

export const SlaWarningsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const toast = useToast();
  const [seed, setSeed] =
    React.useState<ISlaWarningPolicyDefinition>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");

  const statusOptions = React.useMemo<IDropdownOption[]>(() => [
    { value: "all", label: "Tất cả trạng thái" },
    { value: "active", label: "Đang hoạt động" },
    { value: "inactive", label: "Ngừng hoạt động" },
  ], []);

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
      label: "Import Excel",
      iconName: "ExcelDocument",
      visible: vm.canManageNotifications,
      onInvoke: () => setImportOpen(true),
      ariaLabel: "Nhập chính sách cảnh báo SLA từ Excel",
    },
  ], [openCreate, vm.canManageNotifications]);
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
        warning.recipientTargets.map(slaWarningRecipientTargetLabel).join(" "),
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
      render: formatRecipientTargets,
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
          value: vm.warnings.filter((item) => item.recipientTargets.length === 0).length,
          tone: "warning",
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <div className={styles.toolbarSearchField}>
          <SearchBox
            placeholder="Tìm kiếm chính sách cảnh báo..."
            value={searchText}
            onChange={setSearchText}
          />
        </div>
        <div className={styles.toolbarControlsGroup}>
          <DropdownField
            placeholder="Tất cả trạng thái"
            value={selectedStatus}
            options={statusOptions}
            onChange={setSelectedStatus}
          />
          {!isMobile && vm.canManageNotifications && (
            <ActionButton
              className={styles.excelImportButton}
              iconName="ExcelDocument"
              label="Import Excel"
              onClick={() => setImportOpen(true)}
              variant="ghost"
            />
          )}
          {!isMobile && vm.canManageNotifications && (
            <ActionButton
              iconName="Add"
              label="Tạo cảnh báo"
              onClick={openCreate}
              variant="full"
            />
          )}
        </div>
      </div>

      {!isCompactViewport && <div className={styles.slaDesktopTable}>
        <DataTable
          columns={visibleWarningColumns}
          emptyDescription="Tạo quy tắc cảnh báo hoặc chuyển cấp cho SLA đã phát hành."
          emptyTitle="Chưa có chính sách cảnh báo"
          items={warningPagination.paginatedItems}
          scrollMode="page"
        />
      </div>}
      {isCompactViewport && <SlaMobileCardList
        cards={warningPagination.paginatedItems.map((warning) => {
            const status = warning.isActive ? "Active" : "Inactive";
            return {
              key: String(warning.id),
              title: vm.policies.find((item) => item.id === warning.slaDefinitionId)?.code || String(warning.slaDefinitionId),
              subtitle: slaWarningMilestoneLabel(warning.milestone),
              status: (
                <SlaStatusDotBadge
                  label={slaCatalogStatusLabel(status)}
                  tone={warning.isActive ? "success" : "danger"}
                />
              ),
              footerActions: vm.canManageNotifications ? [
                {
                  key: "edit",
                  label: "Chỉnh sửa",
                  iconName: "Edit",
                  isPrimary: true,
                  onClick: () => { setSeed(warning); setFormOpen(true); },
                },
              ] : undefined,
              fields: [
                { label: "Ngưỡng cảnh báo", value: formatSlaThreshold(warning.thresholdMinutes) },
                { label: "Hành động", value: slaWarningActionLabel(warning.action) },
                { label: "Người tiếp nhận", value: formatRecipientTargets(warning) },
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
        seed={seed}
      />
      <SlaWarningImportModal
        isOpen={importOpen}
        vm={vm}
        onClose={() => setImportOpen(false)}
        onSuccess={toast.success}
      />
    </>
  );
};

export default SlaWarningsSection;
