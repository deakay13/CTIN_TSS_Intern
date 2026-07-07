import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IMyProjectStatus, IMyPlanStatus } from "../../viewmodels/useWorklogListVM";
import { ACTIVITY_TYPE_LABELS, type ActivityType } from "../../models/IWorklog";
import { getProjectPrimaryCode } from "../../../projects/utils/projectDisplay";
import styles from "./MyWorkPanel.module.scss";

type WorkItemType = "project" | "plan";

interface IWorkItem {
  uid: string;
  type: WorkItemType;
  id: number;
  title: string;
  hasWorklogThisWeek: boolean;
  activityType?: ActivityType;
  code?: string;
  phaseTitle?: string;
  isPinned: boolean;
}

interface IMyWorkPanelProps {
  projectStatuses: IMyProjectStatus[];
  planStatuses: IMyPlanStatus[];
  currentWeek: number;
  currentYear: number;
  periodLabel?: string;
  pinnedProjectIds: number[];
  pinnedPlanIds: number[];
  onAddWorklog: (id: number, type: WorkItemType, activityType?: ActivityType) => void;
  onTogglePin: (type: WorkItemType, id: number) => void;
}

const MyWorkPanel: React.FC<IMyWorkPanelProps> = ({
  projectStatuses,
  planStatuses,
  currentWeek,
  currentYear,
  periodLabel,
  pinnedProjectIds,
  pinnedPlanIds,
  onAddWorklog,
  onTogglePin,
}) => {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = React.useState(false);

  const allItems = React.useMemo<IWorkItem[]>(() => {
    const items: IWorkItem[] = [];
    projectStatuses.forEach((s) => {
      items.push({
        uid: `proj_${s.project.id}`,
        type: "project",
        id: s.project.id,
        title: s.project.title,
        hasWorklogThisWeek: s.hasWorklogThisWeek,
        code: getProjectPrimaryCode(s.project),
        phaseTitle: s.project.milestoneTitle,
        isPinned: pinnedProjectIds.includes(s.project.id),
      });
    });
    planStatuses.forEach((s) => {
      items.push({
        uid: `plan_${s.plan.id}`,
        type: "plan",
        id: s.plan.id,
        title: s.plan.title,
        hasWorklogThisWeek: s.hasWorklogThisWeek,
        activityType: s.plan.activityType,
        phaseTitle: s.plan.phaseTitle,
        isPinned: pinnedPlanIds.includes(s.plan.id),
      });
    });
    return items;
  }, [projectStatuses, planStatuses, pinnedProjectIds, pinnedPlanIds]);

  const pinnedItems = allItems.filter((i) => i.isPinned);
  const unreportedItems = allItems.filter((i) => !i.isPinned && !i.hasWorklogThisWeek);
  const reportedItems = allItems.filter((i) => !i.isPinned && i.hasWorklogThisWeek);

  if (allItems.length === 0) return null;

  // ── Render row trong danh sách chính ──────────────────────────────────────
  const renderRow = (item: IWorkItem) => (
    <div
      key={item.uid}
      data-project-id={item.type === "project" ? item.id : undefined}
      data-plan-id={item.type === "plan" ? item.id : undefined}
      data-item-uid={item.uid}
      className={`${styles.projectRow} ${item.hasWorklogThisWeek ? styles.row_reported : styles.row_unreported} ${item.isPinned ? styles.row_pinned_accent : ""}`}
      onClick={() => onAddWorklog(item.id, item.type, item.activityType)}
      style={{ cursor: "pointer" }}
    >
      <div className={styles.projectInfo}>
        <div className={styles.projectMeta}>
          {item.type === "project" ? (
            <button
              type="button"
              className={styles.projectCodeLink}
              onClick={(e) => {
                e.stopPropagation();
                onAddWorklog(item.id, item.type, item.activityType);
              }}
              title="Xem thông tin chi tiết dự án"
              aria-label={`Xem thông tin chi tiết dự án ${item.code}`}
            >
              {item.code}
              <Icon iconName="Info" className={styles.projectCodeLinkIcon} aria-hidden="true" />
            </button>
          ) : (
            <span className={`${styles.typeBadge} ${item.activityType ? (styles as any)[`type${item.activityType}`] ?? "" : ""}`}>
              {item.activityType ? ACTIVITY_TYPE_LABELS[item.activityType as ActivityType] : "Khác"}
            </span>
          )}
          {item.phaseTitle && (
            <span className={styles.progressTag}>{item.phaseTitle}</span>
          )}
        </div>
        <span className={styles.projectName}>{item.title}</span>
      </div>

      <div className={styles.projectActions}>
        {item.hasWorklogThisWeek ? (
          <span className={styles.reportedBadge}>
            <Icon iconName="CheckMark" />
            Đã báo cáo
          </span>
        ) : (
          <button
            type="button"
            className={styles.addBtn}
            onClick={(e) => { e.stopPropagation(); onAddWorklog(item.id, item.type, item.activityType); }}
            title="Thêm nhật ký"
          >
            <Icon iconName="Add" />
            Báo cáo ngay
          </button>
        )}
        <button
          type="button"
          className={`${styles.pinBtn} ${item.isPinned ? styles.pinned : ""}`}
          onClick={(e) => { e.stopPropagation(); onTogglePin(item.type, item.id); }}
          title={item.isPinned ? "Bỏ ghim" : "Ghim lên đầu"}
          aria-label={item.isPinned ? `Bỏ ghim ${item.title}` : `Ghim ${item.title} lên đầu`}
        >
          <Icon iconName={item.isPinned ? "PinnedSolid" : "Pinned"} aria-hidden="true" />
        </button>
      </div>
    </div>
  );

  // ── Render mini-card trong pinned strip ───────────────────────────────────
  const renderPinnedCard = (item: IWorkItem) => (
    <div
      key={`pin_${item.uid}`}
      data-project-id={item.type === "project" ? item.id : undefined}
      data-plan-id={item.type === "plan" ? item.id : undefined}
      data-item-uid={`pin_${item.uid}`}
      className={`${styles.pinnedCard} ${item.hasWorklogThisWeek ? styles.pinnedCard_reported : ""}`}
      onClick={() => onAddWorklog(item.id, item.type, item.activityType)}
      style={{ cursor: "pointer" }}
    >
      <div className={styles.pinnedCardMeta}>
        {item.type === "project" ? (
          <span className={styles.pinnedCode}>{item.code}</span>
        ) : (
          <span className={`${styles.pinnedTypeBadge} ${item.activityType ? (styles as any)[`pinType${item.activityType}`] ?? "" : ""}`}>
            {item.activityType ? ACTIVITY_TYPE_LABELS[item.activityType as ActivityType] : "Khác"}
          </span>
        )}
        <button
          type="button"
          className={styles.pinnedUnpinBtn}
          onClick={(e) => { e.stopPropagation(); onTogglePin(item.type, item.id); }}
          title="Bỏ ghim"
          aria-label={`Bỏ ghim ${item.title}`}
        >
          <Icon iconName="PinnedSolid" aria-hidden="true" />
        </button>
      </div>
      <div className={styles.pinnedTitle}>{item.title}</div>
      <div className={styles.pinnedAction}>
        {item.hasWorklogThisWeek ? (
          <span className={styles.pinnedReported}>
            <Icon iconName="CheckMark" />
            Đã báo cáo
          </span>
        ) : (
          <button
            type="button"
            className={styles.pinnedAddBtn}
            onClick={(e) => { e.stopPropagation(); onAddWorklog(item.id, item.type, item.activityType); }}
          >
            <Icon iconName="Add" />
            Báo cáo
          </button>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* ── Pinned Strip TÁCH RIÊNG KHỎI PANEL ── */}
      {pinnedItems.length > 0 && (
        <div className={styles.pinnedStrip}>
          <div className={styles.pinnedStripHeader}>
            <Icon iconName="PinnedSolid" className={styles.pinnedStripIcon} />
            <span>Theo dõi</span>
            <span className={styles.pinnedStripCount}>{pinnedItems.length}</span>
          </div>
          <div className={styles.pinnedScrollRow}>
            {pinnedItems.map(renderPinnedCard)}
          </div>
        </div>
      )}

      <div className={styles.panel}>
        {/* ── Panel Header ── */}
        <button 
          type="button" 
          className={styles.panelHeader} 
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          aria-controls="my-work-panel-content"
        >
          <div className={styles.panelTitle}>
            <Icon iconName="WorkItem" className={styles.titleIcon} aria-hidden="true" />
            <span>Công việc của tôi</span>
            <span className={styles.badge} aria-label={`${allItems.length} công việc`}>{allItems.length}</span>
          </div>
          <div className={styles.weekLabel}>{periodLabel || `Tuần ${currentWeek}/${currentYear}`}</div>
          <Icon iconName={collapsed ? "ChevronDown" : "ChevronUp"} className={styles.chevron} aria-hidden="true" />
        </button>

        {!collapsed && (
          <div id="my-work-panel-content" className={styles.projectList}>


          {/* ── Section: Chưa báo cáo ── */}
          {unreportedItems.length > 0 && (
            <>
              <div className={`${styles.sectionHeader} ${styles.sectionHeaderUnreported}`}>
                <Icon iconName="Warning" className={styles.sectionIcon} />
                <span>Chưa báo cáo</span>
                <span className={styles.sectionCount}>{unreportedItems.length}</span>
              </div>
              {unreportedItems.map(renderRow)}
            </>
          )}

          {/* ── Section: Đã báo cáo ── */}
          {reportedItems.length > 0 && (
            <>
              <div className={`${styles.sectionHeader} ${styles.sectionHeaderReported}`}>
                <Icon iconName="CheckMark" className={styles.sectionIcon} />
                <span>Đã báo cáo</span>
                <span className={styles.sectionCount}>{reportedItems.length}</span>
              </div>
              <div className={styles.sectionReported}>
                {reportedItems.map(renderRow)}
              </div>
            </>
          )}
        </div>
      )}
    </div>
    </>
  );
};

export default MyWorkPanel;
