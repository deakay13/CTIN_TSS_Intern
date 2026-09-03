import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  Icon,
  type IDropdownOption,
  type IDropdownStyles,
  Link,
  PrimaryButton,
  SearchBox,
  type ISearchBoxStyles,
} from "@fluentui/react";
import { useIsMobile } from "@core/hooks";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import DateField from "@core/ui/DateField/DateField";
import { SidePanel } from "@core/ui/SidePanel";
import { PaginationControls } from "@core/ui/pagination";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import type { IRmaActor } from "../domain/RmaCommands";
import { buildRmaStatusBarModel } from "../domain/RmaStatusBarModel";
import type { IRmaCaseListItem, RmaOutcome, RmaStatus } from "../domain/RmaTypes";
import type { RmaCaseService } from "../services/RmaCaseService";
import { useRmaListVM } from "../viewmodels/useRmaListVM";
import { RmaOverflowActions, type IRmaOverflowAction } from "./RmaOverflowActions";
import styles from "../styles/Rma.module.scss";

export interface IRmaListPageContentProps {
  readonly actor: IRmaActor;
  readonly service: Pick<RmaCaseService, "listPage">;
  readonly initialDeviceId?: number;
  readonly onOpen: (rmaCaseId: number) => void;
}

const RMA_STATUS_OPTIONS: IDropdownOption[] = [
  { key: "all", text: "Tất cả" },
  { key: "Draft", text: "Đang tạo" },
  { key: "SubmittedToVendor", text: "Đã gửi hãng" },
  { key: "VendorProcessing", text: "Hãng đang xử lý" },
  { key: "GoodDeviceReceived", text: "Đã nhận thiết bị tốt" },
  { key: "InstalledAndVerified", text: "Đã lắp đặt/kiểm tra" },
  { key: "DefectiveDeviceReceived", text: "Đã nhận thiết bị lỗi" },
  { key: "Closed", text: "Hoàn tất" },
  { key: "VendorRejected", text: "Hãng từ chối" },
  { key: "Cancelled", text: "CTIN hủy" },
];

const RMA_STATUS_LABEL_MAP: Record<string, string> = {
  Draft: "Đang tạo",
  SubmittedToVendor: "Đã gửi hãng",
  VendorProcessing: "Hãng đang xử lý",
  GoodDeviceReceived: "Đã nhận thiết bị tốt",
  InstalledAndVerified: "Đã lắp đặt/kiểm tra",
  DefectiveDeviceReceived: "Đã nhận thiết bị lỗi",
  Closed: "Hoàn tất",
  VendorRejected: "Hãng từ chối",
  Cancelled: "CTIN hủy",
};

const RMA_OUTCOME_OPTIONS: IDropdownOption[] = [
  { key: "all", text: "Tất cả" },
  { key: "Pending", text: "Chưa xác định" },
  { key: "Repair", text: "Sửa chữa" },
  { key: "Replacement", text: "Thay thế" },
];

const RMA_OUTCOME_LABEL_MAP: Record<string, string> = {
  Pending: "Chưa xác định",
  Repair: "Sửa chữa",
  Replacement: "Thay thế",
};

const RMA_DAYS_FILTER_OPTIONS: IDropdownOption[] = [
  { key: "all", text: "Tất cả tiến độ" },
  { key: "gt7", text: "Đang mở > 7 ngày" },
  { key: "gt15", text: "Đang mở > 15 ngày" },
  { key: "gt30", text: "Đang mở > 30 ngày" },
];

const RMA_DAYS_LABEL_MAP: Record<string, string> = {
  gt7: "> 7 ngày",
  gt15: "> 15 ngày",
  gt30: "> 30 ngày",
};

const filterDropdownStyles = (width: number | string = "100%", calloutMinWidth = 210): Partial<IDropdownStyles> => ({
  root: { width },
  title: {
    height: 36,
    lineHeight: "34px",
    borderRadius: 4,
    borderColor: "#d2d0ce",
    backgroundColor: "#ffffff",
    fontSize: 13,
    color: "#323130",
    selectors: {
      ":hover": { borderColor: "#0078d4" },
      ":focus": { borderColor: "#0078d4" },
    },
  },
  caretDownWrapper: { height: 34, lineHeight: "34px", color: "#605e5c" },
  dropdownItemsWrapper: { maxHeight: 260, overflowY: "auto" },
  dropdownItem: { minHeight: 34, fontSize: 13 },
  dropdownItemSelected: {
    minHeight: 34,
    fontSize: 13,
    backgroundColor: "#eff6fc",
    color: "#0078d4",
    fontWeight: 600,
  },
  dropdownOptionText: { fontSize: 13, whiteSpace: "nowrap" },
  callout: {
    maxHeight: 280,
    minWidth: typeof width === "number" ? Math.max(width, calloutMinWidth) : calloutMinWidth,
    borderRadius: 6,
    border: "1px solid #d2d0ce",
    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.12)",
    overflow: "hidden",
  },
});

const SEARCH_BOX_STYLES: Partial<ISearchBoxStyles> = {
  root: {
    borderRadius: 4,
    border: "1px solid #d2d0ce",
    height: 36,
    backgroundColor: "#ffffff",
    selectors: {
      ":hover": { borderColor: "#0078d4" },
      ":focus-within": { borderColor: "#0078d4" },
      "::after": { display: "none" },
    },
  },
  field: {
    fontSize: 13,
    color: "#323130",
    selectors: { "::placeholder": { color: "#605e5c", opacity: 1 } },
  },
  iconContainer: { color: "#605e5c", fontSize: 14 },
};

const RMA_STATUS_STYLE_MAP: Record<string, { color: string; bg: string }> = {
  Draft: { color: "#605e5c", bg: "#f3f2f1" },
  SubmittedToVendor: { color: "#0078d4", bg: "#deecf9" },
  VendorProcessing: { color: "#0078d4", bg: "#deecf9" },
  GoodDeviceReceived: { color: "#107c41", bg: "#dff6dd" },
  InstalledAndVerified: { color: "#107c41", bg: "#dff6dd" },
  DefectiveDeviceReceived: { color: "#797775", bg: "#f3f2f1" },
  Closed: { color: "#107c41", bg: "#dff6dd" },
  VendorRejected: { color: "#a80000", bg: "#fde7e9" },
  Cancelled: { color: "#a80000", bg: "#fde7e9" },
};

const RMA_OUTCOME_STYLE_MAP: Record<string, { color: string; bg: string }> = {
  Repair: { color: "#0078d4", bg: "#deecf9" },
  Replacement: { color: "#5c2d91", bg: "#f3ecf8" },
  Pending: { color: "#605e5c", bg: "#f3f2f1" },
};

const formatDateDisplay = (dateStr?: string): string => {
  if (!dateStr) return "—";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr.slice(0, 10);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const openDays = (item: IRmaCaseListItem): number => {
  const start = new Date(`${item.rmaCreatedAt.slice(0, 10)}T00:00:00`);
  const end = item.closedAt ? new Date(item.closedAt) : new Date();
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86400000));
};

const nextStep = (item: IRmaCaseListItem): string => {
  const model = buildRmaStatusBarModel(item);
  return model.terminal?.label || model.steps.find((step) => step.state === "current")?.label
    || model.steps.find((step) => step.state === "pending")?.label || "Hoàn tất";
};

const StatusBadge: React.FC<{ value: string }> = ({ value }) => {
  const style = RMA_STATUS_STYLE_MAP[value] || { color: "#005a9e", bg: "#eff6fc" };
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        borderRadius: "12px",
        padding: "4px 10px",
        fontSize: "12px",
        fontWeight: 600,
        color: style.color,
        backgroundColor: style.bg,
        whiteSpace: "nowrap",
      }}
    >
      <Icon iconName="StatusCircleCheckmark" aria-hidden="true" style={{ fontSize: "11px" }} />
      {RMA_STATUS_LABEL_MAP[value] || value}
    </span>
  );
};

const OutcomeBadge: React.FC<{ value: string }> = ({ value }) => {
  const style = RMA_OUTCOME_STYLE_MAP[value] || { color: "#605e5c", bg: "#f3f2f1" };
  return (
    <span
      style={{
        display: "inline-block",
        borderRadius: "12px",
        padding: "4px 10px",
        fontSize: "12px",
        fontWeight: 600,
        color: style.color,
        backgroundColor: style.bg,
        whiteSpace: "nowrap",
      }}
    >
      {RMA_OUTCOME_LABEL_MAP[value] || value}
    </span>
  );
};

const columns = (onOpen: (id: number) => void): Column<IRmaCaseListItem>[] => [
  {
    id: "code",
    title: "Mã RMA",
    width: "145px",
    render: (item) => (
      <div style={{ textAlign: "center" }}>
        <Link
          onClick={() => onOpen(item.id)}
          style={{ fontWeight: 600, color: "#0078d4" }}
          aria-label={`Xem chi tiết RMA ${item.code}`}
        >
          {item.code}
        </Link>
      </div>
    ),
  },
  {
    id: "vendorRef",
    title: "SR / RMA hãng",
    width: "160px",
    render: (item) => <div style={{ textAlign: "center" }}>{item.vendorSrNumber || item.vendorRmaNumber || "—"}</div>,
  },
  {
    id: "ticket",
    title: "Ticket",
    width: "120px",
    render: (item) => <div style={{ textAlign: "center" }}>{item.ticketCode || `#${item.ticketId}`}</div>,
  },
  {
    id: "scope",
    title: "Khách hàng / Dự án",
    width: "190px",
    wrapText: true,
    render: (item) => `${item.customerCode || item.customerId} / ${item.projectCode || item.projectId}`,
  },
  {
    id: "owner",
    title: "Người phụ trách",
    width: "165px",
    wrapText: true,
    render: (item) => item.ownerName || item.ownerEmail || `#${item.ownerId}`,
  },
  {
    id: "oldSerial",
    title: "Serial cũ",
    width: "145px",
    render: (item) => <div style={{ textAlign: "center" }}>{item.oldSerialSnapshot || "—"}</div>,
  },
  {
    id: "newSerial",
    title: "Serial mới",
    width: "145px",
    render: (item) => <div style={{ textAlign: "center" }}>{item.newSerialCandidate || "—"}</div>,
  },
  {
    id: "outcome",
    title: "Kết quả",
    width: "130px",
    render: (item) => (
      <div style={{ textAlign: "center" }}>
        <OutcomeBadge value={item.outcomeType} />
      </div>
    ),
  },
  {
    id: "status",
    title: "Trạng thái",
    width: "170px",
    render: (item) => (
      <div style={{ textAlign: "center" }}>
        <StatusBadge value={item.status} />
      </div>
    ),
  },
  {
    id: "next",
    title: "Bước tiếp theo",
    width: "170px",
    wrapText: true,
    render: nextStep,
  },
  {
    id: "days",
    title: "Số ngày mở",
    width: "95px",
    align: "right",
    render: openDays,
  },
  {
    id: "modified",
    title: "Cập nhật",
    width: "125px",
    render: (item) => <div style={{ textAlign: "center" }}>{formatDateDisplay(item.modifiedAt)}</div>,
  },
  {
    id: "actions",
    title: "Thao tác",
    width: "90px",
    align: "center",
    sticky: "right",
    render: (item) => {
      const actions: IRmaOverflowAction[] = [
        {
          key: "view",
          text: "Xem chi tiết",
          iconName: "EntryView",
          onClick: () => onOpen(item.id),
        },
        {
          key: "copyCode",
          text: "Sao chép mã RMA",
          iconName: "Copy",
          onClick: () => {
            if (navigator.clipboard) void navigator.clipboard.writeText(item.code);
          },
        },
        ...(item.oldSerialSnapshot ? [{
          key: "copySerial",
          text: "Sao chép Serial cũ",
          iconName: "NumberField",
          onClick: () => {
            if (navigator.clipboard) void navigator.clipboard.writeText(item.oldSerialSnapshot);
          },
        }] : []),
      ];
      return (
        <div style={{ display: "flex", justifyContent: "center" }} onClick={(e) => e.stopPropagation()}>
          <RmaOverflowActions actions={actions} ariaLabel={`Thao tác hồ sơ RMA ${item.code}`} />
        </div>
      );
    },
  },
];

export const RmaListPageContent: React.FC<IRmaListPageContentProps> = ({ actor, service, initialDeviceId, onOpen }) => {
  const isMobile = useIsMobile(768);
  const vm = useRmaListVM({ actor, service, initialDeviceId, pageSize: 10 });
  const [isPanelOpen, setIsPanelOpen] = React.useState(false);

  const selectedStatusKey = vm.filters.statuses.length === 1 ? vm.filters.statuses[0] : "all";
  const selectedOutcomeKey = vm.filters.outcomes.length === 1 ? vm.filters.outcomes[0] : "all";

  const mobileTotalFilterCount = vm.advancedFilterCount
    + (selectedStatusKey !== "all" ? 1 : 0)
    + (selectedOutcomeKey !== "all" ? 1 : 0);

  const hasActiveFilters = Boolean(vm.filters.keyword.trim())
    || vm.filters.statuses.length > 0
    || vm.filters.outcomes.length > 0
    || Boolean(vm.filters.ownerKeyword?.trim())
    || Boolean(vm.filters.startDate)
    || Boolean(vm.filters.endDate)
    || Boolean(vm.filters.daysFilter && vm.filters.daysFilter !== "all")
    || Boolean(initialDeviceId);

  return (
    <PageLayout title="RMA" description="Theo dõi bảo hành, sửa chữa và thay thế thiết bị từ Ticket.">
      <div className={styles.surface}>
        {initialDeviceId && (
          <div className={styles.consistencyInfo} role="status">
            Đang lọc lịch sử RMA theo thiết bị #{initialDeviceId}.
          </div>
        )}

        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "16px",
            alignItems: isMobile ? "stretch" : "flex-end",
            width: "100%",
            boxSizing: "border-box",
          }}
        >
          <div
            className={formControlStyles.fieldGroup}
            style={{
              flex: isMobile ? "1 1 100%" : "0 1 260px",
              minWidth: isMobile ? "100%" : "220px",
            }}
          >
            <label className={formControlStyles.fieldLabel}>Tìm kiếm</label>
            <SearchBox
              value={vm.filters.keyword}
              onChange={(_, value) => vm.setFilter("keyword", value || "")}
              onClear={() => vm.setFilter("keyword", "")}
              placeholder="Mã RMA, SR, serial..."
              styles={SEARCH_BOX_STYLES}
            />
          </div>

          {!isMobile && (
            <>
              <div
                style={{
                  flex: "0 0 170px",
                  minWidth: "150px",
                }}
              >
                <div className={formControlStyles.fieldGroup}>
                  <label className={formControlStyles.fieldLabel}>Trạng thái</label>
                  <Dropdown
                    ariaLabel="Lọc theo trạng thái"
                    selectedKey={selectedStatusKey}
                    options={RMA_STATUS_OPTIONS}
                    styles={filterDropdownStyles("100%", 220)}
                    calloutProps={{ calloutMaxHeight: 280 }}
                    onChange={(_, option) => {
                      const val = String(option?.key || "all");
                      vm.apply({ statuses: val === "all" ? [] : [val as RmaStatus] });
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  flex: "0 0 160px",
                  minWidth: "140px",
                }}
              >
                <div className={formControlStyles.fieldGroup}>
                  <label className={formControlStyles.fieldLabel}>Kết quả</label>
                  <Dropdown
                    ariaLabel="Lọc theo kết quả"
                    selectedKey={selectedOutcomeKey}
                    options={RMA_OUTCOME_OPTIONS}
                    styles={filterDropdownStyles("100%", 180)}
                    calloutProps={{ calloutMaxHeight: 280 }}
                    onChange={(_, option) => {
                      const val = String(option?.key || "all");
                      vm.apply({ outcomes: val === "all" ? [] : [val as RmaOutcome] });
                    }}
                  />
                </div>
              </div>
            </>
          )}

          <div
            style={{
              marginLeft: isMobile ? 0 : "auto",
              width: isMobile ? "100%" : "auto",
              alignSelf: isMobile ? "stretch" : "flex-end",
            }}
          >
            <DefaultButton
              text={
                isMobile
                  ? `Bộ lọc${mobileTotalFilterCount > 0 ? ` (${mobileTotalFilterCount})` : ""}`
                  : `Bộ lọc nâng cao${vm.advancedFilterCount > 0 ? ` (${vm.advancedFilterCount})` : ""}`
              }
              iconProps={{ iconName: "Filter" }}
              ariaLabel={isMobile ? "Mở bảng chọn bộ lọc" : "Mở bảng chọn bộ lọc nâng cao"}
              onClick={() => setIsPanelOpen(true)}
              styles={{
                root: {
                  height: isMobile ? 44 : 36,
                  width: isMobile ? "100%" : "auto",
                  minWidth: isMobile ? "100%" : 150,
                  borderRadius: 4,
                  borderColor: (isMobile ? mobileTotalFilterCount : vm.advancedFilterCount) > 0 ? "#0078d4" : "#d2d0ce",
                  backgroundColor: (isMobile ? mobileTotalFilterCount : vm.advancedFilterCount) > 0 ? "#eff6fc" : "#ffffff",
                  color: (isMobile ? mobileTotalFilterCount : vm.advancedFilterCount) > 0 ? "#0078d4" : "#323130",
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                  padding: "0 14px",
                },
                rootHovered: {
                  backgroundColor: "#eff6fc",
                  borderColor: "#0078d4",
                  color: "#0078d4",
                },
                icon: { color: "#0078d4" },
              }}
            />
          </div>
        </div>

        {hasActiveFilters && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              marginBottom: "16px",
              padding: "8px 12px",
              backgroundColor: "#faf9f8",
              borderRadius: "8px",
              border: "1px solid #f3f2f1",
              fontSize: "13px",
            }}
          >
            <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>
              Đang lọc theo:
            </span>

            {initialDeviceId && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "16px",
                  border: "1px solid #c7e0f4",
                  backgroundColor: "#eff6fc",
                  color: "#0078d4",
                  fontSize: "12px",
                  fontWeight: 500,
                }}
              >
                Thiết bị: <strong>#{initialDeviceId}</strong>
              </span>
            )}

            {vm.filters.keyword.trim() && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "16px",
                  border: "1px solid #c7e0f4",
                  backgroundColor: "#eff6fc",
                  color: "#0078d4",
                  fontSize: "12px",
                  fontWeight: 500,
                }}
              >
                Từ khóa: <strong>"{vm.filters.keyword.trim()}"</strong>
                <button
                  type="button"
                  onClick={() => vm.setFilter("keyword", "")}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0078d4",
                    cursor: "pointer",
                    fontSize: "12px",
                    padding: 0,
                  }}
                  title="Xóa từ khóa"
                >
                  ✕
                </button>
              </span>
            )}

            {vm.filters.statuses.map((status) => (
              <span
                key={status}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "16px",
                  border: "1px solid #c7e0f4",
                  backgroundColor: "#eff6fc",
                  color: "#0078d4",
                  fontSize: "12px",
                  fontWeight: 500,
                }}
              >
                Trạng thái: <strong>{RMA_STATUS_LABEL_MAP[status] || status}</strong>
                <button
                  type="button"
                  onClick={() =>
                    vm.apply({
                      statuses: vm.appliedFilters.statuses.filter((s) => s !== status),
                    })
                  }
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0078d4",
                    cursor: "pointer",
                    fontSize: "12px",
                    padding: 0,
                  }}
                  title="Xóa trạng thái"
                >
                  ✕
                </button>
              </span>
            ))}

            {vm.filters.outcomes.map((outcome) => (
              <span
                key={outcome}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "16px",
                  border: "1px solid #c7e0f4",
                  backgroundColor: "#eff6fc",
                  color: "#0078d4",
                  fontSize: "12px",
                  fontWeight: 500,
                }}
              >
                Kết quả: <strong>{RMA_OUTCOME_LABEL_MAP[outcome] || outcome}</strong>
                <button
                  type="button"
                  onClick={() =>
                    vm.apply({
                      outcomes: vm.appliedFilters.outcomes.filter((o) => o !== outcome),
                    })
                  }
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0078d4",
                    cursor: "pointer",
                    fontSize: "12px",
                    padding: 0,
                  }}
                  title="Xóa kết quả"
                >
                  ✕
                </button>
              </span>
            ))}

            {Boolean(vm.filters.ownerKeyword?.trim()) && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "16px",
                  border: "1px solid #c7e0f4",
                  backgroundColor: "#eff6fc",
                  color: "#0078d4",
                  fontSize: "12px",
                  fontWeight: 500,
                }}
              >
                Người phụ trách: <strong>"{vm.filters.ownerKeyword?.trim()}"</strong>
                <button
                  type="button"
                  onClick={() => {
                    vm.setFilter("ownerKeyword", "");
                    vm.apply({ ownerKeyword: "" });
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0078d4",
                    cursor: "pointer",
                    fontSize: "12px",
                    padding: 0,
                  }}
                  title="Xóa người phụ trách"
                >
                  ✕
                </button>
              </span>
            )}

            {Boolean(vm.filters.startDate) && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "16px",
                  border: "1px solid #c7e0f4",
                  backgroundColor: "#eff6fc",
                  color: "#0078d4",
                  fontSize: "12px",
                  fontWeight: 500,
                }}
              >
                Từ ngày: <strong>{vm.filters.startDate}</strong>
                <button
                  type="button"
                  onClick={() => {
                    vm.setFilter("startDate", "");
                    vm.apply({ startDate: "" });
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0078d4",
                    cursor: "pointer",
                    fontSize: "12px",
                    padding: 0,
                  }}
                  title="Xóa từ ngày"
                >
                  ✕
                </button>
              </span>
            )}

            {Boolean(vm.filters.endDate) && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "16px",
                  border: "1px solid #c7e0f4",
                  backgroundColor: "#eff6fc",
                  color: "#0078d4",
                  fontSize: "12px",
                  fontWeight: 500,
                }}
              >
                Đến ngày: <strong>{vm.filters.endDate}</strong>
                <button
                  type="button"
                  onClick={() => {
                    vm.setFilter("endDate", "");
                    vm.apply({ endDate: "" });
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0078d4",
                    cursor: "pointer",
                    fontSize: "12px",
                    padding: 0,
                  }}
                  title="Xóa đến ngày"
                >
                  ✕
                </button>
              </span>
            )}

            {Boolean(vm.filters.daysFilter && vm.filters.daysFilter !== "all") && (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "16px",
                  border: "1px solid #c7e0f4",
                  backgroundColor: "#eff6fc",
                  color: "#0078d4",
                  fontSize: "12px",
                  fontWeight: 500,
                }}
              >
                Tiến độ: <strong>{RMA_DAYS_LABEL_MAP[vm.filters.daysFilter || ""] || vm.filters.daysFilter}</strong>
                <button
                  type="button"
                  onClick={() => {
                    vm.setFilter("daysFilter", "all");
                    vm.apply({ daysFilter: "all" });
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "#0078d4",
                    cursor: "pointer",
                    fontSize: "12px",
                    padding: 0,
                  }}
                  title="Xóa tiến độ"
                >
                  ✕
                </button>
              </span>
            )}

            <button
              type="button"
              onClick={vm.reset}
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "4px 12px",
                borderRadius: "16px",
                border: "1px solid #fde7e9",
                backgroundColor: "#fdf2f2",
                color: "#d13438",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                marginLeft: "auto",
              }}
            >
              Xóa tất cả
            </button>
          </div>
        )}

        {vm.state === "error" ? (
          <PageState
            kind="error"
            message={vm.error || "Không thể tải danh sách RMA."}
            action={{ label: "Thử lại", onClick: () => void vm.retry() }}
          />
        ) : (
          <>
            <div className={styles.desktopTable}>
              <DataTable
                items={[...vm.items]}
                columns={columns(onOpen)}
                loading={vm.state === "loading"}
                scrollMode="page"
                emptyTitle="Chưa có hồ sơ RMA"
                emptyDescription="Không có hồ sơ phù hợp với bộ lọc đang áp dụng."
              />
            </div>
            <div className={styles.mobileCards} aria-label="Danh sách RMA dạng thẻ">
              {vm.items.map((item) => (
                <article className={styles.mobileCard} key={item.id}>
                  <div className={styles.mobileCardHeader}>
                    <Link onClick={() => onOpen(item.id)}>{item.code}</Link>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      <StatusBadge value={item.status} />
                      <RmaOverflowActions
                        actions={[
                          {
                            key: "view",
                            text: "Xem chi tiết",
                            iconName: "EntryView",
                            onClick: () => onOpen(item.id),
                          },
                          {
                            key: "copyCode",
                            text: "Sao chép mã RMA",
                            iconName: "Copy",
                            onClick: () => {
                              if (navigator.clipboard) void navigator.clipboard.writeText(item.code);
                            },
                          },
                        ]}
                        ariaLabel={`Thao tác hồ sơ RMA ${item.code}`}
                      />
                    </div>
                  </div>
                  <div className={styles.mobileFields}>
                    <div className={styles.field}>
                      <span className={styles.fieldLabel}>Ticket</span>
                      <span>{item.ticketCode || `#${item.ticketId}`}</span>
                    </div>
                    <div className={styles.field}>
                      <span className={styles.fieldLabel}>Dự án</span>
                      <span>{item.projectCode || item.projectId}</span>
                    </div>
                    <div className={styles.field}>
                      <span className={styles.fieldLabel}>Người phụ trách</span>
                      <span>{item.ownerName || item.ownerEmail || `#${item.ownerId}`}</span>
                    </div>
                    <div className={styles.field}>
                      <span className={styles.fieldLabel}>Serial cũ / mới</span>
                      <span>{item.oldSerialSnapshot} / {item.newSerialCandidate || "—"}</span>
                    </div>
                    <div className={styles.field}>
                      <span className={styles.fieldLabel}>Bước tiếp theo</span>
                      <span>{nextStep(item)}</span>
                    </div>
                  </div>
                </article>
              ))}
              {vm.isEmpty && <PageState kind="empty" message="Chưa có hồ sơ RMA phù hợp." />}
            </div>

            <div style={{ marginTop: 16 }}>
              <PaginationControls
                mode="cursor"
                currentPage={vm.currentPage}
                pageSize={vm.pageSize}
                totalItems={
                  vm.hasNext
                    ? vm.currentPage * vm.pageSize + 1
                    : (vm.currentPage - 1) * vm.pageSize + vm.items.length
                }
                pageItemCount={vm.items.length}
                canPrevious={vm.hasPrevious && vm.state !== "loading"}
                canNext={vm.hasNext && vm.state !== "loading"}
                onPrevious={vm.previous}
                onNext={vm.next}
                onPageSizeChange={vm.setPageSize}
                unit="hồ sơ"
              />
            </div>
          </>
        )}
      </div>

      <SidePanel
        isOpen={isPanelOpen}
        onClose={() => setIsPanelOpen(false)}
        title={isMobile ? "Bộ lọc" : "Bộ lọc nâng cao"}
        headerIcon="Filter"
        width="narrow"
        allowFullscreen={true}
        footer={
          <div style={{ display: "flex", gap: 8, width: "100%" }}>
            <DefaultButton
              text="Xóa bộ lọc"
              iconProps={{ iconName: "ClearFilter" }}
              disabled={!hasActiveFilters}
              onClick={() => {
                if (isMobile) {
                  vm.reset();
                } else {
                  vm.resetAdvanced();
                }
              }}
              styles={{ root: { flex: 1, height: 38, borderRadius: 4 } }}
            />
            <PrimaryButton
              text="Xong"
              iconProps={{ iconName: "CheckMark" }}
              onClick={() => setIsPanelOpen(false)}
              styles={{ root: { flex: 1, height: 38, borderRadius: 4 } }}
            />
          </div>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {isMobile && (
            <>
              <div className={formControlStyles.fieldGroup}>
                <label className={formControlStyles.fieldLabel}>Trạng thái</label>
                <Dropdown
                  ariaLabel="Lọc theo trạng thái"
                  selectedKey={selectedStatusKey}
                  options={RMA_STATUS_OPTIONS}
                  styles={filterDropdownStyles("100%", 220)}
                  calloutProps={{ calloutMaxHeight: 280 }}
                  onChange={(_, option) => {
                    const val = String(option?.key || "all");
                    vm.setFilter("statuses", val === "all" ? [] : [val as RmaStatus]);
                  }}
                />
              </div>

              <div className={formControlStyles.fieldGroup}>
                <label className={formControlStyles.fieldLabel}>Kết quả</label>
                <Dropdown
                  ariaLabel="Lọc theo kết quả"
                  selectedKey={selectedOutcomeKey}
                  options={RMA_OUTCOME_OPTIONS}
                  styles={filterDropdownStyles("100%", 180)}
                  calloutProps={{ calloutMaxHeight: 280 }}
                  onChange={(_, option) => {
                    const val = String(option?.key || "all");
                    vm.setFilter("outcomes", val === "all" ? [] : [val as RmaOutcome]);
                  }}
                />
              </div>
            </>
          )}

          <div className={formControlStyles.fieldGroup}>
            <label className={formControlStyles.fieldLabel}>Kỹ sư phụ trách</label>
            <input
              type="text"
              className={formControlStyles.inputControl}
              placeholder="Tên hoặc email người phụ trách..."
              value={vm.filters.ownerKeyword || ""}
              onChange={(e) => vm.setFilter("ownerKeyword", e.target.value)}
            />
          </div>

          <DateField
            label="Tạo từ ngày"
            value={vm.filters.startDate || ""}
            onChange={(val) => vm.setFilter("startDate", val)}
          />

          <DateField
            label="Tạo đến ngày"
            value={vm.filters.endDate || ""}
            onChange={(val) => vm.setFilter("endDate", val)}
          />

          <div className={formControlStyles.fieldGroup}>
            <label className={formControlStyles.fieldLabel}>Tiến độ mở hồ sơ</label>
            <Dropdown
              ariaLabel="Lọc theo tiến độ"
              selectedKey={vm.filters.daysFilter || "all"}
              options={RMA_DAYS_FILTER_OPTIONS}
              styles={filterDropdownStyles("100%", 200)}
              calloutProps={{ calloutMaxHeight: 280 }}
              onChange={(_, option) => {
                vm.setFilter("daysFilter", String(option?.key || "all") as any);
              }}
            />
          </div>
        </div>
      </SidePanel>
    </PageLayout>
  );
};
