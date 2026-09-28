import * as React from "react";
import {
  Checkbox,
  MessageBar,
  MessageBarType,
  Stack,
  Text,
  TextField,
} from "@fluentui/react";
import { Icon } from "@fluentui/react/lib/Icon";
import { Shimmer } from "@fluentui/react/lib/Shimmer";

import { useIsMobile } from "@core/hooks";
import ActionButton from "@core/ui/buttons/ActionButton";
import ConfirmDialog from "@core/ui/fields/ConfirmDialog";
import { Modal, ModalButton, ModalPrimaryButton } from "@core/ui/Modal";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import { useToast } from "@core/ui/Toast";
import type { ITicketChannel } from "../models/ITicketChannel";
import type { ITicketChannelRepository } from "../repositories/interfaces/ITicketChannelRepository";
import { CatalogMobileCardList } from "../components/CatalogMobileCardList";
import CatalogOverflowActions from "../components/CatalogOverflowActions";
import FeatureDropdownField from "../components/FeatureDropdownField";
import { useTicketChannelManagerVM } from "../viewmodels/useTicketChannelManagerVM";
import metricStyles from "../styles/CatalogMetricCards.module.scss";
import toolbarStyles from "../styles/CatalogFilterToolbar.module.scss";

export interface ITicketChannelsPageProps {
  readonly repository: ITicketChannelRepository;
}

const statusText = (active: boolean): string => active ? "Đang áp dụng" : "Ngừng áp dụng";

const ChannelStatusBadge: React.FC<{ isActive: boolean }> = ({ isActive }) => {
  const color = isActive ? "#107c41" : "#a80000";
  const backgroundColor = isActive ? "#dff6dd" : "#fde7e9";
  const borderColor = isActive ? "#b7dfb5" : "#efb6bb";

  return (
    <span
      role="status"
      aria-label={statusText(isActive)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        padding: "3px 8px",
        borderRadius: "999px",
        border: `1px solid ${borderColor}`,
        backgroundColor,
        color,
        fontSize: "12px",
        fontWeight: 600,
        lineHeight: 1.25,
        whiteSpace: "nowrap",
      }}
    >
      <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: color }} />
      {statusText(isActive)}
    </span>
  );
};

const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "active", label: "Đang áp dụng" },
  { value: "inactive", label: "Ngừng áp dụng" },
];

const renderFieldLabel = (order: number, text: string) => () => (
  <Text style={{ fontSize: "13px", fontWeight: 600, color: "#1e293b", marginBottom: "4px", display: "block" }}>
    {order}. {text} <span style={{ color: "#ef4444", fontWeight: 700 }}>*</span>
  </Text>
);

const getFieldStyles = (hasError?: boolean) => ({
  fieldGroup: {
    height: "38px",
    borderRadius: "6px",
    borderColor: hasError ? "#ef4444 !important" : "#cbd5e1",
    backgroundColor: "#f8fafc",
    transition: "all 0.15s ease-in-out",
    selectors: {
      ":hover": {
        borderColor: hasError ? "#dc2626 !important" : "#94a3b8",
        backgroundColor: "#ffffff",
      },
      ":focus-within": {
        borderColor: "#0078d4",
        backgroundColor: "#ffffff",
        boxShadow: "0 0 0 3px rgba(0, 120, 212, 0.15)",
      },
    },
  },
  field: {
    fontSize: "13px",
    color: "#0f172a",
  },
  errorMessage: {
    color: "#ef4444",
    fontSize: "12px",
    fontWeight: 500 as const,
    marginTop: "4px",
  },
});

export const TicketChannelsPage: React.FC<ITicketChannelsPageProps> = ({ repository }) => {
  const vm = useTicketChannelManagerVM(repository);
  const toast = useToast();
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;

  const totalCount = vm.records.length;
  const activeCount = vm.records.filter((item) => item.isActive).length;
  const inactiveCount = vm.records.filter((item) => !item.isActive).length;

  React.useEffect(() => {
    if (vm.operationError) toast.error(vm.operationError, { title: "Không thể lưu kênh tiếp nhận" });
  }, [toast, vm.operationError]);

  React.useEffect(() => {
    if (vm.saveSuccessVersion > 0) toast.success("Đã lưu kênh tiếp nhận.", { title: "Thành công" });
  }, [toast, vm.saveSuccessVersion]);

  const getCardClass = (statusKey?: string) => {
    let base = metricStyles.statCard;
    base += ` ${metricStyles.clickableCard}`;
    if (statusKey && vm.status === statusKey) {
      base += ` ${metricStyles.activeCard}`;
    }
    return base;
  };

  const toggleStatus = (statusKey: "all" | "active" | "inactive") => {
    vm.setStatus(vm.status === statusKey ? "all" : statusKey);
  };

  const columns = React.useMemo<Column<ITicketChannel>[]>(() => {
    const result: Column<ITicketChannel>[] = [
      { id: "code", title: "Mã kênh", width: "130px", sortAccessor: (item) => item.code, render: (item) => <strong>{item.code}</strong> },
      { id: "label", title: "Tên hiển thị", width: "220px", sortAccessor: (item) => item.label, render: (item) => item.label },
      { id: "system", title: "Loại", width: "110px", align: "center", render: (item) => item.isSystem ? "Hệ thống" : "Nghiệp vụ" },
      { id: "order", title: "Thứ tự", width: "90px", align: "center", sortAccessor: (item) => item.sortOrder, render: (item) => item.sortOrder },
      { id: "status", title: "Trạng thái", width: "140px", align: "center", sortAccessor: (item) => statusText(item.isActive), render: (item) => <ChannelStatusBadge isActive={item.isActive} /> },
    ];
    if (vm.canManage) {
      result.push({
        id: "actions", title: "Thao tác", width: "90px", align: "center", sticky: "right",
        render: (item) => <CatalogOverflowActions ariaLabel={`Thao tác kênh ${item.label}`} actions={[{
          key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => vm.openEdit(item),
        }]} />,
      });
    }
    return result;
  }, [vm.canManage, vm.openEdit]);

  const cards = React.useMemo(() => vm.filteredRecords.map((item) => ({
    key: String(item.id),
    title: item.label,
    subtitle: item.code,
    status: <ChannelStatusBadge isActive={item.isActive} />,
    fields: [
      { label: "Loại", value: item.isSystem ? "Hệ thống" : "Nghiệp vụ" },
      { label: "Thứ tự", value: item.sortOrder },
    ],
    footerActions: vm.canManage ? [{ key: "edit", label: "Chỉnh sửa", iconName: "Edit", onClick: () => vm.openEdit(item), isPrimary: true }] : [],
  })), [vm.canManage, vm.filteredRecords, vm.openEdit]);

  return (
    <PageLayout title="Kênh tiếp nhận" description="Quản lý các kênh được chọn khi tạo phiếu yêu cầu.">
      {vm.isLoading && vm.records.length === 0 ? (
        <PageState kind="loading" message="Đang tải danh mục kênh tiếp nhận..." />
      ) : vm.error && vm.records.length === 0 ? (
        <PageState kind="error" message={vm.error} action={{ label: "Thử lại", onClick: () => { void vm.reload(); } }} />
      ) : (
        <>
          {vm.error && (
            <div style={{ marginBottom: 16 }}>
              <MessageBar messageBarType={MessageBarType.error} actions={<ActionButton variant="ghost" iconName="Refresh" label="Thử lại" onClick={vm.reload} />}>{vm.error}</MessageBar>
            </div>
          )}

          <div className={metricStyles.statsGrid3}>
            <div
              className={`${getCardClass()} ${metricStyles.accentBlue}`}
              onClick={() => toggleStatus("all")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleStatus("all"); } }}
              title="Tổng số kênh"
            >
              <div className={metricStyles.cardHeader}>
                <Icon iconName="ContactInfo" className={`${metricStyles.cardIcon} ${metricStyles.iconBlue}`} />
                <span className={metricStyles.cardLabel} title="Tổng số kênh">
                  <span className={metricStyles.labelFull}>Tổng số kênh</span>
                  <span className={metricStyles.labelShort}>Tổng số kênh</span>
                </span>
              </div>
              <div className={metricStyles.cardBottomRow}>
                {vm.isLoading ? <Shimmer width="60px" /> : <span className={metricStyles.cardValue}>{totalCount}</span>}
              </div>
            </div>

            <div
              className={`${getCardClass("active")} ${metricStyles.accentGreen}`}
              onClick={() => toggleStatus("active")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleStatus("active"); } }}
              title="Kênh đang áp dụng"
            >
              <div className={metricStyles.cardHeader}>
                <Icon iconName="SkypeCircleCheck" className={`${metricStyles.cardIcon} ${metricStyles.iconGreen}`} />
                <span className={metricStyles.cardLabel} title="Kênh đang áp dụng">
                  <span className={metricStyles.labelFull}>Kênh đang áp dụng</span>
                  <span className={metricStyles.labelShort}>Đang áp dụng</span>
                </span>
              </div>
              <div className={metricStyles.cardBottomRow}>
                {vm.isLoading ? <Shimmer width="60px" /> : <span className={metricStyles.cardValue}>{activeCount}</span>}
              </div>
            </div>

            <div
              className={`${getCardClass("inactive")} ${metricStyles.accentRed}`}
              onClick={() => toggleStatus("inactive")}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleStatus("inactive"); } }}
              title="Kênh ngừng áp dụng"
            >
              <div className={metricStyles.cardHeader}>
                <Icon iconName="Blocked2" className={`${metricStyles.cardIcon} ${metricStyles.iconRed}`} />
                <span className={metricStyles.cardLabel} title="Kênh ngừng áp dụng">
                  <span className={metricStyles.labelFull}>Kênh ngừng áp dụng</span>
                  <span className={metricStyles.labelShort}>Ngừng áp dụng</span>
                </span>
              </div>
              <div className={metricStyles.cardBottomRow}>
                {vm.isLoading ? <Shimmer width="60px" /> : <span className={metricStyles.cardValue}>{inactiveCount}</span>}
              </div>
            </div>
          </div>

          <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden" }}>
            <div className={toolbarStyles.toolbar}>
              <div className={toolbarStyles.searchField}>
                <SearchBox value={vm.search} onChange={vm.setSearch} placeholder="Nhập mã hoặc tên kênh" />
              </div>
              <div className={toolbarStyles.filterField} style={{ flex: isMobile ? "1 1 100%" : "0 0 190px", minWidth: isMobile ? "100%" : "180px" }}>
                <FeatureDropdownField label="Trạng thái" value={vm.status} options={STATUS_OPTIONS} onChange={(value) => vm.setStatus(value as typeof vm.status)} />
              </div>
              {!isMobile && vm.canManage && (
                <div className={toolbarStyles.actionButtonsWrapper}>
                  <ActionButton variant="full" iconName="Add" label="Thêm kênh" onClick={vm.openCreate} />
                </div>
              )}
            </div>
            {isMobile && vm.canManage && (
              <div style={{ marginBottom: 16 }}>
                <ActionButton variant="full" iconName="Add" label="Thêm kênh" onClick={vm.openCreate} />
              </div>
            )}

            {isMobile || isTablet ? (
              <CatalogMobileCardList cards={cards} loading={vm.isLoading} emptyTitle="Chưa có kênh tiếp nhận" emptyDescription="Thêm kênh mới hoặc thay đổi bộ lọc." />
            ) : (
              <DataTable items={vm.filteredRecords.slice()} columns={columns} loading={vm.isLoading} scrollMode="page" showPagination pageSize={10} emptyTitle="Chưa có kênh tiếp nhận" emptyDescription="Thêm kênh mới hoặc thay đổi bộ lọc." />
            )}
          </div>
        </>
      )}

      <Modal
        isOpen={vm.isFormOpen}
        onClose={vm.closeForm}
        title={vm.editing ? "Chỉnh sửa kênh tiếp nhận" : "Thêm kênh tiếp nhận"}
        headerIcon="ContactInfo"
        size="medium"
        minWidth={isMobile ? undefined : "480px"}
        footer={
          <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 10 }}>
            <ModalButton
              variant="ghost"
              onClick={vm.closeForm}
              disabled={vm.isSaving}
              style={{ borderRadius: "6px", height: "36px", padding: "0 16px", fontSize: "13px", fontWeight: 600, backgroundColor: "#f8fafc", color: "#475569", border: "1px solid #cbd5e1" }}
            >
              Hủy
            </ModalButton>
            <ModalPrimaryButton
              onClick={vm.requestSave}
              loading={vm.isSaving}
              disabled={vm.isSaving}
              style={{ borderRadius: "6px", height: "36px", padding: "0 18px", fontSize: "13px", fontWeight: 600, backgroundColor: "#0078d4", boxShadow: "0 2px 6px rgba(0, 120, 212, 0.25)" }}
            >
              Lưu
            </ModalPrimaryButton>
          </Stack>
        }
      >
        <Stack tokens={{ childrenGap: 14 }}>
          <Text style={{ fontSize: "13px", color: "#64748b", display: "block", marginBottom: "2px" }}>
            {vm.editing ? "Cập nhật thông tin kênh tiếp nhận." : "Khai báo kênh tiếp nhận mới để sử dụng khi tạo phiếu yêu cầu."}
          </Text>
          {vm.formError && <MessageBar messageBarType={MessageBarType.error}>{vm.formError}</MessageBar>}
          <TextField
            value={vm.draft.code}
            errorMessage={vm.validationErrors.code}
            disabled={vm.isSaving || vm.editing?.isSystem || false}
            onChange={(_, value) => vm.setDraft({ ...vm.draft, code: value || "" })}
            onRenderLabel={renderFieldLabel(1, "Mã kênh")}
            styles={getFieldStyles(Boolean(vm.validationErrors.code))}
          />
          <TextField
            value={vm.draft.label}
            errorMessage={vm.validationErrors.label}
            disabled={vm.isSaving}
            onChange={(_, value) => vm.setDraft({ ...vm.draft, label: value || "" })}
            onRenderLabel={renderFieldLabel(2, "Tên hiển thị")}
            styles={getFieldStyles(Boolean(vm.validationErrors.label))}
          />
          <TextField
            type="number"
            min={0}
            value={String(vm.draft.sortOrder)}
            errorMessage={vm.validationErrors.sortOrder}
            disabled={vm.isSaving}
            onChange={(_, value) => vm.setDraft({ ...vm.draft, sortOrder: Number(value) })}
            onRenderLabel={renderFieldLabel(3, "Thứ tự hiển thị")}
            styles={getFieldStyles(Boolean(vm.validationErrors.sortOrder))}
          />
          <Checkbox
            label="Đang áp dụng"
            checked={vm.draft.isActive}
            disabled={vm.isSaving || vm.editing?.isSystem || false}
            onChange={(_, checked) => vm.setDraft({ ...vm.draft, isActive: Boolean(checked) })}
          />
        </Stack>
      </Modal>

      <ConfirmDialog
        open={Boolean(vm.confirmation)}
        title="Ngừng áp dụng kênh?"
        subText="Kênh sẽ không còn xuất hiện khi tạo phiếu mới. Phiếu cũ vẫn giữ nguyên dữ liệu."
        confirmLabel="Xác nhận"
        isConfirmLoading={vm.isSaving}
        onConfirm={vm.confirmSave}
        onCancel={vm.cancelConfirmation}
      />
    </PageLayout>
  );
};
