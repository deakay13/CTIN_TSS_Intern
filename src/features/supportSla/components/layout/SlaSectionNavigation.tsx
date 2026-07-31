import * as React from "react";

import { TabBar, type TabItem } from "@core/ui/tabs";

import styles from "../../pages/SlaManagementPage.module.scss";

export type SlaSection =
  | "definitions"
  | "mappings"
  | "calendars"
  | "warnings"
  | "events";

export const SLA_SECTION_META: Record<
  SlaSection,
  { label: string; description: string }
> = {
  definitions: {
    label: "SLA Definitions",
    description: "Quản lý policy, version và vòng đời publish.",
  },
  mappings: {
    label: "Project Mapping",
    description: "Ánh xạ Project + Severity tới SLA Published.",
  },
  calendars: {
    label: "Business Calendar",
    description: "Thiết lập timezone, giờ làm việc và ngày nghỉ.",
  },
  warnings: {
    label: "Warning Policy",
    description: "Cấu hình warning, escalation và delivery outbox.",
  },
  events: {
    label: "SLA Events",
    description: "Theo dõi snapshot, pause/resume và audit event.",
  },
};

const SLA_TABS: TabItem[] =
  (Object.keys(SLA_SECTION_META) as SlaSection[]).map((section) => ({
    id: section,
    label: SLA_SECTION_META[section].label,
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
