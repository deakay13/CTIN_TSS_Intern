import {
  DatePicker,
  DayOfWeek,
  DefaultButton,
  Dropdown,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  type IDatePickerStrings,
  type IDropdownOption,
} from "@fluentui/react";
import * as React from "react";

import type { IReportDimensionOption } from "../domain/models/ReportFilterOptions";
import type { IReportDateRange, IReportFilter } from "../domain/models/ReportQuery";
import type { IReportDashboardVM } from "../viewmodels/useReportDashboardVM";

import styles from "../pages/ReportDashboardPage.module.scss";

export interface IReportFilterPanelProps {
  readonly vm: IReportDashboardVM;
}

interface IReportDimensionDropdownProps {
  readonly disabled: boolean;
  readonly error?: string;
  readonly field: keyof IReportFilter;
  readonly group: string;
  readonly label: string;
  readonly options: readonly IReportDimensionOption[];
  readonly selectedKeys: readonly string[];
  onChange(field: keyof IReportFilter, keys: readonly string[]): void;
}

const UTC_PLUS_SEVEN_MS = 7 * 60 * 60 * 1000;

const isSameCalendarDate = (left: Date, right: Date): boolean =>
  left.getUTCFullYear() === right.getUTCFullYear() &&
  left.getUTCMonth() === right.getUTCMonth() &&
  left.getUTCDate() === right.getUTCDate();

const DATE_PICKER_STRINGS: IDatePickerStrings = {
  months: [
    "Tháng Một", "Tháng Hai", "Tháng Ba", "Tháng Tư", "Tháng Năm", "Tháng Sáu",
    "Tháng Bảy", "Tháng Tám", "Tháng Chín", "Tháng Mười", "Tháng Mười Một", "Tháng Mười Hai",
  ],
  shortMonths: ["Thg 1", "Thg 2", "Thg 3", "Thg 4", "Thg 5", "Thg 6", "Thg 7", "Thg 8", "Thg 9", "Thg 10", "Thg 11", "Thg 12"],
  days: ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"],
  shortDays: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
  goToToday: "Hôm nay",
  prevMonthAriaLabel: "Tháng trước",
  nextMonthAriaLabel: "Tháng sau",
  prevYearAriaLabel: "Năm trước",
  nextYearAriaLabel: "Năm sau",
  closeButtonAriaLabel: "Đóng",
  isRequiredErrorMessage: "Vui lòng chọn ngày.",
  invalidInputErrorMessage: "Ngày không hợp lệ.",
};

const toDropdownOptions = (
  options: readonly IReportDimensionOption[],
): IDropdownOption[] => options.map(({ key, label }) => ({ key, text: label }));

const toggleSelectedKey = (
  selectedKeys: readonly string[],
  option: IDropdownOption,
): readonly string[] => {
  const key = String(option.key);
  if (option.selected === false) return selectedKeys.filter((selectedKey) => selectedKey !== key);
  return selectedKeys.indexOf(key) >= 0 ? selectedKeys : selectedKeys.concat(key);
};

const queryInstantToCalendarDate = (value: string, isExclusiveEnd = false): Date | undefined => {
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return undefined;
  const localParts = new Date(instant + UTC_PLUS_SEVEN_MS);
  const isExactMidnight = localParts.getUTCHours() === 0 && localParts.getUTCMinutes() === 0 && localParts.getUTCSeconds() === 0;
  const currentLocalDate = new Date(Date.now() + UTC_PLUS_SEVEN_MS);
  const isCurrentLocalDay = isSameCalendarDate(localParts, currentLocalDate);
  const day = (isExclusiveEnd && isExactMidnight && !isCurrentLocalDay)
    ? localParts.getUTCDate() - 1
    : localParts.getUTCDate();
  return new Date(
    localParts.getUTCFullYear(),
    localParts.getUTCMonth(),
    day,
  );
};

const calendarDateToQueryInstant = (date: Date, isExclusiveEnd = false): string => {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = isExclusiveEnd ? date.getDate() + 1 : date.getDate();
  const endOfDayInstant = Date.UTC(year, month, day) - UTC_PLUS_SEVEN_MS;
  const nowInstant = Date.now();
  const finalInstant = isExclusiveEnd ? Math.min(endOfDayInstant, nowInstant) : endOfDayInstant;
  return new Date(finalInstant).toISOString();
};

const formatCalendarDate = (date?: Date): string => {
  if (!date) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
};

const getDateRangeError = (dateRange: IReportDateRange): string | undefined => {
  const from = Date.parse(dateRange.fromInclusive);
  const to = Date.parse(dateRange.toExclusive);
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    return "Vui lòng chọn đầy đủ ngày bắt đầu và ngày kết thúc hợp lệ.";
  }
  if (from >= to) return "Ngày bắt đầu phải trước ngày kết thúc.";
  return undefined;
};

const hasErrors = (errors: Readonly<Record<string, string | undefined>>): boolean =>
  Object.keys(errors).some((key) => !!errors[key]);

export const ReportDimensionDropdown: React.FC<IReportDimensionDropdownProps> = ({
  disabled,
  error,
  field,
  group,
  label,
  options,
  selectedKeys,
  onChange,
}) => (
  <div className={styles.filterGroup} data-filter-group={group}>
    <Dropdown
      disabled={disabled}
      errorMessage={error ? "Không thể cập nhật danh mục này." : undefined}
      label={label}
      multiSelect
      onChange={(_event, option) => {
        if (option) onChange(field, toggleSelectedKey(selectedKeys, option));
      }}
      options={toDropdownOptions(options)}
      placeholder="Tất cả"
      selectedKeys={Array.from(selectedKeys)}
    />
  </div>
);

export const ReportFilterPanel: React.FC<IReportFilterPanelProps> = ({ vm }) => {
  const filter = vm.draftQuery.filter;
  const dateRange = vm.draftQuery.dateRange;
  const optionSnapshot = vm.options;
  const optionLoadFailed = hasErrors(vm.optionErrors);
  const dateRangeError = getDateRangeError(dateRange);
  const rangeIsValid = !dateRangeError;
  const selectedCustomerIds = new Set((optionSnapshot?.customers || [])
    .filter((customer) => filter.customerCodes.indexOf(customer.key) >= 0)
    .map((customer) => customer.id));
  const selectedTeamIds = new Set((optionSnapshot?.teams || [])
    .filter((team) => filter.teamKeys.indexOf(team.key) >= 0)
    .map((team) => team.id));
  const projects = filter.customerCodes.length > 0
    ? (optionSnapshot?.projects || []).filter((project) => selectedCustomerIds.has(project.customerId))
    : (optionSnapshot?.projects || []);
  const assignees = filter.teamKeys.length > 0
    ? (optionSnapshot?.assignees || []).filter((assignee) =>
      assignee.teamIds.some((teamId) => selectedTeamIds.has(teamId)))
    : (optionSnapshot?.assignees || []);

  const updateFilter = (field: keyof IReportFilter, keys: readonly string[]): void => {
    // eslint-disable-next-line no-console
    console.log("[TSS_REPORT_FILTER_PANEL_DEBUG] Filter Field Updated:", JSON.stringify({ field, keys }, null, 2));
    vm.updateDraftFilter({ ...filter, [field]: keys });
  };
  const updateDate = (field: "fromInclusive" | "toExclusive", date: Date | null | undefined): void => {
    if (!date) return;
    const isExclusiveEnd = field === "toExclusive";
    const instantConverted = calendarDateToQueryInstant(date, isExclusiveEnd);
    // eslint-disable-next-line no-console
    console.log("[TSS_REPORT_FILTER_PANEL_DEBUG] Date Range Updated:", JSON.stringify({
      field,
      pickedDate: date.toISOString(),
      formattedCalendar: formatCalendarDate(date),
      instantConverted,
    }, null, 2));
    vm.updateDraftDateRange({
      ...dateRange,
      [field]: instantConverted,
    });
  };

  return (
    <section
      aria-labelledby="report-filter-title"
      className={styles.filterPanel}
      data-layout="report-filter-panel"
      role="region"
    >
      <h2 className={styles.sectionTitle} id="report-filter-title">Bộ lọc báo cáo</h2>

      {!optionSnapshot && !optionLoadFailed && (
        <MessageBar messageBarType={MessageBarType.info} role="status">
          Đang tải danh mục bộ lọc...
        </MessageBar>
      )}

      {optionLoadFailed && (
        <MessageBar
          actions={(
            <DefaultButton
              className={styles.retryAction}
              disabled={vm.isLoadingOptions}
              onClick={() => {
                if (!vm.isLoadingOptions) void vm.retryOptions();
              }}
              text={vm.isLoadingOptions ? "Đang tải lại..." : "Tải lại danh mục"}
            />
          )}
          messageBarType={optionSnapshot ? MessageBarType.warning : MessageBarType.error}
          role={vm.isLoadingOptions ? "status" : "alert"}
        >
          Không thể cập nhật đầy đủ danh mục bộ lọc. Bạn có thể tải lại danh mục và thử lại.
        </MessageBar>
      )}

      <div className={styles.filterGrid}>
        <fieldset
          aria-describedby={dateRangeError ? "report-filter-time-error" : undefined}
          className={`${styles.filterGroup} ${styles.timeFilterGroup}`}
          data-filter-group="time"
        >
          <legend className={styles.filterLegend}>Thời gian</legend>
          <div className={styles.dateRange}>
            <DatePicker
              firstDayOfWeek={DayOfWeek.Monday}
              formatDate={formatCalendarDate}
              label="Từ ngày"
              onSelectDate={(date) => updateDate("fromInclusive", date)}
              pickerAriaLabel="Chọn ngày bắt đầu"
              placeholder="dd/mm/yyyy"
              strings={DATE_PICKER_STRINGS}
              value={queryInstantToCalendarDate(dateRange.fromInclusive, false)}
            />
            <DatePicker
              firstDayOfWeek={DayOfWeek.Monday}
              formatDate={formatCalendarDate}
              label="Đến ngày"
              onSelectDate={(date) => updateDate("toExclusive", date)}
              pickerAriaLabel="Chọn ngày kết thúc"
              placeholder="dd/mm/yyyy"
              strings={DATE_PICKER_STRINGS}
              value={queryInstantToCalendarDate(dateRange.toExclusive, true)}
            />
          </div>
          {dateRangeError && (
            <MessageBar
              id="report-filter-time-error"
              messageBarType={MessageBarType.error}
              role="alert"
            >
              {dateRangeError}
            </MessageBar>
          )}
        </fieldset>

        <ReportDimensionDropdown
          disabled={!optionSnapshot || !!vm.optionErrors.regions}
          error={vm.optionErrors.regions}
          field="regionKeys"
          group="region"
          label="Khu vực"
          onChange={updateFilter}
          options={optionSnapshot?.regions || []}
          selectedKeys={filter.regionKeys}
        />
        <ReportDimensionDropdown
          disabled={!optionSnapshot || !!vm.optionErrors.customers}
          error={vm.optionErrors.customers}
          field="customerCodes"
          group="customer"
          label="Khách hàng"
          onChange={updateFilter}
          options={optionSnapshot?.customers || []}
          selectedKeys={filter.customerCodes}
        />
        <ReportDimensionDropdown
          disabled={!optionSnapshot || !!vm.optionErrors.projects}
          error={vm.optionErrors.projects}
          field="projectCodes"
          group="project"
          label="Dự án"
          onChange={updateFilter}
          options={projects}
          selectedKeys={filter.projectCodes}
        />
        <ReportDimensionDropdown
          disabled={!optionSnapshot || !!vm.optionErrors.teams}
          error={vm.optionErrors.teams}
          field="teamKeys"
          group="team"
          label="Nhóm hỗ trợ"
          onChange={updateFilter}
          options={optionSnapshot?.teams || []}
          selectedKeys={filter.teamKeys}
        />
        <ReportDimensionDropdown
          disabled={!optionSnapshot || !!vm.optionErrors.assignees}
          error={vm.optionErrors.assignees}
          field="assigneeEmails"
          group="assignee"
          label="Nhân sự phụ trách"
          onChange={updateFilter}
          options={assignees}
          selectedKeys={filter.assigneeEmails}
        />
        <ReportDimensionDropdown
          disabled={!optionSnapshot || !!vm.optionErrors.ticketTypes}
          error={vm.optionErrors.ticketTypes}
          field="ticketTypeKeys"
          group="ticket-type"
          label="Loại phiếu"
          onChange={updateFilter}
          options={optionSnapshot?.ticketTypes || []}
          selectedKeys={filter.ticketTypeKeys}
        />
        <ReportDimensionDropdown
          disabled={!optionSnapshot || !!vm.optionErrors.severities}
          error={vm.optionErrors.severities}
          field="severityKeys"
          group="severity"
          label="Mức độ nghiêm trọng"
          onChange={updateFilter}
          options={optionSnapshot?.severities || []}
          selectedKeys={filter.severityKeys}
        />
        <ReportDimensionDropdown
          disabled={!optionSnapshot || !!vm.optionErrors.statuses}
          error={vm.optionErrors.statuses}
          field="statusKeys"
          group="status"
          label="Trạng thái"
          onChange={updateFilter}
          options={optionSnapshot?.statuses || []}
          selectedKeys={filter.statusKeys}
        />
        <ReportDimensionDropdown
          disabled={!optionSnapshot || !!vm.optionErrors.slaStatuses}
          error={vm.optionErrors.slaStatuses}
          field="slaStatusKeys"
          group="sla-status"
          label="Trạng thái SLA"
          onChange={updateFilter}
          options={optionSnapshot?.slaStatuses || []}
          selectedKeys={filter.slaStatusKeys}
        />
      </div>

      <div aria-live="polite" className={styles.filterActions}>
        <PrimaryButton
          className={styles.applyAction}
          disabled={!rangeIsValid || !optionSnapshot || vm.isApplying}
          iconProps={{ iconName: "Filter" }}
          onClick={() => { void vm.apply(); }}
          text={vm.isApplying ? "Đang áp dụng..." : "Áp dụng"}
        />
      </div>
    </section>
  );
};

export default ReportFilterPanel;
