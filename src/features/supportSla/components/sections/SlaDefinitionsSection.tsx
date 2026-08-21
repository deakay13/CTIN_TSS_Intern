import * as React from "react";

import { saveAs } from "file-saver";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import {
  Layer,
  MessageBar,
  MessageBarButton,
  MessageBarType,
} from "@fluentui/react";
import { AuditHistoryPanel } from "@core/ui/AuditHistoryPanel";
import { ActionButton } from "@core/ui/buttons";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type { ISlaPolicyAdministrationRecord } from "../../models/ISlaPolicyAdministration";
import { formatSlaInstant } from "../../services/SlaEffectivePeriodPolicy";
import { minutesToDays, minutesToHours } from "../../services/SlaDurationUnitPolicy";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { slaCatalogStatusLabel } from "../SlaUiLabels";
import { SlaDefinitionFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaMobileCardList } from "../layout/SlaMobileCardList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

const formatMinutes = (value?: number): string =>
  typeof value === "number" && Number.isFinite(value) && value > 0
    ? `${Math.round(value)} phút`
    : "-";

const formatNumber = (value: number): string =>
  value.toLocaleString("vi-VN", { maximumFractionDigits: 2 });

const formatHours = (value?: number): string => {
  const hours = minutesToHours(value);
  return typeof hours === "number" && Number.isFinite(hours) && hours > 0
    ? `${formatNumber(hours)} giờ`
    : "-";
};

const formatDays = (value?: number): string => {
  if (typeof value === "number" && Number.isFinite(value) && value > 0 && value < 24 * 60) {
    const hours = minutesToHours(value);
    return `${formatNumber(hours as number)} giờ`;
  }
  const days = minutesToDays(value);
  return typeof days === "number" && Number.isFinite(days) && days > 0
    ? `${formatNumber(days)} ngày`
    : "-";
};

const plainDescription = (value?: string): string => {
  if (!value) return "-";
  const parsed = new DOMParser().parseFromString(value, "text/html");
  return (parsed.body.textContent || "").replace(/\s+/g, " ").trim() || "-";
};

export const SlaDefinitionsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const toast = useToast();
  const [seed, setSeed] =
    React.useState<ISlaPolicyAdministrationRecord>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedMonth, setSelectedMonth] = React.useState("all");
  const [selectedYear, setSelectedYear] = React.useState("all");
  const [isImporting, setIsImporting] = React.useState(false);
  const importInputRef = React.useRef<HTMLInputElement>(null);

  const openCreate = React.useCallback((): void => {
    setSeed(undefined);
    setFormOpen(true);
  }, []);
  const exportDefinitions = React.useCallback(async (): Promise<void> => {
    const artifact = await vm.exportDefinitions();
    const blobBuffer = new ArrayBuffer(artifact.bytes.byteLength);
    new Uint8Array(blobBuffer).set(artifact.bytes);
    saveAs(new Blob([blobBuffer], { type: artifact.mimeType }), artifact.fileName);
  }, [vm.exportDefinitions]);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "sla-definitions:create",
      label: "Tạo mới SLA",
      iconName: "Add",
      intent: "primary",
      visible: vm.canManageCatalog,
      onInvoke: openCreate,
      ariaLabel: "Tạo chính sách SLA mới",
    },
    {
      id: "sla-definitions:import",
      label: "Nhập Excel",
      iconName: "Upload",
      visible: vm.canPublishCatalog,
      disabled: isImporting,
      loading: isImporting,
      onInvoke: () => importInputRef.current?.click(),
      ariaLabel: "Nhập chính sách SLA từ Excel",
    },
    {
      id: "sla-definitions:export",
      label: "Xuất Excel",
      iconName: "ExcelDocument",
      visible: vm.policies.length > 0,
      onInvoke: exportDefinitions,
      ariaLabel: "Xuất danh sách SLA ra Excel",
    },
  ], [exportDefinitions, isImporting, openCreate, vm.canManageCatalog, vm.canPublishCatalog, vm.policies.length]);
  useRegisterMobileActions("sla-definitions", mobileActions);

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
      const matchesCode = !query || policy.code.toLowerCase().indexOf(query) >= 0;
      return matchesMonth && matchesYear && matchesCode;
    });
  }, [searchText, selectedMonth, selectedYear, vm.policies]);
  const policyPagination = usePagination(filteredPolicies, 10, [
    searchText,
    selectedMonth,
    selectedYear,
  ]);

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
      id: "calendar",
      title: "Lịch chính sách",
      width: "180px",
      render: (policy) => {
        const calendar = vm.calendars.find((item) => item.id === policy.businessCalendarId);
        return calendar ? calendar.name : "-";
      },
    },
    {
      id: "severity",
      title: "Mức độ sự cố",
      width: "180px",
      render: (policy) => policy.severity || "-",
    },
    {
      id: "response",
      title: "Phản hồi",
      width: "120px",
      render: (policy) => formatMinutes(policy.responseMinutes),
    },
    {
      id: "onsite",
      title: "Xử lý trực tiếp",
      width: "120px",
      render: (policy) => formatHours(policy.onsiteMinutes),
    },
    {
      id: "workaround",
      title: "Khắc phục tạm thời",
      width: "150px",
      render: (policy) => formatHours(policy.workaroundMinutes),
    },
    {
      id: "resolution",
      title: "Xử lý hoàn tất",
      width: "130px",
      render: (policy) => formatDays(policy.resolutionMinutes),
    },
    {
      id: "effectiveFrom",
      title: "Ngày bắt đầu",
      width: "170px",
      sortAccessor: (policy) => policy.effectiveFrom,
      render: (policy) => (
        <span>
          {formatSlaInstant(policy.effectiveFrom)}
        </span>
      ),
    },
    {
      id: "effectiveTo",
      title: "Ngày kết thúc",
      width: "170px",
      sortAccessor: (policy) => policy.effectiveTo || "",
      render: (policy) => (
        <span>
          {formatSlaInstant(policy.effectiveTo)}
        </span>
      ),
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
          {slaCatalogStatusLabel(policy.status)}
        </span>
      ),
    },
    {
      id: "description",
      title: "Mô tả",
      width: "220px",
      wrapText: true,
      render: (policy) => plainDescription(policy.description),
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "64px",
      align: "center",
      render: (policy) => (
        <SlaOverflowActions
          ariaLabel={`Thao tác với ${policy.code}`}
          actions={[
            {
              key: "history",
              text: "Xem lịch sử phiên bản",
              iconName: "History",
              onClick: () => { void vm.openPolicyHistory(policy); },
            },
            ...(vm.canManageCatalog && policy.status !== "Archived"
              ? [{
                key: "update",
                text: "Cập nhật",
                iconName: "Edit",
                onClick: () => {
                  setSeed(policy);
                  setFormOpen(true);
                },
              }]
              : []),
          ]}
        />
      ),
    },
  ], [vm.calendars, vm.canManageCatalog, vm.openPolicyHistory]);

  const visibleColumns = React.useMemo(
    () => isCompactViewport
      ? columns.filter((column) => ["code", "calendar", "response", "status", "actions"].includes(column.id || ""))
      : columns,
    [columns, isCompactViewport],
  );

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "Tổng số SLA", value: vm.policies.length },
        {
          label: "Đã phát hành",
          value: vm.policies.filter((item) => item.status === "Published").length,
          tone: "success",
        },
        {
          label: "Bản nháp",
          value: vm.policies.filter((item) => item.status === "Draft").length,
          tone: "warning",
        },
        {
          label: "Đã lưu trữ",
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
          <input
            ref={importInputRef}
            accept=".xlsx"
            aria-label="Chọn file Excel SLA"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (!file) return;
              const activeCalendars = vm.calendars.filter((item) => item.status === "Published" || item.isActive);
              const calendarKey = (item: typeof vm.calendars[number]): string =>
                `${item.code} ${item.name}`.toLowerCase().replace(/\s+/g, "");
              const weekendCalendar = activeCalendars.find((item) => /24[\/x]7/.test(calendarKey(item)));
              const businessHoursCalendar = activeCalendars.find((item) =>
                !/24[\/x]7/.test(calendarKey(item)) && /bảohành|business|bìnhthường/.test(calendarKey(item)))
                || activeCalendars.find((item) => !/24[\/x]7/.test(calendarKey(item)));
              if (!weekendCalendar || !businessHoursCalendar) {
                toast.error("Cần có đủ lịch 24/7 và lịch bảo hành bình thường để nhập SLA.");
                return;
              }
              setIsImporting(true);
              void vm.importDefinitions(file, {
                weekendCalendarId: weekendCalendar.id,
                businessHoursCalendarId: businessHoursCalendar.id,
                status: "Published",
                skipExisting: true,
              }).then((result) => {
                toast.success(`Đã nhập ${result.imported.length} SLA, cập nhật ${result.updated.length} mức độ sự cố và ${result.importedMappings.length} liên kết dự án; bỏ qua ${result.skipped.length}, lỗi ${result.invalid.length}.`);
              }).catch((error) => {
                toast.error(error instanceof Error ? error.message : "Không thể nhập file Excel SLA.");
              }).finally(() => setIsImporting(false));
            }}
            style={{ display: "none" }}
            type="file"
          />
          {!isMobile && <ActionButton
            disabled={isImporting || !vm.canPublishCatalog}
            iconName="Upload"
            label="Nhập Excel"
            loading={isImporting}
            onClick={() => importInputRef.current?.click()}
            variant="full"
          />}
          {!isMobile && <ActionButton
            disabled={!vm.policies.length}
            iconName="ExcelDocument"
            label="Xuất Excel"
            onClick={() => {
              void vm.exportDefinitions().then((artifact) => {
                const blobBuffer = new ArrayBuffer(artifact.bytes.byteLength);
                new Uint8Array(blobBuffer).set(artifact.bytes);
                saveAs(new Blob([blobBuffer], { type: artifact.mimeType }), artifact.fileName);
              }).catch((error) => {
                toast.error(error instanceof Error ? error.message : "Không thể xuất Excel SLA.");
              });
            }}
            variant="ghost"
          />}
          <input aria-label="Tìm theo mã SLA" placeholder="Tìm theo mã SLA..." type="search" value={searchText} onChange={(event) => setSearchText(event.target.value)} />
        {!isMobile && vm.canManageCatalog && (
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

      <div className={styles.catalogTableArea}>
        {!isCompactViewport && <div className={styles.slaDesktopTable}>
          <DataTable
            columns={visibleColumns}
            emptyDescription="Tạo chính sách SLA đầu tiên để bắt đầu danh mục."
            emptyTitle="Chưa có chính sách SLA"
            items={policyPagination.paginatedItems}
          />
        </div>}
        {isCompactViewport && <SlaMobileCardList
          cards={policyPagination.paginatedItems.map((policy) => ({
            key: String(policy.id),
            title: policy.code,
            subtitle: formatSlaInstant(policy.effectiveFrom),
            status: (
              <span className={styles.statusBadge} data-status={policy.status}>
                {slaCatalogStatusLabel(policy.status)}
              </span>
            ),
            actions: (
              <SlaOverflowActions
                ariaLabel={`Thao tác với ${policy.code}`}
                actions={[
                  { key: "history", text: "Xem lịch sử phiên bản", iconName: "History", onClick: () => { void vm.openPolicyHistory(policy); } },
                  ...(vm.canManageCatalog && policy.status !== "Archived" ? [{ key: "update", text: "Cập nhật", iconName: "Edit", onClick: () => { setSeed(policy); setFormOpen(true); } }] : []),
                ]}
              />
            ),
            fields: [
              { label: "Lịch chính sách", value: vm.calendars.find((item) => item.id === policy.businessCalendarId)?.name || "-" },
              { label: "Mức độ sự cố", value: policy.severity || "-" },
              { label: "Phản hồi", value: formatMinutes(policy.responseMinutes) },
              { label: "Xử lý trực tiếp", value: formatHours(policy.onsiteMinutes) },
              { label: "Khắc phục tạm thời", value: formatHours(policy.workaroundMinutes) },
              { label: "Xử lý hoàn tất", value: formatDays(policy.resolutionMinutes) },
              { label: "Ngày kết thúc", value: formatSlaInstant(policy.effectiveTo) },
              { label: "Mô tả", value: plainDescription(policy.description) },
            ],
            item: policy,
          }))}
        />}
        <PaginationControls
          className={styles.catalogPagination}
          currentPage={policyPagination.currentPage}
          onPageChange={policyPagination.setCurrentPage}
          onPageSizeChange={policyPagination.setPageSize}
          pageSize={policyPagination.pageSize}
          pageSizeOptions={[10, 20, 50]}
          totalItems={filteredPolicies.length}
          totalPages={policyPagination.totalPages}
          unit="chính sách SLA"
        />
      </div>

      <SlaDefinitionFlow
        calendars={vm.calendars}
        severityOptions={vm.severityOptions}
        onCancel={() => setFormOpen(false)}
        onPublish={async (draft) => {
          const saved = await vm.publish(draft);
          if (saved) {
            await vm.refreshDefinitions();
            toast.success(
            draft.intent === "CreateNewVersion"
              ? "Cập nhật SLA thành công."
              : draft.intent === "UpdateDraft"
                ? "Đã lưu cập nhật bản nháp."
                : "Đã lưu bản nháp SLA.",
          );
          }
          else toast.error(vm.error || "Không thể phát hành SLA.");
          return saved;
        }}
        open={formOpen}
        seed={seed}
      />

      <AuditHistoryPanel
        onDismiss={vm.closePolicyHistory}
        state={vm.policyHistory}
      />

      {vm.policyHistory.isOpen && vm.policyHistory.errorMessage && (
        <Layer>
          <div style={{
            position: "fixed",
            top: 72,
            right: 16,
            left: 16,
            maxWidth: 440,
            marginLeft: "auto",
            zIndex: 1_000_001,
          }}>
            <MessageBar
              actions={(
                <MessageBarButton onClick={() => {
                  void vm.retryPolicyHistory();
                }}>
                  Thử lại
                </MessageBarButton>
              )}
              messageBarType={MessageBarType.error}
            >
              {vm.policyHistory.errorMessage}
            </MessageBar>
          </div>
        </Layer>
      )}

    </>
  );
};

export default SlaDefinitionsSection;
