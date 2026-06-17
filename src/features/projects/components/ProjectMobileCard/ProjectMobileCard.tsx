import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import { useNavigate } from "react-router-dom";
import type { IProject, IProjectInput } from "../../models/IProject";
import { useProjectContext } from "../../context/ProjectContext";
import { ConfirmDialog } from "@core/ui";
import DepartmentRepository, { SRMRole } from "@core/repositories/DepartmentRepository";
import { getProjectTrackingToken } from "../../utils/projectDisplay";
import { formatProjectPerson } from "../../utils/projectPeople";
import styles from "./ProjectMobileCard.module.scss";
import { removeVietnameseTones } from "@core/helper";


// ── Props ─────────────────────────────────────────────────────────────────────

interface IProjectMobileCardProps {
  project: IProject;
  isHighlighted?: boolean;
  onOpenProject?: (project: IProject) => void;
  onEditClick?: (project: IProject) => void;
  onSyncClick?: (project: IProject) => void;
  employees?: { email: string; name: string }[];
}


// ── Helpers ───────────────────────────────────────────────────────────────────
function matchEmployeeName(empCode: string, employees: { email: string; name: string }[]): string | null {
  const cleanCode = removeVietnameseTones(empCode || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!cleanCode) return null;

  const matchByPrefix = employees.find(e => {
    const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
    return prefix === cleanCode;
  });
  if (matchByPrefix) return matchByPrefix.name;

  const codeWithoutTrailingDigits = cleanCode.replace(/\d+$/, "");
  if (codeWithoutTrailingDigits && codeWithoutTrailingDigits !== cleanCode) {
    const matchByStripped = employees.find(e => {
      const prefix = e.email.split("@")[0].toLowerCase().replace(/[^a-z0-9]/g, "");
      return prefix === codeWithoutTrailingDigits;
    });
    if (matchByStripped) return matchByStripped.name;
  }

  const matchByName = employees.find(e => {
    const cleanName = removeVietnameseTones(e.name).toLowerCase().replace(/[^a-z0-9]/g, "");
    return cleanName === cleanCode;
  });
  if (matchByName) return matchByName.name;

  return null;
}


function getISOWeekNumber(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

/** Build IProjectInput from an existing IProject (for partial-patch updates) */
function buildPayload(p: IProject, memberEmails: string[]): IProjectInput {
  return {
    title: p.title,
    description: p.description,
    startDate: p.startDate || "",
    milestoneId: p.milestoneId,
    currentProgress: p.currentProgress || "",
    statusId: p.statusId,
    budget: p.budget,
    customer: p.customer,
    businessUnitCode: p.businessUnitCode,
    am: p.am,
    technologyIds: p.technologyIds || [],
    leaderEmail: p.leaderEmail || "",
    memberEmails,
  };
}

// ── Sub-component: ProjectCodeBadge ───────────────────────────────────────────

const ProjectCodeBadge: React.FC<{ project: IProject; onClick?: () => void }> = ({ project: p, onClick }) => {
  const trackingToken = getProjectTrackingToken(p);
  if (p.isSyncedFromPMS && p.projectCode) {
    return (
      <button
        type="button"
        className={`${styles.codeBadge} ${styles.codeBadgeSynced} ${styles.codeBadgeLink}`}
        onClick={onClick}
        title={`Xem chi tiết dự án (${p.projectCode})`}
      >
        <Icon iconName="CheckMark" className={styles.codeBadgeIcon} />
        {p.projectCode}
      </button>
    );
  }
  if (p.syncCodeStatus) {
    const isPending = p.syncCodeStatus.startsWith("pending") || p.syncCodeStatus.startsWith("Pending");
    return (
      <span
        className={`${styles.codeBadge} ${isPending ? styles.codeBadgePending : styles.codeBadgeError}`}
        title={trackingToken || undefined}
      >
        <Icon iconName={isPending ? "Clock" : "ErrorBadge"} className={styles.codeBadgeIcon} />
        {isPending && trackingToken ? trackingToken : isPending ? "Chờ duyệt" : "Lỗi đồng bộ"}
      </span>
    );
  }
  return <span className={`${styles.codeBadge} ${styles.codeBadgeNone}`}>—</span>;
};

// ── Main Component ────────────────────────────────────────────────────────────

export const ProjectMobileCard: React.FC<IProjectMobileCardProps> = ({
  project: p,
  isHighlighted,
  onOpenProject,
  onEditClick,
  onSyncClick,
  employees,
}) => {
  const ctx = useProjectContext();
  const navigate = useNavigate();
  const canEdit = ctx.canEditProject(p);
  const canManageMembers = canEdit && (ctx.isManager || ctx.isUnitManager);
  const trackingToken = getProjectTrackingToken(p);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = React.useState(false);

  const isCrossDept = React.useMemo(() => {
    if (!ctx.isUnitManager) return false;
    const emails = p.memberEmails || [];
    if (emails.length === 0) return false;
    const allowedSet = new Set((ctx.deptEmails || []).map(e => e.toLowerCase()));
    return emails.some(email => !allowedSet.has(email.toLowerCase()));
  }, [ctx.isUnitManager, ctx.deptEmails, p.memberEmails]);

  // ── Member panel state ────────────────────────────────────────────────────
  const [showMemberPanel, setShowMemberPanel] = React.useState(false);
  const [allPeople, setAllPeople] = React.useState<{ name: string; email: string }[]>([]);
  const [loadingPeople, setLoadingPeople] = React.useState(false);
  const [savingMember, setSavingMember] = React.useState<string | null>(null); // email đang saving
  // Local member emails (optimistic update)
  const [memberEmails, setMemberEmails] = React.useState<string[]>(p.memberEmails || []);
  const [memberNames, setMemberNames] = React.useState<string[]>(p.memberNames || []);

  React.useEffect(() => {
    setMemberEmails(p.memberEmails || []);
    setMemberNames(p.memberNames || []);
  }, [p.memberEmails, p.memberNames]);

  const currentWeekNumber = getISOWeekNumber(new Date());
  let modifiedDate = p.modifiedAt ? new Date(p.modifiedAt) : null;
  const latestWorklogDateStr = ctx.projectLatestWorklogMap?.[p.id];
  if (latestWorklogDateStr) {
    const wDate = new Date(latestWorklogDateStr);
    if (!modifiedDate || wDate > modifiedDate) {
      modifiedDate = wDate;
    }
  }
  const modifiedWeek = modifiedDate ? getISOWeekNumber(modifiedDate) : null;
  const hasMetadataUpdate = ctx.timeFilterMode === "year"
    ? (modifiedWeek === currentWeekNumber && modifiedDate?.getFullYear() === new Date().getFullYear())
    : (modifiedWeek === ctx.currentWeek && modifiedDate?.getFullYear() === ctx.currentYear);
  const hasWorklogUpdate = ctx.worklogProjectIds?.has(p.id) ?? false;
  const isCurrentWeek = hasMetadataUpdate || hasWorklogUpdate;

  const handleOpenProject = React.useCallback(() => {
    if (onOpenProject) {
      onOpenProject(p);
      return;
    }

    navigate(`/projects/${p.id}`, { state: { breadcrumbLabel: p.title } });
  }, [navigate, onOpenProject, p]);

  // ── Open member panel: load people list (role-scoped) on first open ──────
  const openMemberPanel = React.useCallback(async () => {
    setShowMemberPanel(true);
    if (allPeople.length > 0) return; // already loaded
    setLoadingPeople(true);
    try {
      const deptRepo = new DepartmentRepository(ctx.context);
      const userEmail = (ctx.context.pageContext.user?.email || "").toLowerCase();
      const role = ctx.scopeInfo?.role;

      const employees = await deptRepo.getAllEmployees();

      let allowedEmails: Set<string> | null = null;

      if (role === SRMRole.Manager) {
        // Manager: toàn bộ nhân viên TVGP + phòng con
        const centerEmails = await deptRepo.getCenterEmails();
        allowedEmails = new Set(centerEmails);
      } else if (role === SRMRole.UnitManager) {
        // UnitManager: chỉ nhân viên trong phòng mình
        const profile = await deptRepo.getEmployeeProfile(userEmail);
        if (profile?.deptCode) {
          const deptEmails = await deptRepo.getEmailsByDeptCode(profile.deptCode);
          allowedEmails = new Set(deptEmails);
        }
      }

      let filtered = allowedEmails
        ? employees.filter(e => allowedEmails!.has(e.email))
        : employees;

      // Manager không được tự add mình vào Members
      if (role === SRMRole.Manager) {
        filtered = filtered.filter(e => e.email.toLowerCase() !== userEmail);
      }

      setAllPeople(filtered.map(e => ({ name: e.name, email: e.email })));
    } catch {
      // silently fail — panel still shows with empty list
    } finally {
      setLoadingPeople(false);
    }
  }, [ctx.context, ctx.scopeInfo, allPeople.length]);

  // ── Add / Remove member ───────────────────────────────────────────────────
  const toggleMember = React.useCallback(async (email: string, name: string, isAdding: boolean) => {
    setSavingMember(email);
    const newEmails = isAdding
      ? [...memberEmails, email]
      : memberEmails.filter(e => e !== email);
    const newNames = isAdding
      ? [...memberNames, name]
      : memberNames.filter((_, i) => memberEmails[i] !== email);

    // Optimistic update
    setMemberEmails(newEmails);
    setMemberNames(newNames);

    try {
      const payload = buildPayload(p, newEmails);
      const updated = await ctx.service.update(p.id, payload, ctx.currentUser.email || "", isAdding
        ? `Thêm thành viên: ${name}`
        : `Xóa thành viên: ${name}`
      );
      ctx.updateProjectInList(updated.id, { memberEmails: updated.memberEmails, memberNames: updated.memberNames });
    } catch {
      // Rollback on error
      setMemberEmails(memberEmails);
      setMemberNames(memberNames);
    } finally {
      setSavingMember(null);
    }
  }, [ctx, p, memberEmails, memberNames]);

  // ── Available people not yet in project ──────────────────────────────────
  const availablePeople = React.useMemo(() =>
    allPeople.filter(person => !memberEmails.includes(person.email)),
    [allPeople, memberEmails]
  );

  return (
    <div
      className={`${styles.card} ${isHighlighted ? styles.cardHighlighted : ""}`}
      data-project-id={p.id}
    >
      {/* ── Top bar: Mã nội bộ + Sync button ── */}
      <div className={styles.cardTopBar}>
        <div className={styles.cardCodes}>
          <button
            type="button"
            className={`${styles.internalCode} ${styles.internalCodeLink}`}
            onClick={handleOpenProject}
            title={`Xem chi tiết dự án (${p.internalCode})`}
          >
            {p.internalCode || "—"}
          </button>
          <ProjectCodeBadge
            project={p}
            onClick={handleOpenProject}
          />
        </div>
        {canEdit && onSyncClick && (
          <button
            type="button"
            className={styles.syncBtn}
            onClick={(e) => {
              e.stopPropagation();
              onSyncClick(p);
            }}
          >
            <Icon iconName="Sync" />
            <span>Đồng bộ</span>
          </button>
        )}
      </div>

      {/* ── Title ── */}
      <div className={styles.cardTitle}>
        {p.title}
      </div>

      {/* ── Info grid (2 columns) ── */}
      <div className={styles.cardGrid}>
        <div className={styles.cardField}>
          <span className={styles.fieldLabel}>Mã Công Ty</span>
          {p.projectCode || trackingToken ? (
            <button
              type="button"
              className={`${styles.fieldValue} ${styles.fieldValueLink}`}
              onClick={handleOpenProject}
              title={`Xem chi tiết (${p.projectCode || trackingToken})`}
            >
              {p.projectCode || trackingToken}
            </button>
          ) : (
            <span className={styles.fieldValue}>—</span>
          )}
        </div>
        <div className={styles.cardField}>
          <span className={styles.fieldLabel}>Giai đoạn</span>
          <span className={styles.fieldValue}>{p.milestoneTitle || "—"}</span>
        </div>

        <div className={styles.cardField}>
          <span className={`${styles.fieldLabel} ${styles.fieldLabelMuted}`}>Bắt đầu</span>
          <span className={styles.fieldValue}>
            {p.startDate ? new Date(p.startDate).toLocaleDateString("vi-VN") : "—"}
          </span>
        </div>
        <div className={styles.cardField}>
          <span className={styles.fieldLabel}>Kết quả dự án</span>
          <span className={styles.fieldValue}>{p.statusTitle || "—"}</span>
        </div>
        {p.description && (
          <div className={`${styles.cardField} ${styles.fieldFullWidth}`}>
            <span className={styles.fieldLabel}>Mô tả dự án</span>
            <span className={styles.fieldValue}>{p.description}</span>
          </div>
        )}
        <div className={styles.cardField}>
          <span className={styles.fieldLabel}>Ngân sách</span>
          <span className={styles.fieldValue}>
            {typeof p.budget === "number" ? p.budget.toLocaleString("vi-VN") : "—"}
          </span>
        </div>

        <div className={styles.cardField}>
          <span className={styles.fieldLabel}>Khách hàng</span>
          <span className={styles.fieldValue}>{p.customer || "—"}</span>
        </div>
        <div className={styles.cardField}>
          <span className={styles.fieldLabel}>BU</span>
          <span className={styles.fieldValue}>{p.businessUnitCode || "—"}</span>
        </div>

        <div className={styles.cardField}>
          <span className={`${styles.fieldLabel} ${styles.fieldLabelMuted}`}>AM</span>
          <span className={styles.fieldValue}>
            {matchEmployeeName(p.am, employees || []) || formatProjectPerson(p.am) || "—"}
          </span>
        </div>
        <div className={styles.cardField}>
          <span className={styles.fieldLabel}>Phụ trách</span>
          <span className={styles.fieldValue}>{p.leaderName || "—"}</span>
        </div>

        {/* ── Thành viên — clickable to open panel ── */}
        <div className={`${styles.cardField} ${styles.fieldFullWidth}`}>
          <span className={styles.fieldLabel}>Thành viên</span>
          {canManageMembers ? (
            <button
              type="button"
              className={styles.memberTrigger}
              onClick={(e) => { e.stopPropagation(); void openMemberPanel(); }}
              aria-expanded={showMemberPanel}
              aria-controls="member-panel"
            >
              {memberNames && memberNames.length > 0
                ? memberNames.join(", ")
                : <span className={styles.memberPlaceholder}>Chưa có thành viên — Bấm để thêm</span>
              }
              <Icon iconName="ChevronDown" className={styles.memberTriggerIcon} aria-hidden="true" />
            </button>
          ) : (
            <span className={styles.fieldValue}>
              {memberNames && memberNames.length > 0 ? memberNames.join(", ") : "—"}
            </span>
          )}
        </div>
      </div>

      {/* ── Member Panel (inline dropdown) ── */}
      {showMemberPanel && (
        <div className={styles.memberPanel} onClick={(e) => e.stopPropagation()}>
          <div className={styles.memberPanelHeader}>
            <span>Thành viên dự án</span>
            <button
              type="button"
              className={styles.memberPanelClose}
              onClick={() => setShowMemberPanel(false)}
              aria-label="Đóng bảng thành viên"
            >
              <Icon iconName="Cancel" aria-hidden="true" />
            </button>
          </div>

          {loadingPeople ? (
            <div className={styles.memberPanelLoading}>
              <Icon iconName="ProgressRingDots" />
              <span>Đang tải...</span>
            </div>
          ) : (
            <div className={styles.memberPanelList}>
              {/* Current members — with X to remove */}
              {memberEmails.map((email, idx) => (
                <div key={email} className={styles.memberRow}>
                  <span className={styles.memberName}>
                    {memberNames[idx] || email}
                  </span>
                  <button
                    type="button"
                    className={styles.memberBtnRemove}
                    disabled={savingMember === email}
                    onClick={() => void toggleMember(email, memberNames[idx] || email, false)}
                    title="Xoá khỏi dự án"
                  >
                    {savingMember === email
                      ? <Icon iconName="ProgressRingDots" />
                      : <Icon iconName="Cancel" />
                    }
                  </button>
                </div>
              ))}

              {/* Divider if both lists have items */}
              {memberEmails.length > 0 && availablePeople.length > 0 && (
                <div className={styles.memberDivider} />
              )}

              {/* Available people — with + to add */}
              {availablePeople.map(person => (
                <div key={person.email} className={styles.memberRow}>
                  <span className={`${styles.memberName} ${styles.memberNameAvailable}`}>
                    {person.name}
                  </span>
                  <button
                    type="button"
                    className={styles.memberBtnAdd}
                    disabled={savingMember === person.email}
                    onClick={() => void toggleMember(person.email, person.name, true)}
                    title="Thêm vào dự án"
                  >
                    {savingMember === person.email
                      ? <Icon iconName="ProgressRingDots" />
                      : <Icon iconName="Add" />
                    }
                  </button>
                </div>
              ))}

              {allPeople.length === 0 && !loadingPeople && (
                <p className={styles.memberEmpty}>Không có nhân sự nào.</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ── Modified timestamp ── */}
      {modifiedDate && (
        <div className={styles.cardModified}>
          <span
            className={`${styles.weekBadge} ${isCurrentWeek ? styles.weekBadgeCurrent : styles.weekBadgeOld}`}
          >
            Tuần {modifiedWeek}
          </span>
          <span className={styles.modifiedTime}>
            {modifiedDate.toLocaleDateString("vi-VN", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
            })}{" "}
            {modifiedDate.toLocaleTimeString("vi-VN", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </span>
        </div>
      )}

      {/* ── Action buttons ── */}
      <div className={styles.cardActions}>
        <button
          type="button"
          className={styles.actionBtnView}
          onClick={handleOpenProject}
        >
          <Icon iconName="View" />
          <span>Xem</span>
        </button>

        {canEdit && (
          <>
            <div className={styles.actionDivider} />
            <button
              type="button"
              className={styles.actionBtnEdit}
              onClick={() => {
                if (onEditClick) {
                  onEditClick(p);
                } else {
                  navigate(`/projects/edit/${p.id}`);
                }
              }}
            >
              <Icon iconName="Edit" />
              <span>Sửa</span>
            </button>
            {(ctx.isManager || (ctx.isUnitManager && !isCrossDept)) && (
              <>
                <div className={styles.actionDivider} />
                <button
                  type="button"
                  className={styles.actionBtnDelete}
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteConfirmOpen(true);
                  }}
                >
                  <Icon iconName="Delete" />
                  <span>Xoá</span>
                </button>
              </>
            )}
          </>
        )}
      </div>

      {/* ── Confirm Dialog Xoá ── */}
      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Xoá dự án"
        subText={`Bạn có chắc muốn xóa dự án "${p.title}" không?`}
        confirmLabel="Xoá dự án"
        cancelLabel="Huỷ"
        onConfirm={async () => {
          setDeleteConfirmOpen(false);
          await ctx.handleDelete(p.id);
        }}
        onCancel={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
};

export default ProjectMobileCard;
