import { ActionButton, Icon, Stack, Text } from "@fluentui/react";
import * as React from "react";

import type { IReportFilterOptionSnapshot } from "../../domain/models/ReportFilterOptions";
import type { IReportFilter, IReportQuery } from "../../domain/models/ReportQuery";
import styles from "../../styles/ReportPhase3.module.scss";

export interface IReportSavedViewSummaryBoxProps {
  readonly query: IReportQuery;
  readonly options?: IReportFilterOptionSnapshot;
  readonly isExpanded: boolean;
  readonly disabled?: boolean;
  onToggleExpand(): void;
}

const formatFriendlyDateTime = (isoString?: string | null): string => {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (isNaN(date.getTime())) return isoString;

  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");

  if (hours === "00" && minutes === "00") {
    return `${day}/${month}/${year}`;
  }
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

const formatPeriod = (from?: string, to?: string): string => {
  if (!from && !to) return "Tất cả thời gian";
  const fromFormatted = formatFriendlyDateTime(from);
  const toFormatted = formatFriendlyDateTime(to);
  if (fromFormatted && toFormatted) return `${fromFormatted} - ${toFormatted}`;
  if (fromFormatted) return `Từ ${fromFormatted}`;
  if (toFormatted) return `Đến ${toFormatted}`;
  return "Tất cả thời gian";
};

const resolveLabels = (
  keys?: readonly string[],
  optionsList?: readonly { readonly key: string; readonly label: string }[],
): string[] => {
  if (!keys || keys.length === 0) return [];
  if (!optionsList || optionsList.length === 0) return Array.from(keys);
  const map = new Map(optionsList.map((item) => [item.key, item.label]));
  return keys.map((key) => map.get(key) || key);
};

export const ReportSavedViewSummaryBox: React.FC<IReportSavedViewSummaryBoxProps> = ({
  query,
  options,
  isExpanded,
  disabled = false,
  onToggleExpand,
}) => {
  const periodText = formatPeriod(query.dateRange?.fromInclusive, query.dateRange?.toExclusive);
  const filter = (query.filter || {}) as Partial<IReportFilter>;

  const regionLabels = resolveLabels(filter.regionKeys, options?.regions);
  const customerLabels = resolveLabels(filter.customerCodes, options?.customers);
  const projectLabels = resolveLabels(filter.projectCodes, options?.projects);
  const teamLabels = resolveLabels(filter.teamKeys, options?.teams);
  const assigneeLabels = resolveLabels(filter.assigneeEmails, options?.assignees);
  const ticketTypeLabels = resolveLabels(filter.ticketTypeKeys, options?.ticketTypes);
  const severityLabels = resolveLabels(filter.severityKeys, options?.severities);
  const statusLabels = resolveLabels(filter.statusKeys, options?.statuses);
  const slaLabels = resolveLabels(filter.slaStatusKeys, options?.slaStatuses);

  const activeDimensions: Array<{ readonly label: string; readonly values: string[] }> = [
    { label: "Khu vực", values: regionLabels },
    { label: "Khách hàng", values: customerLabels },
    { label: "Dự án", values: projectLabels },
    { label: "Tổ đội", values: teamLabels },
    { label: "Người gán", values: assigneeLabels },
    { label: "Loại ticket", values: ticketTypeLabels },
    { label: "Mức độ", values: severityLabels },
    { label: "Trạng thái", values: statusLabels },
    { label: "SLA", values: slaLabels },
  ].filter((dim) => dim.values.length > 0);

  return (
    <div className={styles.criteriaSummaryBox} data-testid="report-saved-view-summary-box">
      <Stack tokens={{ childrenGap: 8 }}>
        <Stack horizontal horizontalAlign="space-between" verticalAlign="center" wrap>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <Icon iconName="Calendar" className={styles.summaryCalendarIcon} />
            <Text className={styles.summaryPeriodLabel}>Thời gian áp dụng:</Text>
            <Text className={styles.summaryPeriodValue}>{periodText}</Text>
          </Stack>
          <ActionButton
            className={styles.customizeCriteriaButton}
            disabled={disabled}
            iconProps={{ iconName: isExpanded ? "ChevronUp" : "FilterSettings" }}
            onClick={onToggleExpand}
            text={isExpanded ? "Thu gọn tiêu chí" : "Tùy chỉnh tiêu chí"}
          />
        </Stack>

        <div className={styles.criteriaChipsContainer}>
          {activeDimensions.length === 0 ? (
            <Text className={styles.noCriteriaText}>Áp dụng tất cả dữ liệu (không giới hạn danh mục lọc)</Text>
          ) : (
            <Stack horizontal wrap tokens={{ childrenGap: 6 }}>
              {activeDimensions.map((dim) => (
                <span key={dim.label} className={styles.criteriaChipItem}>
                  <strong>{dim.label}:</strong> {dim.values.join(", ")}
                </span>
              ))}
            </Stack>
          )}
        </div>
      </Stack>
    </div>
  );
};

export default ReportSavedViewSummaryBox;
