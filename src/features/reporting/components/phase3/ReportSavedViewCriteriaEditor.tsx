import { DefaultButton, Dropdown, Label, MessageBar, MessageBarType, Stack, Text } from "@fluentui/react";
import * as React from "react";

import { DateField, MultiSelectDropdown } from "@core";

import type { IReportDimensionOption, IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportDateRange, IReportFilter, IReportQuery } from "../../domain/models/ReportQuery";
import styles from "../../styles/ReportPhase3.module.scss";

export interface IReportSavedViewCriteriaEditorProps {
  readonly query: IReportQuery;
  readonly options?: IReportFilterOptionSnapshot;
  readonly disabled?: boolean;
  onChange(updatedQuery: IReportQuery): void;
}

const UTC_PLUS_SEVEN_MS = 7 * 60 * 60 * 1000;

const queryInstantToCalendarDate = (value?: string, isExclusiveEnd = false): Date | undefined => {
  if (!value) return undefined;
  const instant = Date.parse(value);
  if (!Number.isFinite(instant)) return undefined;
  const localParts = new Date(instant + UTC_PLUS_SEVEN_MS);
  const isExactMidnight = localParts.getUTCHours() === 0 && localParts.getUTCMinutes() === 0 && localParts.getUTCSeconds() === 0;
  const day = isExclusiveEnd && isExactMidnight ? localParts.getUTCDate() - 1 : localParts.getUTCDate();
  return new Date(localParts.getUTCFullYear(), localParts.getUTCMonth(), day);
};

const calendarDateToQueryInstant = (date: Date, isExclusiveEnd = false): string => {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = isExclusiveEnd ? date.getDate() + 1 : date.getDate();
  const endOfDayInstant = Date.UTC(year, month, day) - UTC_PLUS_SEVEN_MS;
  return new Date(endOfDayInstant).toISOString();
};

const getCurrentHcmDate = (): { readonly now: Date; readonly year: number; readonly month: number; readonly day: number } => {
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

const parseFormattedDateToCalendarDate = (value: string): Date | undefined => {
  if (!value) return undefined;
  const parts = value.split("/");
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    if (!Number.isNaN(day) && !Number.isNaN(month) && !Number.isNaN(year)) {
      return new Date(year, month, day);
    }
  }
  return undefined;
};

const formatCalendarDate = (date?: Date): string => {
  if (!date) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
};

export type QuickDatePresetKey = "thisMonth" | "lastMonth" | "thisQuarter" | "thisYear" | "last30Days" | "all" | "custom";

interface IQuickPresetOption {
  readonly key: QuickDatePresetKey;
  readonly label: string;
  getRange(): IReportDateRange | undefined;
}

const getQuickPresets = (): readonly IQuickPresetOption[] => {
  const timeZone: IReportDateRange["timeZone"] = "Asia/Ho_Chi_Minh";
  return [
    {
      key: "thisMonth",
      label: "Tháng này",
      getRange: () => {
        const { year, month } = getCurrentHcmDate();
        return {
          timeZone,
          fromInclusive: calendarDateToQueryInstant(hcmDayStart(year, month, 1), false),
          toExclusive: calendarDateToQueryInstant(hcmDayStart(year, month + 1, 1), true),
        };
      },
    },
    {
      key: "lastMonth",
      label: "Tháng trước",
      getRange: () => {
        const { year, month } = getCurrentHcmDate();
        return {
          timeZone,
          fromInclusive: calendarDateToQueryInstant(hcmDayStart(year, month - 1, 1), false),
          toExclusive: calendarDateToQueryInstant(hcmDayStart(year, month, 1), true),
        };
      },
    },
    {
      key: "thisQuarter",
      label: "Quý này",
      getRange: () => {
        const { year, month } = getCurrentHcmDate();
        const quarterStartMonth = Math.floor(month / 3) * 3;
        return {
          timeZone,
          fromInclusive: calendarDateToQueryInstant(hcmDayStart(year, quarterStartMonth, 1), false),
          toExclusive: calendarDateToQueryInstant(hcmDayStart(year, quarterStartMonth + 3, 1), true),
        };
      },
    },
    {
      key: "thisYear",
      label: "Từ đầu năm",
      getRange: () => {
        const { year } = getCurrentHcmDate();
        return {
          timeZone,
          fromInclusive: calendarDateToQueryInstant(hcmDayStart(year, 0, 1), false),
          toExclusive: calendarDateToQueryInstant(hcmDayStart(year + 1, 0, 1), true),
        };
      },
    },
    {
      key: "last30Days",
      label: "30 ngày qua",
      getRange: () => {
        const { now } = getCurrentHcmDate();
        const fromDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        const fromLocal = new Date(fromDate.getTime() + UTC_PLUS_SEVEN_MS);
        return {
          timeZone,
          fromInclusive: calendarDateToQueryInstant(hcmDayStart(fromLocal.getUTCFullYear(), fromLocal.getUTCMonth(), fromLocal.getUTCDate()), false),
          toExclusive: calendarDateToQueryInstant(now, true),
        };
      },
    },
    {
      key: "all",
      label: "Tất cả thời gian",
      getRange: () => undefined,
    },
  ];
};

interface IDimensionSelectProps {
  readonly label: string;
  readonly field: keyof IReportFilter;
  readonly selectedKeys?: readonly string[];
  readonly optionsList?: readonly IReportDimensionOption[];
  readonly disabled?: boolean;
  onChange(field: keyof IReportFilter, keys: readonly string[]): void;
}

const DimensionSelect: React.FC<IDimensionSelectProps> = React.memo(({
  label,
  field,
  selectedKeys = [],
  optionsList = [],
  disabled = false,
  onChange,
}) => {
  const mappedOptions = React.useMemo(() => optionsList.map((o) => ({
    value: o.key,
    label: o.label,
  })), [optionsList]);

  return (
    <div className={styles.criteriaDropdownItem}>
      <MultiSelectDropdown
        disabled={disabled}
        label={label}
        multiple
        onChange={(val) => {
          const keys = Array.isArray(val) ? val : val ? [val] : [];
          onChange(field, keys);
        }}
        options={mappedOptions}
        placeholder="Tất cả"
        selectAllText="Chọn tất cả"
        showSelectAll
        value={Array.from(new Set(selectedKeys))}
      />
    </div>
  );
});

export const ReportSavedViewCriteriaEditor: React.FC<IReportSavedViewCriteriaEditorProps> = ({
  query,
  options,
  disabled = false,
  onChange,
}) => {
  const [activePreset, setActivePreset] = React.useState<QuickDatePresetKey>("custom");
  const presets = React.useMemo(() => getQuickPresets(), []);

  const fromCalendarDate = React.useMemo(
    () => queryInstantToCalendarDate(query.dateRange?.fromInclusive, false),
    [query.dateRange?.fromInclusive],
  );
  const toCalendarDate = React.useMemo(
    () => queryInstantToCalendarDate(query.dateRange?.toExclusive, true),
    [query.dateRange?.toExclusive],
  );

  const dateError = React.useMemo(() => {
    if (fromCalendarDate && toCalendarDate && fromCalendarDate > toCalendarDate) {
      return "Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.";
    }
    return undefined;
  }, [fromCalendarDate, toCalendarDate]);

  const handleApplyPreset = React.useCallback(
    (presetKey: QuickDatePresetKey) => {
      const preset = presets.find((p) => p.key === presetKey);
      if (!preset) return;
      setActivePreset(presetKey);
      const newRange = preset.getRange();
      onChange({
        ...query,
        dateRange: newRange,
      });
    },
    [onChange, presets, query],
  );

  const handleDateChange = React.useCallback(
    (newFrom?: Date, newTo?: Date) => {
      setActivePreset("custom");
      if (!newFrom && !newTo) {
        onChange({
          ...query,
          dateRange: undefined,
        });
        return;
      }
      const timeZone = query.dateRange?.timeZone || "Asia/Ho_Chi_Minh";
      const fromInclusive = newFrom
        ? calendarDateToQueryInstant(newFrom, false)
        : query.dateRange?.fromInclusive || new Date(0).toISOString();
      const toExclusive = newTo
        ? calendarDateToQueryInstant(newTo, true)
        : query.dateRange?.toExclusive || new Date().toISOString();

      onChange({
        ...query,
        dateRange: { fromInclusive, toExclusive, timeZone },
      });
    },
    [onChange, query],
  );

  const handleDimensionChange = React.useCallback(
    (field: keyof IReportFilter, keys: readonly string[]) => {
      const nextFilter: IReportFilter = {
        ...query.filter,
        [field]: keys.length > 0 ? keys : undefined,
      } as IReportFilter;
      onChange({
        ...query,
        filter: nextFilter,
      });
    },
    [onChange, query],
  );

  const currentFilter = (query.filter || {}) as Partial<IReportFilter>;

  return (
    <div className={styles.criteriaEditorContainer} data-testid="report-saved-view-criteria-editor">
      <Stack tokens={{ childrenGap: 24 }}>
        <div className={styles.criteriaSectionCard}>
          <Text variant="mediumPlus" className={styles.criteriaSectionTitle}>Khoảng thời gian tạo</Text>
          <div className={styles.presetButtonsRow} style={{ marginBottom: "16px" }}>
            <Dropdown
              disabled={disabled}
              label="Khoảng thời gian"
              options={presets.map(p => ({ key: p.key, text: p.label }))}
              selectedKey={activePreset}
              onChange={(_, opt) => {
                if (opt) handleApplyPreset(opt.key as QuickDatePresetKey);
              }}
              styles={{ root: { maxWidth: 320 } }}
            />
          </div>
          {activePreset === "custom" && (
            <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "flex-start" }}>
              <Stack tokens={{ childrenGap: 8 }} style={{ flex: 1, minWidth: 320 }}>
                <div style={{ display: "flex", gap: "16px" }}>
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <DateField
                      disabled={disabled}
                      label="Từ ngày"
                      onChange={(valStr: string) => {
                        const date = parseFormattedDateToCalendarDate(valStr);
                        if (date) handleDateChange(date, toCalendarDate);
                      }}
                      value={formatCalendarDate(fromCalendarDate)}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 160 }}>
                    <DateField
                      disabled={disabled}
                      label="Đến ngày"
                      onChange={(valStr: string) => {
                        const date = parseFormattedDateToCalendarDate(valStr);
                        if (date) handleDateChange(fromCalendarDate, date);
                      }}
                      value={formatCalendarDate(toCalendarDate)}
                    />
                  </div>
                </div>
                {dateError && (
                  <MessageBar messageBarType={MessageBarType.error} styles={{ root: { marginTop: 4 } }}>
                    {dateError}
                  </MessageBar>
                )}
              </Stack>
            </div>
          )}
        </div>

        {/* Tiêu chí phân loại dữ liệu (Grid 2 cột Desktop / 1 cột Mobile) */}
        <div className={styles.criteriaSectionCard}>
          <Text variant="mediumPlus" className={styles.criteriaSectionTitle}>Tiêu chí lọc bổ sung</Text>
          <div className={styles.criteriaDropdownsGrid}>
            <DimensionSelect
              disabled={disabled}
              field="regionKeys"
              label="Khu vực"
              onChange={handleDimensionChange}
              optionsList={options?.regions}
              selectedKeys={currentFilter.regionKeys}
            />
            <DimensionSelect
              disabled={disabled}
              field="customerCodes"
              label="Khách hàng"
              onChange={handleDimensionChange}
              optionsList={options?.customers}
              selectedKeys={currentFilter.customerCodes}
            />
            <DimensionSelect
              disabled={disabled}
              field="projectCodes"
              label="Dự án"
              onChange={handleDimensionChange}
              optionsList={options?.projects}
              selectedKeys={currentFilter.projectCodes}
            />
            <DimensionSelect
              disabled={disabled}
              field="teamKeys"
              label="Tổ đội hỗ trợ"
              onChange={handleDimensionChange}
              optionsList={options?.teams}
              selectedKeys={currentFilter.teamKeys}
            />
            <DimensionSelect
              disabled={disabled}
              field="assigneeEmails"
              label="Người phụ trách"
              onChange={handleDimensionChange}
              optionsList={options?.assignees}
              selectedKeys={currentFilter.assigneeEmails}
            />
            <DimensionSelect
              disabled={disabled}
              field="ticketTypeKeys"
              label="Loại ticket"
              onChange={handleDimensionChange}
              optionsList={options?.ticketTypes}
              selectedKeys={currentFilter.ticketTypeKeys}
            />
            <DimensionSelect
              disabled={disabled}
              field="severityKeys"
              label="Mức độ nghiêm trọng"
              onChange={handleDimensionChange}
              optionsList={options?.severities}
              selectedKeys={currentFilter.severityKeys}
            />
            <DimensionSelect
              disabled={disabled}
              field="statusKeys"
              label="Trạng thái"
              onChange={handleDimensionChange}
              optionsList={options?.statuses}
              selectedKeys={currentFilter.statusKeys}
            />
            <DimensionSelect
              disabled={disabled}
              field="slaStatusKeys"
              label="Tình trạng SLA"
              onChange={handleDimensionChange}
              optionsList={options?.slaStatuses}
              selectedKeys={currentFilter.slaStatusKeys}
            />
          </div>
        </div>
      </Stack>
    </div>
  );
};

export default ReportSavedViewCriteriaEditor;
