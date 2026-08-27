import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { TextField, PrimaryButton, DefaultButton } from "@fluentui/react";
import { Modal, Spinner } from "@core/ui";
import {
  SharePointSupportTeamRepository,
  SupportTeamRepositoryMock,
  SharePointTssEmployeeRepository,
  TssEmployeeRepositoryMock,
} from "@features/supportOrganization/repositories";
import { TEAM_MEMBER_ROLES, TSS_ROLES } from "@features/supportOrganization/constants";
import { IMockUserOption } from "../types";
import { MOCK_USER_SESSION_KEY, MOCK_USER_URL_PARAM } from "../constants";
import styles from "./MockUserSwitcher.module.scss";

export interface IMockUserSwitcherProps {
  context: WebPartContext;
  isSharePointLive: boolean;
  currentMockEmail: string | null;
  onDismiss: () => void;
}

export const MockUserSwitcher: React.FC<IMockUserSwitcherProps> = ({
  context,
  isSharePointLive,
  currentMockEmail,
  onDismiss,
}) => {
  const [searchEmail, setSearchEmail] = React.useState("");
  const [mockUsers, setMockUsers] = React.useState<IMockUserOption[]>([]);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    const loadMockUsers = async (): Promise<void> => {
      try {
        const teamRepo = isSharePointLive
          ? new SharePointSupportTeamRepository(context)
          : new SupportTeamRepositoryMock();
        const employeeRepo = isSharePointLive
          ? new SharePointTssEmployeeRepository(context)
          : new TssEmployeeRepositoryMock();

        const options: IMockUserOption[] = [];
        const seenEmails = new Set<string>();

        const [teams, allEmployees] = await Promise.all([teamRepo.getAllTeams(), employeeRepo.getAll()]);

        for (const employee of allEmployees) {
          if (employee.tssRole !== TSS_ROLES.SYSTEM_ADMIN || !employee.email) continue;
          const emailLower = employee.email.trim().toLowerCase();
          if (seenEmails.has(emailLower)) continue;
          seenEmails.add(emailLower);
          options.push({
            email: emailLower,
            displayName: `${employee.displayName} (Quản trị hệ thống)`,
            description: "Toàn quyền quản trị TSS",
            role: "SystemAdmin",
          });
        }

        for (const team of teams) {
          if (team.status !== "Active") continue;
          const members = await teamRepo.getTeamMembers(team.id);
          const leaders = members.filter(
            (member) => member.roleInTeam === TEAM_MEMBER_ROLES.PRIMARY_LEADER && member.status === "Active",
          );
          for (const leader of leaders) {
            const employee = allEmployees.find((emp) => emp.employeeId === leader.employeeId);
            if (!employee?.email) continue;
            const emailLower = employee.email.trim().toLowerCase();
            if (seenEmails.has(emailLower)) continue;
            seenEmails.add(emailLower);
            options.push({
              email: emailLower,
              displayName: `${employee.displayName} (${team.teamCode})`,
              description: `Trưởng nhóm: ${team.teamName}`,
              role: "TeamLeader",
            });
          }
        }

        setMockUsers(options);
      } catch (err) {
        console.error("[TSS] Failed to load dynamic mock users:", err);
      } finally {
        setLoading(false);
      }
    };

    void loadMockUsers();
  }, [context, isSharePointLive]);

  const handleSwitchUser = (email: string): void => {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(MOCK_USER_SESSION_KEY, email);
    }
    const url = new URL(window.location.href);
    url.searchParams.set(MOCK_USER_URL_PARAM, email);

    if (window.location.hash.indexOf("?") > -1) {
      const hashPart = window.location.hash.substring(0, window.location.hash.indexOf("?"));
      const searchPart = window.location.hash.substring(window.location.hash.indexOf("?"));
      const hashParams = new URLSearchParams(searchPart);
      hashParams.set(MOCK_USER_URL_PARAM, email);
      window.location.hash = `${hashPart}?${hashParams.toString()}`;
    } else if (window.location.hash) {
      window.location.hash = `${window.location.hash}?${MOCK_USER_URL_PARAM}=${email}`;
    }

    window.location.href = url.toString();
  };

  const handleCustomSwitch = (): void => {
    let trimmed = searchEmail.trim();
    if (!trimmed) return;
    if (!trimmed.includes("@")) {
      trimmed = `${trimmed}@ctin.vn`;
    }
    handleSwitchUser(trimmed);
  };

  const getInitials = (name: string): string => {
    const parts = name.split(" ");
    if (parts.length >= 2) {
      return (parts[parts.length - 2][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const filteredMockUsers = mockUsers.filter(
    (user) =>
      user.email.toLowerCase().includes(searchEmail.toLowerCase()) ||
      user.displayName.toLowerCase().includes(searchEmail.toLowerCase()),
  );

  return (
    <Modal
      isOpen={true}
      onClose={onDismiss}
      title="Đổi User Giả Lập"
      size="medium"
      footer={
        <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
          <DefaultButton text="Đóng" onClick={onDismiss} styles={{ root: { borderRadius: 4 } }} />
        </div>
      }
    >
      <div className={styles.switcherContent}>
        <div className={styles.searchWrapper}>
          <TextField
            placeholder="Nhập tên, email (bỏ qua @ctin.vn nếu cần)..."
            value={searchEmail}
            onChange={(_, val) => setSearchEmail(val || "")}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCustomSwitch();
            }}
            className={styles.searchInput}
          />
          <PrimaryButton
            text="Áp dụng"
            onClick={handleCustomSwitch}
            disabled={!searchEmail.trim()}
            styles={{ root: { borderRadius: 4 } }}
          />
        </div>

        <span className={styles.label}>Danh sách tài khoản quản trị / trưởng nhóm</span>
        <div className={styles.userGrid}>
          {loading ? (
            <div style={{ display: "flex", justifyContent: "center", padding: "20px 0", width: "100%" }}>
              <Spinner size="medium" label="Đang tải danh sách tài khoản thực tế..." />
            </div>
          ) : filteredMockUsers.length === 0 ? (
            <div style={{ padding: "10px 0", color: "#605e5c", textAlign: "center", width: "100%" }}>
              Không tìm thấy tài khoản nào khớp với từ khóa.
            </div>
          ) : (
            filteredMockUsers.map((user) => {
              const isActive = user.email === currentMockEmail;
              return (
                <div
                  key={user.email}
                  className={`${styles.userCard} ${isActive ? styles.userCardActive : ""}`}
                  onClick={() => handleSwitchUser(user.email)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") handleSwitchUser(user.email);
                  }}
                >
                  <div className={styles.avatar}>{getInitials(user.displayName)}</div>
                  <div className={styles.info}>
                    <div className={styles.name}>{user.displayName}</div>
                    <div className={styles.email}>{user.email}</div>
                    <div className={styles.description}>{user.description}</div>
                  </div>
                  {isActive && <span className={styles.activeBadge}>Đang dùng</span>}
                </div>
              );
            })
          )}
        </div>
      </div>
    </Modal>
  );
};
