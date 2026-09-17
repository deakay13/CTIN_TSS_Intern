import * as React from "react";
import { useNavigate } from "react-router-dom";

import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import { ActionButton } from "@core/ui/buttons";
import { SearchBox } from "@core/ui/SearchBox";
import { DropdownField } from "@core/ui/fields";
import type { IDropdownOption } from "@core/models";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useToast } from "@core/ui/Toast";
import DataTable, { type Column } from "@core/ui/table/DataTable";

import type { ICalendarException } from "../../models/ICalendarException";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { CalendarExceptionFlow } from "../forms";
import { slaCatalogStatusLabel } from "../SlaUiLabels";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaMobileCardList, SlaStatusDotBadge, type SlaStatusDotTone } from "../layout/SlaMobileCardList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

const getExceptionStatusTone = (status: string): SlaStatusDotTone => {
  if (status === "Published") return "success";
  if (status === "Draft") return "neutral";
  return "danger";
};

const dayTypeLabel = (value: ICalendarException["dayType"]): string =>
  value === "Holiday" ? "Ngày nghỉ lễ" : "Ngày làm bù";

const formatDateRange = (exception: ICalendarException): string =>
  exception.endDate !== exception.date
    ? `${exception.date} – ${exception.endDate}`
    : exception.date;

const plainDescription = (value?: string): string => {
  if (!value) return "-";
  if (typeof DOMParser === "undefined") return value.replace(/<[^>]+>/g, " ").trim() || "-";
  const parsed = new DOMParser().parseFromString(value, "text/html");
  return (parsed.body.textContent || "").replace(/\s+/g, " ").trim() || "-";
};

export const CalendarExceptionsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const navigate = useNavigate();
  const toast = useToast();
  const [seed, setSeed] = React.useState<ICalendarException>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedType, setSelectedType] = React.useState("all");
  const [selectedStatus, setSelectedStatus] = React.useState("all");

  const dayTypeOptions = React.useMemo<IDropdownOption[]>(() => [
    { value: "all", label: "Tất cả loại ngày" },
    { value: "Holiday", label: "Ngày nghỉ lễ" },
    { value: "SpecialWorkday", label: "Ngày làm bù" },
  ], []);

  const statusOptions = React.useMemo<IDropdownOption[]>(() => [
    { value: "all", label: "Tất cả trạng thái" },
    { value: "Draft", label: "Bản nháp" },
    { value: "Published", label: "Đã phát hành" },
    { value: "Archived", label: "Đã lưu trữ" },
  ], []);

  const openCreate = React.useCallback((): void => {
    setSeed(undefined);
    setFormOpen(true);
  }, []);
  const openCalendars = React.useCallback((): void => {
    navigate("/sla-policies?section=calendars");
  }, [navigate]);

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "sla-calendar-exceptions:back",
      label: "Quay lại lịch chính sách",
      iconName: "ChevronLeft",
      intent: "primary",
      onInvoke: openCalendars,
      ariaLabel: "Quay lại danh sách lịch chính sách",
    },
    {
      id: "sla-calendar-exceptions:create",
      label: "Tạo ngày nghỉ/làm bù",
      iconName: "Add",
      intent: "primary",
      visible: vm.canManageCalendar,
      onInvoke: openCreate,
      ariaLabel: "Tạo ngày nghỉ hoặc ngày làm bù",
    },
  ], [openCalendars, openCreate, vm.canManageCalendar]);
  useRegisterMobileActions("sla-calendar-exceptions", mobileActions);

  const filteredExceptions = React.useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return vm.calendarExceptions.filter((exception) => {
      const matchesType = selectedType === "all" || exception.dayType === selectedType;
      const matchesStatus = selectedStatus === "all" || exception.status === selectedStatus;
      const haystack = [
        exception.code,
        exception.name,
        exception.dayType,
        dayTypeLabel(exception.dayType),
        exception.date,
        exception.endDate,
        exception.status,
        exception.description,
      ].join(" ").toLowerCase();
      return matchesType && matchesStatus && (!query || haystack.indexOf(query) >= 0);
    });
  }, [searchText, selectedStatus, selectedType, vm.calendarExceptions]);

  const pagination = usePagination(filteredExceptions, 10, [
    searchText,
    selectedStatus,
    selectedType,
  ]);

  const columns = React.useMemo<Column<ICalendarException>[]>(() => [
    {
      id: "code",
      title: "Mã ngày",
      width: "160px",
      sortAccessor: (exception) => exception.code,
      render: (exception) => <strong>{exception.code}</strong>,
    },
    {
      id: "name",
      title: "Tên ngày",
      width: "240px",
      render: (exception) => exception.name,
    },
    {
      id: "type",
      title: "Loại ngày",
      width: "150px",
      render: (exception) => dayTypeLabel(exception.dayType),
    },
    {
      id: "date",
      title: "Khoảng ngày",
      width: "190px",
      render: (exception) => formatDateRange(exception),
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "120px",
      render: (exception) => (
        <span className={styles.statusBadge} data-status={exception.status}>
          {slaCatalogStatusLabel(exception.status)}
        </span>
      ),
    },
    {
      id: "description",
      title: "Mô tả",
      width: "240px",
      wrapText: true,
      render: (exception) => plainDescription(exception.description),
    },
    {
      id: "actions",
      title: "Thao tác",
      sticky: "right",
      right: 0,
      width: "64px",
      align: "center",
      render: (exception) => vm.canManageCalendar ? (
        <SlaOverflowActions
          ariaLabel={`Thao tác với ${exception.code}`}
          actions={[{
            key: "edit",
            text: "Chỉnh sửa",
            iconName: "Edit",
            onClick: () => { setSeed(exception); setFormOpen(true); },
          }]}
        />
      ) : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
    },
  ], [vm.canManageCalendar]);

  const visibleColumns = React.useMemo(
    () => isCompactViewport
      ? columns.filter((column) => ["code", "name", "type", "date", "status", "actions"].includes(column.id || ""))
      : columns,
    [columns, isCompactViewport],
  );

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "Tổng ngày dùng chung", value: vm.calendarExceptions.length },
        {
          label: "Ngày nghỉ lễ",
          value: vm.calendarExceptions.filter((item) => item.dayType === "Holiday").length,
          tone: "success",
        },
        {
          label: "Ngày làm bù",
          value: vm.calendarExceptions.filter((item) => item.dayType === "SpecialWorkday").length,
        },
        {
          label: "Đang sử dụng",
          value: vm.calendarExceptions.filter((item) => item.status !== "Archived").length,
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <div className={styles.toolbarSearchField}>
          <SearchBox
            placeholder="Tìm mã, tên hoặc ngày..."
            value={searchText}
            onChange={setSearchText}
          />
        </div>
        <div className={styles.toolbarControlsGroup}>
          <DropdownField
            placeholder="Tất cả loại ngày"
            value={selectedType}
            options={dayTypeOptions}
            onChange={setSelectedType}
          />
          <DropdownField
            placeholder="Tất cả trạng thái"
            value={selectedStatus}
            options={statusOptions}
            onChange={setSelectedStatus}
          />
          {!isMobile && (
            <ActionButton
              iconName="ChevronLeft"
              label="Quay lại lịch chính sách"
              onClick={openCalendars}
              variant="full"
            />
          )}
          {!isMobile && vm.canManageCalendar && (
            <ActionButton
              iconName="Add"
              label="Tạo ngày nghỉ/làm bù"
              onClick={openCreate}
              variant="full"
            />
          )}
        </div>
      </div>

      {!isCompactViewport && (
        <div className={styles.slaDesktopTable}>
          <DataTable
            columns={visibleColumns}
            emptyDescription="Tạo ngày nghỉ hoặc ngày làm bù dùng chung trước khi chọn vào lịch chính sách."
            emptyTitle="Chưa có ngày nghỉ dùng chung"
            items={pagination.paginatedItems}
            scrollMode="page"
          />
        </div>
      )}
      {isCompactViewport && (
        <SlaMobileCardList
          cards={pagination.paginatedItems.map((exception) => ({
            key: String(exception.id),
            title: exception.code || exception.name,
            subtitle: exception.code && exception.code !== exception.name
              ? `${exception.name} · ${formatDateRange(exception)}`
              : formatDateRange(exception),
            status: (
              <SlaStatusDotBadge
                label={slaCatalogStatusLabel(exception.status)}
                tone={getExceptionStatusTone(exception.status)}
              />
            ),
            footerActions: vm.canManageCalendar ? [
              {
                key: "edit",
                label: "Chỉnh sửa",
                iconName: "Edit",
                isPrimary: true,
                onClick: () => { setSeed(exception); setFormOpen(true); },
              },
            ] : undefined,
            fields: [
              { label: "Loại ngày", value: dayTypeLabel(exception.dayType) },
              { label: "Khoảng ngày", value: formatDateRange(exception) },
              { label: "Mô tả", value: plainDescription(exception.description) },
            ],
            item: exception,
          }))}
        />
      )}
      <PaginationControls
        currentPage={pagination.currentPage}
        onPageChange={pagination.setCurrentPage}
        onPageSizeChange={pagination.setPageSize}
        pageSize={pagination.pageSize}
        pageSizeOptions={[10, 20, 50]}
        totalItems={filteredExceptions.length}
        totalPages={pagination.totalPages}
        unit="ngày dùng chung"
      />

      <CalendarExceptionFlow
        onCancel={() => setFormOpen(false)}
        onSave={async (exception) => {
          const saved = await vm.saveCalendarException(exception);
          if (saved) {
            toast.success(exception.id > 0
              ? "Cập nhật ngày nghỉ/ngày làm bù thành công."
              : "Tạo ngày nghỉ/ngày làm bù thành công.");
          } else {
            toast.error(vm.error || "Không thể lưu ngày nghỉ/ngày làm bù.");
          }
          return saved;
        }}
        open={formOpen}
        seed={seed}
      />
    </>
  );
};

export default CalendarExceptionsSection;
