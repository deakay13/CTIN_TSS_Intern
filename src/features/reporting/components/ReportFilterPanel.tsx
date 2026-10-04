import {
  DefaultButton,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  Shimmer,
  ShimmerElementType,
  ActionButton,
} from "@fluentui/react";
import * as React from "react";

import { DateField, MultiSelectDropdown, SidePanel } from "../../../core/ui";
import type { IReportDimensionOption } from "../domain/models/ReportFilterOptions";
import type { IReportDateRange, IReportFilter } from "../domain/models/ReportQuery";
import type { IReportDashboardVM } from "../viewmodels/useReportDashboardVM";

import styles from "../styles/ReportDashboardPage.module.scss";
import { detectActivePreset, getCustomPeriodLabel, type ReportQuickPresetKey } from "../helpers/reportDatePresets";

export interface IReportFilterPanelProps {
  readonly appliedPresetKey?: ReportQuickPresetKey;
  readonly vm: IReportDashboardVM;
  readonly isOpen: boolean;
  readonly onDismiss: () => void;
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

const parseFormattedDateToCalendarDate = (value: string): Date | undefined => {
  if (!value) return undefined;
  const parts = value.split("/");
  if (parts.length !== 3) return undefined;
  const day = Number(parts[0]);
  const month = Number(parts[1]);
  const year = Number(parts[2]);
  if (day && month && year && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
    const date = new Date(year, month - 1, day);
    if (date.getDate() === day && date.getMonth() === month - 1 && date.getFullYear() === year) {
      return date;
    }
  }
  return undefined;
};

const queryInstantToCalendarDate = (value: string, isExclusiveEnd = false): Date | undefined => {
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return undefined;
  const localParts = new Date(instant + UTC_PLUS_SEVEN_MS);
  const isExactMidnight = localParts.getUTCHours() === 0 && localParts.getUTCMinutes() === 0 && localParts.getUTCSeconds() === 0;
  const day = (isExclusiveEnd && isExactMidnight)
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

const uniqueFilterKeys = (keys: readonly string[]): string[] =>
  Array.from(new Set(keys));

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
    {options.length === 0 && disabled && !error ? (
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ color: "#1e293b", fontSize: 14, fontWeight: 600, lineHeight: "20px" }}>{label}</span>
        <Shimmer shimmerElements={[{ type: ShimmerElementType.line, height: 42, width: "100%" }]} />
      </div>
    ) : (
      <MultiSelectDropdown
        disabled={disabled}
        error={error ? "Không thể cập nhật danh mục này." : undefined}
        label={label}
        multiple
        onChange={(val) => {
          const keys = Array.isArray(val) ? val : (val ? [val] : []);
          onChange(field, uniqueFilterKeys(keys));
        }}
        options={options.map(({ key, label: optLabel }) => ({ value: key, label: optLabel }))}
        placeholder="Tất cả"
        showSelectAll
        selectAllText="Chọn tất cả"
        value={uniqueFilterKeys(selectedKeys)}
      />
    )}
  </div>
);

export type QuickDatePresetKey = "thisMonth" | "lastMonth" | "thisQuarter" | "thisYear" | "last30Days";

interface IQuickPresetOption {
  readonly key: QuickDatePresetKey;
  readonly label: string;
  getRange(): IReportDateRange;
}

const getCurrentHcmDate = (): {
  readonly now: Date;
  readonly year: number;
  readonly month: number;
  readonly day: number;
} => {
  const now = new Date();
  const localNow = new Date(now.getTime() + UTC_PLUS_SEVEN_MS);
  return {
    now,
    year: localNow.getUTCFullYear(),
    month: localNow.getUTCMonth(),
    day: localNow.getUTCDate(),
  };
};

const hcmDayStart = (year: number, month: number, day = 1): Date =>
  new Date(Date.UTC(year, month, day) - UTC_PLUS_SEVEN_MS);

const getQuickPresets = (): readonly IQuickPresetOption[] => {
  const timeZone: IReportDateRange["timeZone"] = "Asia/Ho_Chi_Minh";

  return [
    {
      key: "thisMonth",
      label: "Tháng này",
      getRange: () => {
        const { now, year, month } = getCurrentHcmDate();
        return {
          fromInclusive: hcmDayStart(year, month).toISOString(),
          toExclusive: now.toISOString(),
          timeZone,
        };
      },
    },
    {
      key: "lastMonth",
      label: "Tháng trước",
      getRange: () => {
        const { year, month } = getCurrentHcmDate();
        return {
          fromInclusive: hcmDayStart(year, month - 1).toISOString(),
          toExclusive: hcmDayStart(year, month).toISOString(),
          timeZone,
        };
      },
    },
    {
      key: "thisQuarter",
      label: "Quý này",
      getRange: () => {
        const { now, year, month } = getCurrentHcmDate();
        const quarterStartMonth = Math.floor(month / 3) * 3;
        return {
          fromInclusive: hcmDayStart(year, quarterStartMonth).toISOString(),
          toExclusive: now.toISOString(),
          timeZone,
        };
      },
    },
    {
      key: "thisYear",
      label: "Từ đầu năm",
      getRange: () => {
        const { now, year } = getCurrentHcmDate();
        return {
          fromInclusive: hcmDayStart(year, 0).toISOString(),
          toExclusive: now.toISOString(),
          timeZone,
        };
      },
    },
    {
      key: "last30Days",
      label: "30 ngày qua",
      getRange: () => {
        const { now, year, month, day } = getCurrentHcmDate();
        const currentDayStartLocal = new Date(Date.UTC(year, month, day));
        const firstIncludedDayStartLocal = new Date(currentDayStartLocal.getTime());
        firstIncludedDayStartLocal.setUTCDate(firstIncludedDayStartLocal.getUTCDate() - 29);
        return {
          fromInclusive: new Date(firstIncludedDayStartLocal.getTime() - UTC_PLUS_SEVEN_MS).toISOString(),
          toExclusive: now.toISOString(),
          timeZone,
        };
      },
    },
  ];
};

export const ReportFilterPanel: React.FC<IReportFilterPanelProps> = ({ vm, isOpen, onDismiss, appliedPresetKey }) => {
  const [isAdvancedExpanded, setIsAdvancedExpanded] = React.useState<boolean>(false);
  const [selectedPreset, setSelectedPreset] = React.useState<{ key: QuickDatePresetKey; range: IReportDateRange }>();

  const filter = vm.draftQuery.filter;
  const dateRange = vm.draftQuery.dateRange;
  const detectedPreset = appliedPresetKey &&
    dateRange.fromInclusive === vm.displayedQuery.dateRange.fromInclusive &&
    dateRange.toExclusive === vm.displayedQuery.dateRange.toExclusive
    ? appliedPresetKey : detectActivePreset(dateRange);
  const activePresetKey = selectedPreset &&
    selectedPreset.range.fromInclusive === dateRange.fromInclusive &&
    selectedPreset.range.toExclusive === dateRange.toExclusive
    ? selectedPreset.key
    : detectedPreset !== "custom" ? detectedPreset
      : getCustomPeriodLabel(dateRange) === "30 ngày gần nhất" ? "last30Days"
        : dateRange.fromInclusive === hcmDayStart(getCurrentHcmDate().year, 0).toISOString() &&
          queryInstantToCalendarDate(dateRange.toExclusive)?.getTime() === queryInstantToCalendarDate(new Date().toISOString())?.getTime()
          ? "thisYear" : null;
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

  const advancedFilterCount =
    filter.regionKeys.length +
    filter.teamKeys.length +
    filter.assigneeEmails.length +
    filter.ticketTypeKeys.length +
    filter.severityKeys.length +
    filter.statusKeys.length +
    filter.slaStatusKeys.length;

  const updateFilter = (field: keyof IReportFilter, keys: readonly string[]): void => {

    vm.updateDraftFilter({ ...filter, [field]: keys });
  };

  const updateDate = (field: "fromInclusive" | "toExclusive", date: Date | null | undefined): void => {
    if (!date) return;
    setSelectedPreset(undefined);
    const isExclusiveEnd = field === "toExclusive";
    const instantConverted = calendarDateToQueryInstant(date, isExclusiveEnd);

    vm.updateDraftDateRange({
      ...dateRange,
      [field]: instantConverted,
    });
  };

  const applyPreset = (preset: IQuickPresetOption): void => {
    const range = preset.getRange();
    setSelectedPreset({ key: preset.key, range });
    vm.updateDraftDateRange(range);
  };

  const handleReset = (): void => {
    applyPreset(getQuickPresets().find((preset) => preset.key === "thisMonth")!);
    vm.updateDraftFilter({
      customerCodes: [],
      projectCodes: [],
      regionKeys: [],
      teamKeys: [],
      assigneeEmails: [],
      ticketTypeKeys: [],
      severityKeys: [],
      statusKeys: [],
      slaStatusKeys: [],
    });
  };

  const removeFilterItem = (field: keyof IReportFilter, keyToRemove: string): void => {
    const currentKeys = filter[field] as readonly string[];
    const updated = currentKeys.filter((key) => key !== keyToRemove);
    updateFilter(field, updated);
  };

  // Build active chips list for UI feedback
  const getActiveChips = (): readonly { field: keyof IReportFilter; key: string; label: string }[] => {
    const chips: { field: keyof IReportFilter; key: string; label: string }[] = [];
    const mapKeysToLabels = (field: keyof IReportFilter, keys: readonly string[], options: readonly IReportDimensionOption[] | undefined): void => {
      const optionMap = new Map((options || []).map((opt) => [opt.key, opt.label]));
      uniqueFilterKeys(keys).forEach((key) => {
        chips.push({ field, key, label: optionMap.get(key) || key });
      });
    };

    mapKeysToLabels("customerCodes", filter.customerCodes, optionSnapshot?.customers);
    mapKeysToLabels("projectCodes", filter.projectCodes, optionSnapshot?.projects);
    mapKeysToLabels("regionKeys", filter.regionKeys, optionSnapshot?.regions);
    mapKeysToLabels("teamKeys", filter.teamKeys, optionSnapshot?.teams);
    mapKeysToLabels("assigneeEmails", filter.assigneeEmails, optionSnapshot?.assignees);
    mapKeysToLabels("ticketTypeKeys", filter.ticketTypeKeys, optionSnapshot?.ticketTypes);
    mapKeysToLabels("severityKeys", filter.severityKeys, optionSnapshot?.severities);
    mapKeysToLabels("statusKeys", filter.statusKeys, optionSnapshot?.statuses);
    mapKeysToLabels("slaStatusKeys", filter.slaStatusKeys, optionSnapshot?.slaStatuses);

    return chips;
  };

  const activeChips = getActiveChips();
  const presets = getQuickPresets();
  const activePresetLabel = presets.find((p) => p.key === activePresetKey)?.label || "Tùy chỉnh";
  const fromLabel = formatCalendarDate(queryInstantToCalendarDate(dateRange.fromInclusive, false));
  const toLabel = formatCalendarDate(queryInstantToCalendarDate(dateRange.toExclusive, true));

  return (
    <SidePanel
      allowFullscreen
      headerIcon="Filter"
      isOpen={isOpen}
      onClose={onDismiss}
      title="Bộ lọc báo cáo"
      width="wide"
      footer={isOpen ? (
          <div className={styles.filterPanelFooter}>
            <DefaultButton
              className={styles.clearFilterPanelAction}
              disabled={activeChips.length === 0 && activePresetKey === "thisMonth"}
              iconProps={{ iconName: "ClearFilter" }}
              onClick={handleReset}
              text="Xóa bộ lọc"
            />
            <PrimaryButton
              className={styles.applyAction}
              disabled={!rangeIsValid || !optionSnapshot || vm.isApplying}
              iconProps={{ iconName: "Filter" }}
              onClick={() => {
                void vm.apply();
                onDismiss();
              }}
              text={vm.isApplying ? "Đang áp dụng..." : "Áp dụng"}
            />
          </div>
        ) : undefined}
      >
        <div
          aria-describedby={dateRangeError ? "report-filter-time-error" : undefined}
          className={styles.filterPanelContent}
          data-layout="report-filter-panel"
          role="region"
        >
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
                  iconProps={{ iconName: "Refresh" }}
                  onClick={() => {
                    if (!vm.isLoadingOptions) void vm.retryOptions();
                  }}
                  text={vm.isLoadingOptions ? "Đang tải lại..." : "Tải lại danh mục"}
                />
              )}
              className={styles.errorMessageBar}
              isMultiline={false}
              messageBarType={optionSnapshot ? MessageBarType.warning : MessageBarType.error}
              role={vm.isLoadingOptions ? "status" : "alert"}
            >
              Không thể cập nhật đầy đủ danh mục bộ lọc. Bạn có thể tải lại danh mục và thử lại.
            </MessageBar>
          )}

          {/* Quick Date Presets Bar - Hàng riêng độc lập */}
          <div className={styles.quickPresetsBar} role="group" aria-label="Chọn nhanh khoảng thời gian">
            {presets.map((preset) => {
              const isActive = activePresetKey === preset.key;
              return (
                <button
                  key={preset.key}
                  type="button"
                  className={`${styles.presetChip} ${isActive ? styles.activePreset : ""}`}
                  aria-pressed={isActive}
                  onClick={() => applyPreset(preset)}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {/* Primary Filters Grid - 4 Cột gióng hàng tuyệt đối */}
          <div
            aria-describedby={dateRangeError ? "report-filter-time-error" : undefined}
            className={styles.filterGrid}
            data-filter-group="time"
          >
            <DateField
              label="Từ ngày"
              value={formatCalendarDate(queryInstantToCalendarDate(dateRange.fromInclusive, false))}
              onChange={(valStr: string) => {
                const parsed = parseFormattedDateToCalendarDate(valStr);
                if (parsed) updateDate("fromInclusive", parsed);
              }}
            />
            <DateField
              label="Đến ngày"
              value={formatCalendarDate(queryInstantToCalendarDate(dateRange.toExclusive, true))}
              onChange={(valStr: string) => {
                const parsed = parseFormattedDateToCalendarDate(valStr);
                if (parsed) updateDate("toExclusive", parsed);
              }}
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

          {/* Collapsible Advanced Filters Section */}
          <div className={styles.advancedFilterContainer}>
            <div
              id="advanced-filter-grid"
              className={`${styles.advancedSection} ${isAdvancedExpanded ? styles.expanded : styles.collapsed}`}
              aria-hidden={!isAdvancedExpanded}
            >
              <div className={styles.filterPanelContent}>
                <div className={styles.filterGrid}>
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
                  label="Người hỗ trợ"
                  onChange={updateFilter}
                  options={assignees}
                  selectedKeys={filter.assigneeEmails}
                />
              </div>
              <div className={styles.filterGrid}>
                <ReportDimensionDropdown
                  disabled={!optionSnapshot || !!vm.optionErrors.ticketTypes}
                  error={vm.optionErrors.ticketTypes}
                  field="ticketTypeKeys"
                  group="ticketType"
                  label="Loại ticket"
                  onChange={updateFilter}
                  options={optionSnapshot?.ticketTypes || []}
                  selectedKeys={filter.ticketTypeKeys}
                />
                <ReportDimensionDropdown
                  disabled={!optionSnapshot || !!vm.optionErrors.severities}
                  error={vm.optionErrors.severities}
                  field="severityKeys"
                  group="severity"
                  label="Độ nghiêm trọng"
                  onChange={updateFilter}
                  options={optionSnapshot?.severities || []}
                  selectedKeys={filter.severityKeys}
                />
                <ReportDimensionDropdown
                  disabled={!optionSnapshot || !!vm.optionErrors.statuses}
                  error={vm.optionErrors.statuses}
                  field="statusKeys"
                  group="status"
                  label="Trạng thái xử lý"
                  onChange={updateFilter}
                  options={optionSnapshot?.statuses || []}
                  selectedKeys={filter.statusKeys}
                />
                <ReportDimensionDropdown
                  disabled={!optionSnapshot || !!vm.optionErrors.slaStatuses}
                  error={vm.optionErrors.slaStatuses}
                  field="slaStatusKeys"
                  group="slaStatus"
                  label="Trạng thái SLA"
                  onChange={updateFilter}
                    options={optionSnapshot?.slaStatuses || []}
                    selectedKeys={filter.slaStatusKeys}
                  />
                </div>
              </div>
            </div>

            <ActionButton
              className={`${styles.advancedToggleButton} ${isAdvancedExpanded ? styles.expanded : ""}`}
              aria-controls="advanced-filter-grid"
              aria-expanded={isAdvancedExpanded}
              iconProps={{ iconName: "ChevronDown" }}
              onClick={() => setIsAdvancedExpanded(!isAdvancedExpanded)}
            >
              Bộ lọc nâng cao
              {advancedFilterCount > 0 && (
                <span className={styles.advancedBadge}>{advancedFilterCount}</span>
              )}
            </ActionButton>
          </div>

          {/* Active Filter Chips Bar */}
          {activeChips.length > 0 && (
            <div className={styles.activeChipsBar} aria-label="Đang lọc theo">
              <span className={styles.activeChipLabel}>Đang chọn ({activeChips.length}):</span>
              {activeChips.map((chip) => (
                <span key={`${chip.field}-${chip.key}`} className={styles.activeChip}>
                  {chip.label}
                  <button
                    type="button"
                    aria-label={`Xóa tiêu chí ${chip.label}`}
                    onClick={() => removeFilterItem(chip.field, chip.key)}
                  >
                    &times;
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
    </SidePanel>
  );
};

export default ReportFilterPanel;
