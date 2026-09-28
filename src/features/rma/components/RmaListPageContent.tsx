import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  Icon,
  type IDropdownOption,
  type IDropdownStyles,
  Link,
  PrimaryButton,
} from "@fluentui/react";
import { useIsMobile } from "@core/hooks";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import DateField from "@core/ui/DateField/DateField";
import { SidePanel } from "@core/ui/SidePanel";
import { PaginationControls } from "@core/ui/pagination";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import { ActionButton } from "@core/ui/buttons";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import { ConfirmDialog } from "@core/ui/fields";
import type { IRmaActor } from "../domain/RmaCommands";
import { buildRmaStatusBarModel } from "../domain/RmaStatusBarModel";
import type { IRmaCaseListItem, RmaOutcome, RmaStatus } from "../domain/RmaTypes";
import type { IRmaOperationalSummary } from "../policies/RmaOperationalSummaryPolicy";
import type { RmaCaseService } from "../services/RmaCaseService";
import type { RmaBulkSubmitItemResult, RmaBulkSubmitService } from "../services/RmaBulkSubmitService";
import { useRmaListVM } from "../viewmodels/useRmaListVM";
import { RmaOverflowActions, type IRmaOverflowAction } from "./RmaOverflowActions";
import { RmaFilter, type IRmaFilterChip } from "./RmaFilter/RmaFilter";
import { useRegisterMobileActions, type IMobileActionItem } from "@features/layout/dynamicActions";
import styles from "../styles/Rma.module.scss";

export interface IRmaListPageContentProps {
  readonly actor: IRmaActor;
  readonly service: Pick<RmaCaseService, "listPage" | "getOperationalSummary">;
  readonly bulkSubmitService: Pick<RmaBulkSubmitService, "submitMany">;
  readonly initialDeviceId?: number;
  readonly onOpen: (rmaCaseId: number) => void;
}

interface IRmaSummaryCardProps {
  readonly label: string;
  readonly description: string;
  readonly iconName: string;
  readonly color: string;
  readonly summary?: IRmaOperationalSummary;
  readonly state: "loading" | "ready" | "error";
  readonly countKey: keyof IRmaOperationalSummary;
  readonly onClick: () => void;
}

const RmaSummaryCard: React.FC<IRmaSummaryCardProps> = ({
  label,
  description,
  iconName,
  color,
  summary,
  state,
  countKey,
  onClick,
}) => {
  const count = state === "ready" && summary ? summary[countKey] : "—";
  return (
    <button
      type="button"
      className={styles.summaryCard}
      style={{ borderTopColor: color }}
      onClick={onClick}
      disabled={state === "loading"}
      title={description}
      aria-label={`${label}: ${state === "ready" ? count : state === "error" ? "không tải được" : "đang tải"}. ${description}`}
    >
      <div className={styles.summaryCardHeader}>
        <Icon iconName={iconName} className={styles.summaryCardIcon} style={{ color }} aria-hidden="true" />
        <span className={styles.summaryCardLabel}>{label}</span>
      </div>
      <div className={styles.summaryCardBottom}>
        <strong className={styles.summaryCardValue}>{count}</strong>
      </div>
    </button>
  );
};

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

const RMA_STATUS_CORE_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "Draft", label: "Đang tạo" },
  { value: "SubmittedToVendor", label: "Đã gửi hãng" },
  { value: "VendorProcessing", label: "Hãng đang xử lý" },
  { value: "GoodDeviceReceived", label: "Đã nhận thiết bị tốt" },
  { value: "InstalledAndVerified", label: "Đã lắp đặt/kiểm tra" },
  { value: "DefectiveDeviceReceived", label: "Đã nhận thiết bị lỗi" },
  { value: "Closed", label: "Hoàn tất" },
  { value: "VendorRejected", label: "Hãng từ chối" },
  { value: "Cancelled", label: "CTIN hủy" },
];

const RMA_OUTCOME_CORE_OPTIONS = [
  { value: "all", label: "Tất cả kết quả" },
  { value: "Pending", label: "Chưa xác định" },
  { value: "Repair", label: "Sửa chữa" },
  { value: "Replacement", label: "Thay thế" },
];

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

const canSubmitToVendor = (item: IRmaCaseListItem): boolean =>
  item.status === "Draft" && Boolean(item.vendorSrNumber || item.vendorRmaNumber);

interface IRmaSelectionColumnOptions {
  readonly selectedIds: ReadonlySet<number>;
  readonly allSelected: boolean;
  readonly indeterminate: boolean;
  readonly disabled: boolean;
  readonly toggle: (id: number) => void;
  readonly toggleAll: () => void;
}

const columns = (onOpen: (id: number) => void, selection: IRmaSelectionColumnOptions): Column<IRmaCaseListItem>[] => [
  {
    id: "selection",
    title: <CustomCheckbox checked={selection.allSelected} indeterminate={selection.indeterminate} disabled={selection.disabled} onChange={selection.toggleAll} ariaLabel="Chọn tất cả hồ sơ RMA đủ điều kiện trên trang" />,
    width: "52px",
    align: "center",
    pinnable: false,
    render: (item) => {
      const eligible = canSubmitToVendor(item);
      const reason = item.status !== "Draft" ? "Hồ sơ không ở trạng thái Đang tạo" : "Hồ sơ chưa có mã SR hoặc RMA hãng";
      return (
        <div style={{ display: "flex", justifyContent: "center" }} title={eligible ? `Chọn hồ sơ ${item.code}` : reason}>
          <CustomCheckbox
            checked={selection.selectedIds.has(item.id)}
            disabled={selection.disabled || !eligible}
            onChange={() => selection.toggle(item.id)}
            ariaLabel={eligible ? `Chọn hồ sơ ${item.code}` : `Không thể chọn hồ sơ ${item.code}: ${reason}`}
          />
        </div>
      );
    },
  },
  {
    id: "code",
    title: "ID",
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
    id: "vendorRmaSr",
    title: "RMA/SR",
    width: "180px",
    render: (item) => (
      <div style={{ textAlign: "center" }}>
        {item.vendorRmaNumber || "—"} / {item.vendorSrNumber || "—"}
      </div>
    ),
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
    render: (item) => (
      <span style={{ color: "#1e293b" }}>
        {item.customerCode || item.customerId} / {item.projectCode || item.projectId}
      </span>
    ),
  },
  {
    id: "owner",
    title: "Người phụ trách",
    width: "165px",
    wrapText: true,
    render: (item) => (
      <span style={{ color: "#1e293b", fontWeight: 500 }}>
        {item.ownerName || item.ownerEmail || `#${item.ownerId}`}
      </span>
    ),
  },
  {
    id: "deviceName",
    title: "Tên thiết bị",
    width: "180px",
    wrapText: true,
    render: (item) => <span style={{ color: "#1e293b" }}>{item.oldDeviceName || item.oldDeviceCode || "—"}</span>,
  },
  {
    id: "oldSerial",
    title: "Serial cũ",
    width: "145px",
    render: (item) => <div style={{ textAlign: "center", color: "#1e293b" }}>{item.oldSerialSnapshot || "—"}</div>,
  },
  {
    id: "newSerial",
    title: "Serial mới",
    width: "145px",
    render: (item) => <div style={{ textAlign: "center", color: "#1e293b" }}>{item.newSerialCandidate || "—"}</div>,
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

export const RmaListPageContent: React.FC<IRmaListPageContentProps> = ({ actor, service, bulkSubmitService, initialDeviceId, onOpen }) => {
  const isMobile = useIsMobile(768);
  const vm = useRmaListVM({ actor, service, initialDeviceId, pageSize: 10 });
  const [isPanelOpen, setIsPanelOpen] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<readonly number[]>([]);
  const [confirmBulkSubmit, setConfirmBulkSubmit] = React.useState(false);
  const [bulkProgress, setBulkProgress] = React.useState<{ completed: number; total: number }>();
  const [bulkResults, setBulkResults] = React.useState<readonly RmaBulkSubmitItemResult[]>([]);
  const operationKeys = React.useRef<Record<number, string>>({});

  const selectedIdSet = React.useMemo(() => new Set(selectedIds), [selectedIds]);
  const eligibleItems = React.useMemo(() => vm.items.filter(canSubmitToVendor), [vm.items]);
  const selectedItems = React.useMemo(() => vm.items.filter((item) => selectedIdSet.has(item.id)), [selectedIdSet, vm.items]);
  const allSelected = eligibleItems.length > 0 && eligibleItems.every((item) => selectedIdSet.has(item.id));
  const indeterminate = !allSelected && eligibleItems.some((item) => selectedIdSet.has(item.id));
  const isBulkSubmitting = Boolean(bulkProgress && bulkProgress.completed < bulkProgress.total);

  const toggleSelection = React.useCallback((id: number): void => {
    setSelectedIds((current) => current.indexOf(id) >= 0 ? current.filter((value) => value !== id) : current.concat(id));
  }, []);

  const toggleAllVisible = React.useCallback((): void => {
    setSelectedIds(allSelected ? [] : eligibleItems.map((item) => item.id));
  }, [allSelected, eligibleItems]);

  React.useEffect(() => {
    setSelectedIds([]);
    setBulkResults([]);
  }, [vm.currentPage, vm.appliedFilters, vm.pageSize]);

  const runBulkSubmit = React.useCallback(async (items: readonly IRmaCaseListItem[]): Promise<void> => {
    if (!items.length) return;
    const keys = operationKeys.current;
    items.forEach((item) => {
      if (!keys[item.id]) keys[item.id] = `rma-bulk-submit-${item.id}-${Date.now()}`;
    });
    setConfirmBulkSubmit(false);
    setBulkResults([]);
    setBulkProgress({ completed: 0, total: items.length });
    const results = await bulkSubmitService.submitMany(actor, items, keys, new Date().toISOString(), setBulkProgress);
    setBulkResults(results);
    setBulkProgress({ completed: items.length, total: items.length });
    setSelectedIds(results.filter((item) => item.kind === "failed").map((item) => item.rmaCaseId));
    await Promise.all([vm.retry(), vm.retrySummary()]);
  }, [actor, bulkSubmitService, vm]);

  const retryFailed = React.useCallback((): void => {
    const failedIds = new Set(bulkResults.filter((item) => item.kind === "failed").map((item) => item.rmaCaseId));
    void runBulkSubmit(vm.items.filter((item) => failedIds.has(item.id)));
  }, [bulkResults, runBulkSubmit, vm.items]);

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
  const activeChips = React.useMemo<IRmaFilterChip[]>(() => {
    const chips: IRmaFilterChip[] = [];
    if (initialDeviceId) {
      chips.push({
        id: "device",
        label: <>Thiết bị: <strong>#{initialDeviceId}</strong></>,
      });
    }
    if (vm.filters.keyword.trim()) {
      chips.push({
        id: "keyword",
        label: <>Từ khóa: <strong>"{vm.filters.keyword.trim()}"</strong></>,
        onRemove: () => vm.setFilter("keyword", ""),
      });
    }
    vm.filters.statuses.forEach((status) => {
      chips.push({
        id: `status-${status}`,
        label: <>Trạng thái: <strong>{RMA_STATUS_LABEL_MAP[status] || status}</strong></>,
        onRemove: () => vm.apply({
          statuses: vm.appliedFilters.statuses.filter((s) => s !== status),
        }),
      });
    });
    vm.filters.outcomes.forEach((outcome) => {
      chips.push({
        id: `outcome-${outcome}`,
        label: <>Kết quả: <strong>{RMA_OUTCOME_LABEL_MAP[outcome] || outcome}</strong></>,
        onRemove: () => vm.apply({
          outcomes: vm.appliedFilters.outcomes.filter((o) => o !== outcome),
        }),
      });
    });
    if (vm.filters.ownerKeyword?.trim()) {
      chips.push({
        id: "owner",
        label: <>Người phụ trách: <strong>"{vm.filters.ownerKeyword.trim()}"</strong></>,
        onRemove: () => {
          vm.setFilter("ownerKeyword", "");
          vm.apply({ ownerKeyword: "" });
        },
      });
    }
    if (vm.filters.startDate) {
      chips.push({
        id: "startDate",
        label: <>Từ ngày: <strong>{vm.filters.startDate}</strong></>,
        onRemove: () => {
          vm.setFilter("startDate", "");
          vm.apply({ startDate: "" });
        },
      });
    }
    if (vm.filters.endDate) {
      chips.push({
        id: "endDate",
        label: <>Đến ngày: <strong>{vm.filters.endDate}</strong></>,
        onRemove: () => {
          vm.setFilter("endDate", "");
          vm.apply({ endDate: "" });
        },
      });
    }
    if (vm.filters.daysFilter && vm.filters.daysFilter !== "all") {
      chips.push({
        id: "days",
        label: <>Tiến độ: <strong>{RMA_DAYS_LABEL_MAP[vm.filters.daysFilter] || vm.filters.daysFilter}</strong></>,
        onRemove: () => {
          vm.setFilter("daysFilter", "all");
          vm.apply({ daysFilter: "all" });
        },
      });
    }
    return chips;
  }, [initialDeviceId, vm]);

  const [hasLoadedOnce, setHasLoadedOnce] = React.useState(false);

  React.useEffect(() => {
    if (vm.state === "ready") {
      setHasLoadedOnce(true);
    }
  }, [vm.state]);

  const isInitialLoading = !hasLoadedOnce && vm.state === "loading" && vm.items.length === 0;
  const isInitialError = !hasLoadedOnce && !isInitialLoading && !!vm.error && vm.items.length === 0;

  const actions = (
    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
      <ActionButton
        iconName="Refresh"
        label="Làm mới"
        variant="ghost"
        loading={vm.state === "loading"}
        disabled={vm.state === "loading"}
        onClick={() => {
          void vm.retry();
          void vm.retrySummary();
        }}
      />
    </div>
  );

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "rma:list:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      onInvoke: () => {
        void vm.retry();
        void vm.retrySummary();
      },
      disabled: vm.state === "loading" || vm.summaryState === "loading",
      loading: vm.state === "loading" || vm.summaryState === "loading",
      ariaLabel: "Làm mới danh sách hồ sơ RMA",
    },
    {
      id: "rma:list:advanced-filter",
      label: "Bộ lọc nâng cao",
      iconName: "Filter",
      intent: "primary",
      badgeText: mobileTotalFilterCount > 0 ? mobileTotalFilterCount : undefined,
      onInvoke: () => setIsPanelOpen(true),
      ariaLabel: "Mở bộ lọc nâng cao",
    },
    {
      id: "rma:list:bulk-submit",
      label: selectedIds.length > 0 ? `Gửi hãng (${selectedIds.length})` : "Gửi hãng",
      iconName: "Send",
      intent: "primary",
      onInvoke: () => setConfirmBulkSubmit(true),
      disabled: selectedIds.length === 0 || isBulkSubmitting,
      ariaLabel: "Gửi hãng các hồ sơ RMA đã chọn",
    },
  ], [isBulkSubmitting, mobileTotalFilterCount, selectedIds.length, vm]);
  useRegisterMobileActions("rma:list", mobileActions);

  return (
    <PageLayout
      title="RMA"
      description="Theo dõi bảo hành, sửa chữa và thay thế thiết bị từ Ticket."
      actions={isMobile ? undefined : actions}
    >
      {isInitialLoading ? (
        <PageState kind="loading" message="Đang tải dữ liệu hồ sơ RMA..." />
      ) : isInitialError ? (
        <PageState
          kind="error"
          message={vm.error || "Không thể tải danh sách hồ sơ RMA."}
          action={{ label: "Thử lại", onClick: () => { void vm.retry(); void vm.retrySummary(); } }}
        />
      ) : (
        <>
          {initialDeviceId && (
            <div className={styles.consistencyInfo} role="status">
              Đang lọc lịch sử RMA theo thiết bị #{initialDeviceId}.
            </div>
          )}

          <section className={styles.summaryGrid} aria-label="Tóm tắt vận hành RMA" aria-busy={vm.summaryState === "loading"}>
            <RmaSummaryCard
              label="Tổng hồ sơ RMA"
              description="Xem toàn bộ hồ sơ RMA mà bạn có quyền theo dõi."
              iconName="Archive"
              color="#0078d4"
              summary={vm.summary}
              state={vm.summaryState}
              countKey="total"
              onClick={() => vm.applySummaryFilter()}
            />
            <RmaSummaryCard
              label="Hãng đang xử lý"
              description="Các hồ sơ đã gửi hãng hoặc đang được hãng xử lý."
              iconName="Sync"
              color="#2563eb"
              summary={vm.summary}
              state={vm.summaryState}
              countKey="vendorProcessing"
              onClick={() => vm.applySummaryFilter({ statuses: ["SubmittedToVendor", "VendorProcessing"] })}
            />
            <RmaSummaryCard
              label="Chờ bàn giao / lắp đặt"
              description="Thiết bị tốt đã về CTIN và cần hoàn tất với khách hàng."
              iconName="Package"
              color="#107c41"
              summary={vm.summary}
              state={vm.summaryState}
              countKey="awaitingInstallation"
              onClick={() => vm.applySummaryFilter({ statuses: ["GoodDeviceReceived"] })}
            />
            <RmaSummaryCard
              label="Quá hạn xử lý ≥ 15 ngày"
              description="Tính từ ngày gửi hãng; có thể trùng các nhóm vận hành khác."
              iconName="Warning"
              color="#ef4444"
              summary={vm.summary}
              state={vm.summaryState}
              countKey="overdue"
              onClick={() => vm.applySummaryFilter({ daysFilter: "gt15" })}
            />
          </section>

          {vm.summaryState === "error" && (
            <div className={styles.summaryError} role="alert">
              <span>{vm.summaryError || "Không thể tải thống kê vận hành RMA."}</span>
              <DefaultButton text="Thử lại" onClick={() => void vm.retrySummary()} />
            </div>
          )}

          <div className={styles.surface}>
            <RmaFilter
          keyword={vm.filters.keyword}
          onKeywordChange={(val) => vm.setFilter("keyword", val)}
          selectedStatus={selectedStatusKey}
          onStatusChange={(val) => vm.apply({ statuses: val === "all" ? [] : [val as RmaStatus] })}
          statusOptions={RMA_STATUS_CORE_OPTIONS}
          selectedOutcome={selectedOutcomeKey}
          onOutcomeChange={(val) => vm.apply({ outcomes: val === "all" ? [] : [val as RmaOutcome] })}
          outcomeOptions={RMA_OUTCOME_CORE_OPTIONS}
          advancedFilterCount={isMobile ? mobileTotalFilterCount : vm.advancedFilterCount}
          onOpenAdvancedFilter={() => setIsPanelOpen(true)}
          selectedCount={selectedIds.length}
          bulkSubmitDisabled={selectedIds.length === 0 || isBulkSubmitting}
          onBulkSubmit={() => setConfirmBulkSubmit(true)}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={vm.reset}
          totalItems={vm.items.length}
          activeChips={activeChips}
          isMobile={isMobile}
        />

        {selectedIds.length > 0 && (
          <div className={styles.bulkToolbar} role="region" aria-label="Thao tác hàng loạt RMA">
            <strong>Đã chọn {selectedIds.length} hồ sơ</strong>
            <div className={styles.bulkToolbarActions}>
              <DefaultButton text="Bỏ chọn" disabled={isBulkSubmitting} onClick={() => setSelectedIds([])} />
            </div>
          </div>
        )}

        {bulkProgress && (
          <div className={styles.bulkResult} role="status" aria-live="polite">
            {isBulkSubmitting
              ? `Đang gửi ${bulkProgress.completed}/${bulkProgress.total} hồ sơ RMA...`
              : `Đã gửi thành công ${bulkResults.filter((item) => item.kind === "submitted").length}/${bulkProgress.total} hồ sơ.`}
            {!isBulkSubmitting && bulkResults.some((item) => item.kind === "failed") && (
              <DefaultButton text="Thử lại hồ sơ lỗi" onClick={retryFailed} />
            )}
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
                columns={columns(onOpen, { selectedIds: selectedIdSet, allSelected, indeterminate, disabled: isBulkSubmitting, toggle: toggleSelection, toggleAll: toggleAllVisible })}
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
                    <div className={styles.mobileSelection}>
                      <CustomCheckbox
                        checked={selectedIdSet.has(item.id)}
                        disabled={isBulkSubmitting || !canSubmitToVendor(item)}
                        onChange={() => toggleSelection(item.id)}
                        ariaLabel={canSubmitToVendor(item) ? `Chọn hồ sơ ${item.code}` : `Hồ sơ ${item.code} chưa đủ điều kiện gửi hãng`}
                      />
                      <Link onClick={() => onOpen(item.id)}>{item.code}</Link>
                    </div>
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
                      <span className={styles.fieldLabel}>RMA/SR</span>
                      <span>{item.vendorRmaNumber || "—"} / {item.vendorSrNumber || "—"}</span>
                    </div>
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
                      <span className={styles.fieldLabel}>Tên thiết bị</span>
                      <span>{item.oldDeviceName || item.oldDeviceCode || "—"}</span>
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

            <div className={styles.paginationWrapper}>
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
        </>
      )}

      <SidePanel
        isOpen={isPanelOpen}
        onClose={() => setIsPanelOpen(false)}
        title={isMobile ? "Bộ lọc" : "Bộ lọc nâng cao"}
        headerIcon="Filter"
        width="medium"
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
              className={`${formControlStyles.inputControl} ${styles.filterOwnerInput}`}
              placeholder="Nhập tên hoặc email..."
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
      <ConfirmDialog
        open={confirmBulkSubmit}
        title="Xác nhận gửi hãng"
        subText={`Bạn sắp gửi ${selectedItems.length} hồ sơ RMA sang hãng: ${selectedItems.map((item) => item.code).join(", ")}.`}
        confirmLabel="Gửi hãng"
        confirmDisabled={selectedItems.length === 0}
        onCancel={() => setConfirmBulkSubmit(false)}
        onConfirm={() => void runBulkSubmit(selectedItems)}
      />
    </PageLayout>
  );
};
