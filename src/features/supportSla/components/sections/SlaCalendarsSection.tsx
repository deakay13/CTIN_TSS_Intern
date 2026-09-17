import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import { ActionButton } from "@core/ui/buttons";
import { SearchBox } from "@core/ui/SearchBox";
import { DropdownField } from "@core/ui/fields";
import type { IDropdownOption } from "@core/models";
import { useToast } from "@core/ui/Toast";
import DataTable, {
  type Column,
} from "@core/ui/table/DataTable";

import type {
  BusinessWeekday,
  IBusinessCalendar,
  IBusinessCalendarHoliday,
} from "../../models/IBusinessCalendar";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { slaCatalogStatusLabel } from "../SlaUiLabels";
import { BusinessCalendarFlow } from "../forms";
import { SlaMetricStrip } from "../layout/SlaMetricStrip";
import { SlaMobileCardList, SlaStatusDotBadge, type SlaStatusDotTone } from "../layout/SlaMobileCardList";
import { SlaOverflowActions } from "../SlaOverflowActions";
import styles from "../../styles/SlaManagementPage.module.scss";

const calendarStatus = (calendar: IBusinessCalendar): string =>
  calendar.status || (calendar.isActive ? "Published" : "Draft");

const getCalendarStatusTone = (status: string): SlaStatusDotTone => {
  if (status === "Published" || status === "Active") return "success";
  if (status === "Draft") return "neutral";
  return "danger";
};

const WEEKDAY_LABELS: Readonly<Record<BusinessWeekday, string>> = {
  Monday: "Thứ Hai",
  Tuesday: "Thứ Ba",
  Wednesday: "Thứ Tư",
  Thursday: "Thứ Năm",
  Friday: "Thứ Sáu",
  Saturday: "Thứ Bảy",
  Sunday: "Chủ Nhật",
};

const minuteToTime = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

const workingPeriodLines = (calendar: IBusinessCalendar): string[] => {
  const byWeekday = new Map<BusinessWeekday, string[]>();
  calendar.workingPeriods
    .slice()
    .sort((left, right) => left.startMinuteOfDay - right.startMinuteOfDay)
    .forEach((period) => {
      const ranges = byWeekday.get(period.weekday) || [];
      ranges.push(`${minuteToTime(period.startMinuteOfDay)}–${minuteToTime(period.endMinuteOfDay)}`);
      byWeekday.set(period.weekday, ranges);
    });
  return Object.keys(WEEKDAY_LABELS).reduce<string[]>((lines, weekday) => {
    const ranges = byWeekday.get(weekday as BusinessWeekday);
    if (ranges?.length) lines.push(`${WEEKDAY_LABELS[weekday as BusinessWeekday]}: ${ranges.join(", ")}`);
    return lines;
  }, []);
};

const formatCalendarDate = (value: string): string => {
  const datePart = value.slice(0, 10);
  const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : value;
};

const exceptionDayLines = (days: readonly IBusinessCalendarHoliday[]): string[] =>
  days
    .slice()
    .sort((left, right) => left.date.localeCompare(right.date))
    .map((day) => {
      const endDate = day.endDate && day.endDate !== day.date
        ? `–${formatCalendarDate(day.endDate)}`
        : "";
      return `${formatCalendarDate(day.date)}${endDate}${day.name ? ` — ${day.name}` : ""}`;
    });

const renderLines = (lines: readonly string[], emptyText: string): React.ReactNode =>
  lines.length ? (
    <div className={styles.cellStack}>
      {lines.map((line, index) => <span key={`${line}-${index}`}>{line}</span>)}
    </div>
  ) : <span>{emptyText}</span>;

export const SlaCalendarsSection: React.FC<{
  vm: SlaAdministrationVM;
}> = ({ vm }) => {
  const isCompactViewport = useIsMobile(1024);
  const isMobile = useIsMobile(768);
  const navigate = useNavigate();
  const toast = useToast();
  const [seed, setSeed] = React.useState<IBusinessCalendar>();
  const [formOpen, setFormOpen] = React.useState(false);
  const [searchText, setSearchText] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");

  const statusOptions = React.useMemo<IDropdownOption[]>(() => [
    { value: "all", label: "Tất cả trạng thái" },
    { value: "Published", label: "Đã phát hành" },
    { value: "Draft", label: "Bản nháp" },
    { value: "Archived", label: "Đã lưu trữ" },
  ], []);

  const openCreate = React.useCallback((): void => {
    setSeed(undefined);
    setFormOpen(true);
  }, []);
  const openExceptionCatalog = React.useCallback((): void => {
    navigate("/sla-policies?section=calendarExceptions");
  }, [navigate]);
  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "sla-calendars:exceptions",
      label: "Danh sách ngày nghỉ",
      iconName: "Calendar",
      onInvoke: openExceptionCatalog,
      ariaLabel: "Mở danh sách ngày nghỉ và ngày làm bù",
    },
    {
      id: "sla-calendars:create",
      label: "Thêm lịch",
      iconName: "Add",
      intent: "primary",
      visible: vm.canManageCalendar,
      onInvoke: openCreate,
      ariaLabel: "Thêm lịch chính sách",
    },
  ], [openCreate, openExceptionCatalog, vm.canManageCalendar]);
  useRegisterMobileActions("sla-calendars", mobileActions);
  const filteredCalendars = React.useMemo(() => {
    const query = searchText.trim().toLowerCase();
    return vm.calendars.filter((calendar) => {
      const matchesStatus = selectedStatus === "all" || calendarStatus(calendar) === selectedStatus;
      const haystack = [
        calendar.code,
        calendar.name,
        calendar.timeZone,
        workingPeriodLines(calendar).join(" "),
        exceptionDayLines(calendar.holidays).join(" "),
        exceptionDayLines(calendar.specialWorkdays || []).join(" "),
      ].join(" ").toLowerCase();
      return matchesStatus && (!query || haystack.indexOf(query) >= 0);
    });
  }, [searchText, selectedStatus, vm.calendars]);

  const columns = React.useMemo<Column<IBusinessCalendar>[]>(() => [
    {
      id: "code",
      title: "Mã lịch chính sách",
      width: "160px",
      sortAccessor: (calendar) => calendar.code,
      render: (calendar) => <strong>{calendar.code || "Chưa cấu hình"}</strong>,
    },
    {
      id: "name",
      title: "Tên lịch chính sách",
      width: "220px",
      render: (calendar) => calendar.name || "Chưa cấu hình",
    },
    {
      id: "timezone",
      title: "Múi giờ",
      width: "170px",
      render: (calendar) => calendar.timeZone,
    },
    {
      id: "periods",
      title: "Khung giờ hoạt động",
      width: "260px",
      wrapText: true,
      render: (calendar) => renderLines(
        workingPeriodLines(calendar),
        "Chưa cấu hình",
      ),
    },
    {
      id: "holidays",
      title: "Ngày nghỉ",
      width: "220px",
      wrapText: true,
      render: (calendar) => renderLines(
        exceptionDayLines(calendar.holidays),
        "Không có",
      ),
    },
    {
      id: "specialWorkdays",
      title: "Ngày làm bù",
      width: "220px",
      wrapText: true,
      render: (calendar) => renderLines(
        exceptionDayLines(calendar.specialWorkdays || []),
        "Không có",
      ),
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "110px",
      render: (calendar) => {
        const status = calendarStatus(calendar);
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
      render: (calendar) => vm.canManageCalendar ? (
        <SlaOverflowActions
          ariaLabel={`Thao tác với ${calendar.code}`}
          actions={[{
            key: "edit",
            text: "Chỉnh sửa",
            iconName: "Edit",
            onClick: () => { setSeed(calendar); setFormOpen(true); },
          }]}
        />
      ) : <span title="Bạn chỉ có quyền xem">Chỉ xem</span>,
    },
  ], [vm.canManageCalendar]);

  const visibleColumns = React.useMemo(
    () => isCompactViewport
      ? columns.filter((column) => ["code", "name", "timezone", "status", "actions"].includes(column.id || ""))
      : columns,
    [columns, isCompactViewport],
  );

  return (
    <>
      <SlaMetricStrip metrics={[
        { label: "Tổng lịch chính sách", value: vm.calendars.length },
        {
          label: "Đã phát hành",
          value: vm.calendars.filter((item) => calendarStatus(item) === "Published").length,
          tone: "success",
        },
        {
          label: "Bản nháp",
          value: vm.calendars.filter((item) => calendarStatus(item) === "Draft").length,
        },
        {
          label: "Ngày nghỉ cấu hình",
          value: vm.calendars.reduce(
            (total, item) => total + item.holidays.length,
            0,
          ),
        },
      ]} />
      <div className={styles.sectionToolbar}>
        <div className={styles.toolbarSearchField}>
          <SearchBox
            placeholder="Tìm kiếm lịch chính sách..."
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
          {!isMobile && (
            <ActionButton
              iconName="Calendar"
              label="Danh sách ngày nghỉ"
              onClick={openExceptionCatalog}
              variant="full"
            />
          )}
          {!isMobile && vm.canManageCalendar && (
            <ActionButton
              iconName="Add"
              label="Thêm lịch chính sách"
              onClick={openCreate}
              variant="full"
            />
          )}
        </div>
      </div>

      {!isCompactViewport && <div className={styles.slaDesktopTable}>
        <DataTable
          columns={visibleColumns}
          emptyDescription="Tạo lịch chính sách trước khi phát hành chính sách SLA theo khung giờ nghiệp vụ."
          emptyTitle="Chưa có lịch chính sách"
          items={[...filteredCalendars]}
          scrollMode="page"
        />
      </div>}
      {isCompactViewport && <SlaMobileCardList
        cards={filteredCalendars.map((calendar) => {
          const status = calendarStatus(calendar);
          const hasDifferentName = Boolean(calendar.name && calendar.name.trim() !== (calendar.code || "").trim());
          return {
            key: String(calendar.id),
            title: calendar.code || "Chưa cấu hình",
            subtitle: hasDifferentName ? calendar.name : undefined,
            status: (
              <SlaStatusDotBadge
                label={slaCatalogStatusLabel(status)}
                tone={getCalendarStatusTone(status)}
              />
            ),
            footerActions: vm.canManageCalendar ? [
              {
                key: "edit",
                label: "Chỉnh sửa",
                iconName: "Edit",
                isPrimary: true,
                onClick: () => { setSeed(calendar); setFormOpen(true); },
              },
            ] : undefined,
            fields: [
              { label: "Múi giờ", value: calendar.timeZone },
              { label: "Khung giờ hoạt động", value: renderLines(workingPeriodLines(calendar), "Chưa cấu hình") },
              { label: "Ngày nghỉ", value: renderLines(exceptionDayLines(calendar.holidays), "Không có") },
              { label: "Ngày làm bù", value: renderLines(exceptionDayLines(calendar.specialWorkdays || []), "Không có") },
            ],
            item: calendar,
          };
        })}
      />}

      <BusinessCalendarFlow
        onCancel={() => setFormOpen(false)}
        onSave={async (calendar) => {
          const saved = await vm.saveCalendar(calendar);
          if (saved) toast.success(calendar.id > 0
            ? "Cập nhật lịch chính sách thành công."
            : "Tạo lịch chính sách thành công.");
          else toast.error(vm.error || "Không thể lưu lịch chính sách. Kiểm tra mã lịch, múi giờ và khung giờ hoạt động.");
          return saved;
        }}
        open={formOpen}
        exceptions={vm.calendarExceptions}
        seed={seed}
      />
    </>
  );
};

export default SlaCalendarsSection;
