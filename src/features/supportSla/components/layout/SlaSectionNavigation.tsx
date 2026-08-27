import * as React from "react";

import { TabBar, type TabItem } from "@core/ui/tabs";

import styles from "../../styles/SlaManagementPage.module.scss";

export type SlaSection =
  | "definitions"
  | "mappings"
  | "calendars"
  | "calendarExceptions"
  | "warnings"
  | "events";

export const SLA_SECTION_META: Record<
  SlaSection,
  { label: string; description: string }
> = {
  definitions: {
    label: "Chính sách SLA",
    description: "Thiết lập định nghĩa, phiên bản và vòng đời phát hành SLA.",
  },
  mappings: {
    label: "Liên kết dự án",
    description: "Liên kết dự án và mức độ sự cố tới SLA đã phát hành.",
  },
  calendars: {
    label: "Lịch chính sách",
    description: "Thiết lập múi giờ, khung giờ hoạt động và ngày nghỉ.",
  },
  calendarExceptions: {
    label: "Danh sách ngày nghỉ",
    description: "Quản lý ngày nghỉ lễ và ngày làm bù dùng chung cho các lịch chính sách.",
  },
  warnings: {
    label: "Chính sách cảnh báo",
    description: "Cấu hình ngưỡng cảnh báo và quy tắc leo thang.",
  },
  events: {
    label: "Sự kiện SLA",
    description: "Theo dõi bản chụp, nhật ký cảnh báo và lịch sử SLA.",
  },
};

const SLA_TABS: TabItem[] =
  (Object.keys(SLA_SECTION_META) as SlaSection[]).map((section) => ({
    id: section,
    label: SLA_SECTION_META[section].label,
    iconName: {
      definitions: "Timer",
      mappings: "Link",
      calendars: "Calendar",
      calendarExceptions: "Calendar",
      warnings: "Warning",
      events: "Event",
    }[section],
  }));

export const SlaSectionNavigation: React.FC<{
  active: SlaSection;
  onChange: (section: SlaSection) => void;
}> = ({ active, onChange }) => (
  <nav
    aria-label="Các danh mục quản trị SLA"
    className={styles.categoryTabs}
  >
    <TabBar
      activeId={active}
      tabs={SLA_TABS}
      onChange={(section) => onChange(section as SlaSection)}
    />
  </nav>
);

export default SlaSectionNavigation;
