import * as React from "react";
import { Callout, DirectionalHint } from "@fluentui/react/lib/Callout";
import { Icon } from "@fluentui/react/lib/Icon";
import { Spinner, SpinnerSize } from "@fluentui/react/lib/Spinner";
import { SearchBox, useToast } from "@core/ui";
import { useProjectContext } from "../../context/ProjectContext";
import type { IProject, IProjectInput } from "../../models/IProject";
import DepartmentRepository, { SRMRole } from "@core/repositories/DepartmentRepository";
import { safeAction, removeVietnameseTones } from "@core/helper";

interface IProjectMembersCellProps {
  project: IProject;
}

interface IPerson {
  id: number;
  name: string;
  email: string;
}

export const ProjectMembersCell: React.FC<IProjectMembersCellProps> = ({ project }) => {
  const ctx = useProjectContext();
  const toast = useToast();
  
  const [isOpen, setIsOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [allEmployees, setAllEmployees] = React.useState<IPerson[]>([]);
  const [searchQuery, setSearchQuery] = React.useState("");
  const buttonRef = React.useRef<HTMLDivElement>(null);
  const deptRepoRef = React.useRef(new DepartmentRepository(ctx.context));

  const count = project.memberEmails ? project.memberEmails.length : 0;
  const canEdit = ctx.canEditProject(project);
  const canManageMembers = canEdit && (ctx.isManager || ctx.isUnitManager);

  // Track current user & leader role to enforce self-manage rules
  const [currentUserEmail, setCurrentUserEmail] = React.useState("");
  const [currentUserRole, setCurrentUserRole] = React.useState<SRMRole | null>(null);
  const [leaderRole, setLeaderRole] = React.useState<SRMRole | null>(null);

  const toggleCallout = React.useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setIsOpen(!isOpen);
  }, [isOpen]);

  const closeCallout = React.useCallback(() => {
    setIsOpen(false);
  }, []);

  // Tải danh sách nhân viên (scoped by role) 1 lần duy nhất khi mở callout
  React.useEffect(() => {
    if (isOpen && allEmployees.length === 0) {
      setLoading(true);
      (async () => {
        try {
          const repo = deptRepoRef.current;
          const userEmail = (ctx.context.pageContext.user?.email || "").toLowerCase();
          const [employees, role] = await Promise.all([
            repo.getAllEmployees(),
            repo.getUserSRMRole(userEmail),
          ]);

          let allowedEmails: Set<string> | null = null;
          if (role === SRMRole.Manager) {
            const centerEmails = await repo.getCenterEmails();
            allowedEmails = new Set(centerEmails);
          } else if (role === SRMRole.UnitManager) {
            const profile = await repo.getEmployeeProfile(userEmail);
            if (profile?.deptCode) {
              const deptEmails = await repo.getEmailsByDeptCode(profile.deptCode);
              allowedEmails = new Set(deptEmails);
            }
          }

          let filtered = allowedEmails
            ? employees.filter((e) => allowedEmails!.has(e.email))
            : employees;

          // Manager không được tự add mình vào Members
          if (role === SRMRole.Manager) {
            filtered = filtered.filter(e => e.email.toLowerCase() !== userEmail);
          }

          setCurrentUserEmail(userEmail);
          setCurrentUserRole(role);

          // Nếu là UnitManager thì check role của Leader để biết có được tự add/gỡ mình không
          if (role === SRMRole.UnitManager && project.leaderEmail) {
            const lRole = await repo.getUserSRMRole(project.leaderEmail.toLowerCase());
            setLeaderRole(lRole);
          } else {
            setLeaderRole(null);
          }

          setAllEmployees(filtered);
        } catch (err) {
          console.error("Failed to load employees", err);
          toast.error("Không thể tải danh sách nhân viên");
        } finally {
          setLoading(false);
        }
      })();
    }
  }, [isOpen, allEmployees.length, toast]);

  const filteredEmployees = React.useMemo(() => {
    let list = allEmployees;
    if (searchQuery) {
      const q = removeVietnameseTones(searchQuery.toLowerCase());
      list = list.filter(emp =>
        removeVietnameseTones(emp.name.toLowerCase()).includes(q) ||
        emp.email.toLowerCase().includes(q)
      );
    }
    // �ua th�nh vi�n d� tham gia l�n d?u danh s�ch
    const memberSet = new Set(project.memberEmails || []);
    return [...list].sort((a, b) => {
      const aM = memberSet.has(a.email) ? 0 : 1;
      const bM = memberSet.has(b.email) ? 0 : 1;
      return aM - bM;
    });
  }, [allEmployees, searchQuery, project.memberEmails]);

  // Handle Update Action
  const toggleMember = async (empEmail: string, isAdding: boolean) => {
    if (!canManageMembers) {
      toast.error("Bạn không có quyền sửa thành viên dự án này");
      return;
    }
    
    // Prepare new array
    let newMemberEmails = [...(project.memberEmails || [])];
    if (isAdding) {
      if (!newMemberEmails.includes(empEmail)) newMemberEmails.push(empEmail);
    } else {
      newMemberEmails = newMemberEmails.filter((email) => email !== empEmail);
    }

    const payload: IProjectInput = {
      title: project.title,
      description: project.description,
      startDate: project.startDate || "",
      milestoneId: project.milestoneId,
      currentProgress: project.currentProgress || "",
      statusId: project.statusId,
      budget: project.budget,
      customer: project.customer,
      businessUnitCode: project.businessUnitCode,
      am: project.am,
      technologyIds: project.technologyIds || [],
      leaderEmail: project.leaderEmail,
      memberEmails: newMemberEmails,
    };

    const result = await safeAction(
      () => ctx.service.update(project.id, payload, currentUserEmail, isAdding ? "Thêm thành viên" : "Xóa thành viên"),
      isAdding ? "Thêm thành viên" : "Xóa thành viên",
    );

    if (result.success && result.data) {
      // Cập nhật record cục bộ trên lưới để UI ăn theo
      ctx.updateProjectInList(project.id, { 
        memberEmails: newMemberEmails, 
        memberNames: result.data.memberNames 
      });
      // Component sẽ tự render lại với count mới
    } else {
      toast.error(result.error);
    }
  };

  return (
    <>
      {/* ── Cell Trigger ── */}
      <div 
        ref={buttonRef}
        onClick={toggleCallout} 
        style={{ 
          display: "flex", 
          alignItems: "center", 
          gap: 6, 
          color: canManageMembers ? "#006aad" : "#374151", 
          fontWeight: 600,
          cursor: "pointer",
          userSelect: "none"
        }}
        title={canManageMembers ? "Quản lý thành viên tham gia" : "Xem thành viên dự án"}
      >
        {String(count).padStart(2, "0")} 
        <Icon iconName={isOpen ? "ChevronUp" : "ChevronDown"} style={{ fontSize: 12, marginTop: 2, color: canManageMembers ? "#006aad" : "#9ca3af" }} />
      </div>

      {/* ── Callout Content ── */}
      {isOpen && (
        <Callout
          target={buttonRef.current}
          onDismiss={closeCallout}
          directionalHint={DirectionalHint.bottomLeftEdge}
          setInitialFocus
          styles={{ 
            calloutMain: { padding: 0, width: 300, borderRadius: 8, boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)" } 
          }}
        >
          <div style={{ padding: "8px 12px", borderBottom: "1px solid #e5e7eb", backgroundColor: "#f9fafb", borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
             <h4 style={{ margin: 0, fontSize: 13, color: "#111827" }}>Danh sách thành viên</h4>
          </div>

          {canManageMembers ? (
            /* ── Manager / UnitManager: full picker ── */
            <>
              <div style={{ padding: "6px 8px" }}>
                <SearchBox 
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Tìm kiếm nhân viên..."
                />
              </div>

              <div style={{ maxHeight: 300, overflowY: "auto", padding: "0 8px 8px" }}>
                {loading ? (
                  <div style={{ padding: 20, textAlign: "center", color: "#6b7280" }}>
                    <Spinner size={SpinnerSize.small} label="Đang tải danh sách..." />
                  </div>
                ) : filteredEmployees.length === 0 ? (
                  <div style={{ padding: 20, textAlign: "center", color: "#6b7280", fontSize: 13 }}>
                    Không tìm thấy nhân viên.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {filteredEmployees.map(emp => {
                      const isMember = project.memberEmails?.includes(emp.email);
                      return (
                        <div 
                          key={emp.id}
                          style={{ 
                            display: "flex", 
                            alignItems: "center", 
                            justifyContent: "space-between",
                            padding: "4px 8px",
                            borderRadius: 6,
                            backgroundColor: isMember ? "#f0fdf4" : "transparent",
                            border: `1px solid ${isMember ? "#bbf7d0" : "transparent"}`,
                            transition: "background-color 0.2s"
                          }}
                        >
                          <div style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>
                             <span style={{ fontSize: 12, color: isMember ? "#166534" : "#111827", fontWeight: isMember ? 600 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                               {emp.name}
                             </span>
                             <span style={{ fontSize: 10, color: "#6b7280", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                               {emp.email.split("@")[0]}
                             </span>
                          </div>
                          
                          {(() => {
                            const isSelf = emp.email.toLowerCase() === currentUserEmail;
                            // UnitManager không được tự add/gỡ mình khi Leader là Manager
                            const selfBlocked =
                              isSelf &&
                              currentUserRole === SRMRole.UnitManager &&
                              leaderRole === SRMRole.Manager;
                            if (selfBlocked) return null;
                            return (
                              <button
                                type="button"
                                onClick={() => toggleMember(emp.email, !isMember)}
                                style={{
                                  background: "transparent",
                                  border: "none",
                                  cursor: "pointer",
                                  padding: "4px",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  borderRadius: 4,
                                  color: isMember ? "#ef4444" : "#3b82f6",
                                }}
                                title={isMember ? "Xóa khỏi dự án" : "Thêm vào dự án"}
                              >
                                <Icon iconName={isMember ? "Cancel" : "Add"} style={{ fontSize: 14, fontWeight: "bold" }} />
                              </button>
                            );
                          })()}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            /* ── Employee: read-only – chỉ thấy thành viên của dự án đó ── */
            <div style={{ maxHeight: 240, overflowY: "auto", padding: "8px" }}>
              {count === 0 ? (
                <div style={{ padding: "12px 8px", textAlign: "center", color: "#6b7280", fontSize: 13 }}>
                  Chưa có thành viên nào.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {(project.memberNames || []).map((name, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "5px 8px",
                        borderRadius: 6,
                        backgroundColor: "#f0fdf4",
                        border: "1px solid #bbf7d0",
                      }}
                    >
                      <Icon iconName="Contact" style={{ fontSize: 13, color: "#16a34a", flexShrink: 0 }} />
                      <span style={{ fontSize: 12, color: "#166534", fontWeight: 500 }}>{name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Callout>
      )}
    </>
  );
};
