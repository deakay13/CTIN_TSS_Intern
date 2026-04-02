import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import type { IMyProjectStatus, IMyPlanStatus } from "../../viewmodels/useWorklogListVM";
import { ACTIVITY_TYPE_LABELS, type ActivityType } from "../../models/IWorklog";
import styles from "./MyWorkPanel.module.scss";

type WorkItemType = "project" | "plan";

interface IWorkItem {
  uid: string;
  type: WorkItemType;
  id: number;
  title: string;
  hasWorklogThisWeek: boolean;
  activityType?: string;
  code?: string;
  phaseTitle?: string;
  isPinned: boolean;
}

interface IMyWorkPanelProps {
  projectStatuses: IMyProjectStatus[];
  planStatuses: IMyPlanStatus[];
  currentWeek: number;
  currentYear: number;
  onAddWorklog: (id: number, type: WorkItemType, activityType?: string) => void;
}

const PINNED_KEYS_STORAGE = "rep_pinned_work_items";

const MyWorkPanel: React.FC<IMyWorkPanelProps> = ({
  projectStatuses,
  planStatuses,
  currentWeek,
  currentYear,
  onAddWorklog,
}) => {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = React.useState(false);
  const [pinnedKeys, setPinnedKeys] = React.useState<Record<string, boolean>>(() => {
    try {
      const stored = localStorage.getItem(PINNED_KEYS_STORAGE);
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  const togglePin = (uid: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPinnedKeys((prev) => {
      const next = { ...prev };
      if (next[uid]) delete next[uid];
      else next[uid] = true;
      localStorage.setItem(PINNED_KEYS_STORAGE, JSON.stringify(next));
      return next;
    });
  };

  const workItems = React.useMemo(() => {
    const items: IWorkItem[] = [];
    projectStatuses.forEach((s) => {
      const uid = `proj_${s.project.id}`;
      items.push({
        uid,
        type: "project",
        id: s.project.id,
        title: s.project.title,
        hasWorklogThisWeek: s.hasWorklogThisWeek,
        code: s.project.internalCode,
        phaseTitle: s.project.progressTitle,
        isPinned: !!pinnedKeys[uid],
      });
    });
    planStatuses.forEach((s) => {
      const uid = `plan_${s.plan.id}`;
      items.push({
        uid,
        type: "plan",
        id: s.plan.id,
        title: s.plan.title,
        hasWorklogThisWeek: s.hasWorklogThisWeek,
        activityType: s.plan.activityType,
        phaseTitle: s.plan.phaseTitle,
        isPinned: !!pinnedKeys[uid],
      });
    });

    // Sắp xếp: Pinned lên đầu, sau đó Chưa báo cáo lên trên Đã báo cáo
    return items.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      
      if (!a.hasWorklogThisWeek && b.hasWorklogThisWeek) return -1;
      if (a.hasWorklogThisWeek && !b.hasWorklogThisWeek) return 1;

      return 0; // Giữ nguyên thứ tự ban đầu cho các phần tử cùng mức ưu tiên
    });
  }, [projectStatuses, planStatuses, pinnedKeys]);

  if (workItems.length === 0) return null;

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader} onClick={() => setCollapsed((c) => !c)}>
        <div className={styles.panelTitle}>
          <Icon iconName="WorkItem" className={styles.titleIcon} />
          <span>Công việc của tôi</span>
          <span className={styles.badge}>{workItems.length}</span>
        </div>
        <div className={styles.weekLabel}>
          Tuần {currentWeek}/{currentYear}
        </div>
        <Icon
          iconName={collapsed ? "ChevronDown" : "ChevronUp"}
          className={styles.chevron}
        />
      </div>

      {!collapsed && (
        <div className={styles.projectList}>
          {workItems.map((item) => (
            <div
              key={item.uid}
              className={`${styles.projectRow} ${item.hasWorklogThisWeek ? styles.reported : styles.unreported} ${item.isPinned ? styles.pinnedRow : ""}`}
            >
              <div className={styles.projectInfo}>
                <div className={styles.projectMeta}>
                  {item.type === "project" ? (
                    <span className={styles.projectCode}>{item.code}</span>
                  ) : (
                    <span className={`${styles.typeBadge} ${item.activityType ? (styles as any)[`type${item.activityType}`] ?? "" : ""}`}>
                      {item.activityType ? ACTIVITY_TYPE_LABELS[item.activityType as ActivityType] : "Khác"}
                    </span>
                  )}
                  {item.phaseTitle && (
                    <span className={styles.progressTag}>{item.phaseTitle}</span>
                  )}
                  <button 
                    type="button" 
                    className={`${styles.pinBtn} ${item.isPinned ? styles.pinned : ""}`}
                    onClick={(e) => togglePin(item.uid, e)}
                    title={item.isPinned ? "Bỏ ghim" : "Ghim lên đầu"}
                  >
                    <Icon iconName={item.isPinned ? "PinnedSolid" : "Pinned"} />
                  </button>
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
                    title="Thêm nhật ký cho công việc này"
                  >
                    <Icon iconName="Add" />
                    Báo cáo ngay
                  </button>
                )}
                {item.type === "project" && (
                  <button
                    type="button"
                    className={styles.detailBtn}
                    onClick={(e) => { e.stopPropagation(); navigate(`/projects/${item.id}`); }}
                    title="Xem chi tiết dự án"
                  >
                    <Icon iconName="OpenInNewWindow" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MyWorkPanel;
