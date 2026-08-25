import { Icon, Stack, Text } from "@fluentui/react";
import * as React from "react";

import { Modal, ModalPrimaryButton, ModalSecondaryButton } from "@core";

import type { IReportSavedView } from "../../domain/models/ReportSavedView";
import styles from "../../styles/ReportPhase3.module.scss";

export interface IReportSavedViewSummaryModalProps {
  readonly view: IReportSavedView | null;
  readonly onClose: () => void;
  readonly onApply?: (view: IReportSavedView) => void;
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

interface IFilterItemProps {
  readonly iconName: string;
  readonly label: string;
  readonly values?: readonly string[];
}

const FilterItem: React.FC<IFilterItemProps> = ({ iconName, label, values }) => {
  const hasValues = values && values.length > 0;

  return (
    <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }} styles={{ root: { minWidth: 220, marginBottom: 8 } }}>
      <Icon iconName={iconName} styles={{ root: { color: hasValues ? "#0078d4" : "#a19f9d", fontSize: 14 } }} />
      <Text styles={{ root: { fontWeight: 600, color: "#323130", width: 90 } }}>{label}:</Text>
      {hasValues ? (
        <span
          style={{
            backgroundColor: "#eff6ff",
            color: "#1d4ed8",
            padding: "2px 8px",
            borderRadius: "4px",
            fontSize: "12px",
            fontWeight: 600,
            wordBreak: "break-word",
          }}
        >
          {values.join(", ")}
        </span>
      ) : (
        <Text styles={{ root: { color: "#8a8886", fontStyle: "italic" } }}>Tất cả</Text>
      )}
    </Stack>
  );
};

export const ReportSavedViewSummaryModal: React.FC<IReportSavedViewSummaryModalProps> = ({ view, onClose, onApply }) => {
  if (!view) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let filterData: any = null;
  try {
    filterData = JSON.parse(view.filterJson);
  } catch (e) {
    // Ignore parse error
  }

  const periodText = formatPeriod(filterData?.dateRange?.fromInclusive, filterData?.dateRange?.toExclusive);

  const footer = (
    <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 8 }}>
      <ModalSecondaryButton className={styles.secondaryModalButton} onClick={onClose}>
        <Icon iconName="Cancel" style={{ marginRight: 6 }} />
        Đóng
      </ModalSecondaryButton>
      {onApply && (
        <ModalPrimaryButton
          disabled={!filterData}
          onClick={() => {
            if (view) {
              onApply(view);
            }
          }}
        >
          <Icon iconName="CheckMark" style={{ marginRight: 6 }} />
          Áp dụng bộ lọc
        </ModalPrimaryButton>
      )}
    </Stack>
  );

  return (
    <Modal
      isOpen={!!view}
      onClose={onClose}
      title={`Chi tiết bộ lọc: ${view.viewName}`}
      headerIcon="Filter"
      size="medium"
      footer={footer}
    >
      {filterData ? (
        <Stack tokens={{ childrenGap: 16 }}>
          {/* Banner thời gian nổi bật ở trên cùng */}
          <Stack
            horizontal
            verticalAlign="center"
            tokens={{ childrenGap: 10 }}
            styles={{
              root: {
                backgroundColor: "#f3f2f1",
                padding: "10px 14px",
                borderRadius: "6px",
                borderLeft: "4px solid #0078d4",
              },
            }}
          >
            <Icon iconName="Calendar" styles={{ root: { color: "#0078d4", fontSize: 16 } }} />
            <Text styles={{ root: { fontWeight: 600, color: "#323130" } }}>Thời gian áp dụng:</Text>
            <Text styles={{ root: { fontWeight: 600, color: "#0078d4" } }}>{periodText}</Text>
          </Stack>

          {/* Grid 2 cột cho các tiêu chí lọc */}
          <Stack horizontal wrap tokens={{ childrenGap: 12 }}>
            <Stack style={{ flex: 1, minWidth: 230 }}>
              <FilterItem iconName="Globe" label="Khu vực" values={filterData.filter?.regionKeys} />
              <FilterItem iconName="Contact" label="Khách hàng" values={filterData.filter?.customerCodes} />
              <FilterItem iconName="ProjectCollection" label="Dự án" values={filterData.filter?.projectCodes} />
              <FilterItem iconName="Group" label="Tổ đội" values={filterData.filter?.teamKeys} />
              <FilterItem iconName="UserFollowed" label="Người gán" values={filterData.filter?.assigneeEmails} />
            </Stack>
            <Stack style={{ flex: 1, minWidth: 230 }}>
              <FilterItem iconName="Ticket" label="Loại ticket" values={filterData.filter?.ticketTypeKeys} />
              <FilterItem iconName="Warning" label="Mức độ" values={filterData.filter?.severityKeys} />
              <FilterItem iconName="StatusCircleCheckmark" label="Trạng thái" values={filterData.filter?.statusKeys} />
              <FilterItem iconName="Clock" label="SLA" values={filterData.filter?.slaStatusKeys} />
            </Stack>
          </Stack>
        </Stack>
      ) : (
        <Text>Không thể đọc dữ liệu bộ lọc.</Text>
      )}
    </Modal>
  );
};

