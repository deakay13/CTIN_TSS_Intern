import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IProject } from "../../../models/IProject";
import { InlineAlert } from "@core/ui";
import SyncTimeline from "../../../components/SyncTimeline/SyncTimeline";
import type { ISyncTimelineStep } from "../../../services/SyncService";
import styles from "../ListPage.module.scss";


export const SYNC_PLACEHOLDER_STEPS = [
  "Liên kết với dự án APC",
  "Chờ BU phê duyệt",
  "Chờ BOD phê duyệt",
  "Cấp mã dự án chính thức",
];

interface IProjectPanelBadgeProps {
  children: React.ReactNode;
  tone?: "blue" | "green" | "amber" | "gray";
}

const ProjectPanelBadge: React.FC<IProjectPanelBadgeProps> = ({ children, tone = "gray" }) => {
  const toneClass =
    tone === "blue"
      ? styles.projectPanelBadgeBlue
      : tone === "green"
        ? styles.projectPanelBadgeGreen
        : tone === "amber"
          ? styles.projectPanelBadgeAmber
          : styles.projectPanelBadgeGray;

  return (
    <span className={`${styles.projectPanelBadge} ${toneClass}`}>
      {children || "—"}
    </span>
  );
};

const ProjectPanelField: React.FC<{
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
}> = ({ label, value, fullWidth }) => (
  <div className={`${styles.projectPanelField} ${fullWidth ? styles.projectPanelFieldFull : ""}`}>
    <span className={styles.projectPanelFieldLabel}>{label}</span>
    <div className={styles.projectPanelFieldValue}>{value || "—"}</div>
  </div>
);

export interface IProjectSyncTabProps {
  project: IProject;
  officialCode?: string;
  trackingToken?: string;
  syncStatusLabel: string;
  canFollowProject: boolean;
  isSyncSearching: boolean;
  isSyncConfirming: boolean;
  syncLoading: boolean;
  syncError: string | null;
  timelineSteps: ISyncTimelineStep[];
  onFollowClick: () => void;
}

export const ProjectSyncTab: React.FC<IProjectSyncTabProps> = ({
  project,
  officialCode,
  trackingToken,
  syncStatusLabel,
  canFollowProject,
  isSyncSearching,
  isSyncConfirming,
  syncLoading,
  syncError,
  timelineSteps,
  onFollowClick,
}) => (
  <div
    className={styles.projectPanelSyncBody}
    style={{ display: "flex", flexDirection: "column", gap: 16, padding: 16 }}
  >
    <div className={styles.projectPanelSyncSummary}>
      <ProjectPanelField
        label="Trạng thái đồng bộ"
        value={
          <ProjectPanelBadge
            tone={officialCode ? "green" : project.isSyncedFromPMS ? "blue" : "amber"}
          >
            {syncStatusLabel}
          </ProjectPanelBadge>
        }
      />
      <ProjectPanelField label="Token theo dõi" value={trackingToken || "—"} />
      <ProjectPanelField label="Mã Công Ty chính thức" value={officialCode || "—"} />
    </div>

    {syncError && <InlineAlert type="error" message={syncError} />}

    {canFollowProject && (
      <button
        type="button"
        className={styles.projectPanelSyncButton}
        onClick={onFollowClick}
        disabled={isSyncSearching || isSyncConfirming}
      >
        <Icon iconName="Sync" />
        {isSyncSearching
          ? "Đang tìm..."
          : project.isSyncedFromPMS
            ? "Chọn lại dự án theo dõi"
            : "Bật theo dõi"}
      </button>
    )}

    <div className={styles.projectPanelSyncTimeline}>
      {syncLoading ? (
        <div className={styles.projectPanelLoading}>
          <Icon iconName="Sync" />
          <span>Đang kiểm tra trạng thái APC...</span>
        </div>
      ) : (
        <SyncTimeline
          steps={timelineSteps}
          direction="vertical"
          placeholderSteps={SYNC_PLACEHOLDER_STEPS}
        />
      )}
    </div>
  </div>
);
