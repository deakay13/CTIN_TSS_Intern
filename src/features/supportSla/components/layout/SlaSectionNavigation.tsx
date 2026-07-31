import * as React from "react";
import { Icon } from "@fluentui/react";

import styles from "../../pages/SlaManagementPage.module.scss";

export type SlaSection =
  | "definitions"
  | "mappings"
  | "calendars"
  | "warnings"
  | "events";

export const SLA_SECTION_META: Record<
  SlaSection,
  { label: string; description: string; icon: string }
> = {
  definitions: {
    label: "SLA Definitions",
    description: "Quản lý policy, version và vòng đời publish.",
    icon: "TaskManager",
  },
  mappings: {
    label: "Project Mapping",
    description: "Ánh xạ Project + Severity tới SLA Published.",
    icon: "BranchMerge",
  },
  calendars: {
    label: "Business Calendar",
    description: "Thiết lập timezone, giờ làm việc và ngày nghỉ.",
    icon: "Calendar",
  },
  warnings: {
    label: "Warning Policy",
    description: "Cấu hình warning, escalation và delivery outbox.",
    icon: "Ringer",
  },
  events: {
    label: "SLA Events",
    description: "Theo dõi snapshot, pause/resume và audit event.",
    icon: "History",
  },
};

export const SlaSectionNavigation: React.FC<{
  active: SlaSection;
  counts: Readonly<Record<SlaSection, number>>;
  onChange: (section: SlaSection) => void;
}> = ({ active, counts, onChange }) => (
  <aside className={styles.menu} aria-label="Danh mục quản trị SLA">
    <div className={styles.menuHeading}>
      <span className={styles.menuMark}>
        <Icon iconName="Timer" aria-hidden="true" />
      </span>
      <div>
        <strong>QUẢN TRỊ SLA</strong>
        <small>Service level control</small>
      </div>
    </div>
    <nav aria-label="Các danh mục SLA" role="tablist">
      {(Object.keys(SLA_SECTION_META) as SlaSection[]).map((section) => (
        <button
          aria-controls={`sla-panel-${section}`}
          aria-selected={active === section}
          className={active === section ? styles.active : ""}
          key={section}
          role="tab"
          type="button"
          onClick={() => onChange(section)}
        >
          <Icon
            aria-hidden="true"
            className={styles.menuIcon}
            iconName={SLA_SECTION_META[section].icon}
          />
          <span>{SLA_SECTION_META[section].label}</span>
          <span className={styles.menuCount}>{counts[section]}</span>
        </button>
      ))}
    </nav>
  </aside>
);

export default SlaSectionNavigation;
