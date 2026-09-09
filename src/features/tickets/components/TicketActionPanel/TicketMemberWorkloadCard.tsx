import * as React from "react";
import { Icon } from "@fluentui/react/lib/Icon";
import styles from "../../styles/TicketActionPanel.module.scss";

export interface ITeamMemberWorkload {
  userId: number | string;
  userName: string;
  userEmail?: string;
  /** Raw team role from ADM, e.g. PrimaryLeader or Member. */
  roleInTeam?: string;
  activeTicketCount: number;
  waitingTicketCount?: number;
  slaRiskCount?: number;
  totalOpenTickets?: number;
  teamId?: number | string;
  supportTeamId?: number | string;
  isActive?: boolean;
}

export interface ITicketMemberWorkloadCardProps {
  members: readonly ITeamMemberWorkload[];
  selectedPrimaryAssigneeId?: number | string;
  onSelectMember?(userId: number | string): void;
}

const matchesMemberIdentity = (member: ITeamMemberWorkload, identity: number | string | undefined): boolean => {
  const normalizedIdentity = String(identity ?? "").trim().toLocaleLowerCase();
  if (!normalizedIdentity) return false;
  return [String(member.userId), member.userEmail || ""]
    .map((value) => value.trim().toLocaleLowerCase())
    .some((value) => value === normalizedIdentity);
};

export const TicketMemberWorkloadCard: React.FC<ITicketMemberWorkloadCardProps> = ({
  members,
  selectedPrimaryAssigneeId,
  onSelectMember,
}) => {
  const activeMembers = React.useMemo(() => members.filter((m) => m.isActive !== false), [members]);

  const handleKeyDown = (event: React.KeyboardEvent, userId: number | string) => {
    if (event.key === "Enter" || event.key === " " || event.keyCode === 13 || event.keyCode === 32) {
      event.preventDefault();
      onSelectMember?.(userId);
    }
  };

  if (activeMembers.length === 0) return null;

  return (
    <div className={styles.workloadContainer}>
      <label className={styles.fieldLabel}>Tải công việc của chuyên viên</label>
      <div className={styles.workloadGrid}>
        {activeMembers.map((member) => {
          const isSelected = matchesMemberIdentity(member, selectedPrimaryAssigneeId);
          const totalTickets = member.totalOpenTickets ?? (member.activeTicketCount + (member.waitingTicketCount ?? 0));
          return (
            <div
              key={member.userId}
              className={`${styles.workloadCard} ${isSelected ? styles.workloadCardSelected : ""}`}
              onClick={() => onSelectMember?.(member.userId)}
              onKeyDown={(e) => handleKeyDown(e, member.userId)}
              tabIndex={0}
              role="button"
              aria-pressed={isSelected}
              aria-label={`${member.userName}, ${isSelected ? "đã chọn, " : ""}${member.activeTicketCount} phiếu đang xử lý`}
            >
              <div className={styles.workloadCardHeader}>
                <div className={styles.memberAvatar}>
                  <Icon iconName="Contact" />
                </div>
                <div className={styles.memberInfo}>
                  <strong className={styles.memberName}>{member.userName}</strong>
                  {!isSelected && (
                    <span className={styles.memberTickets}>
                      {member.activeTicketCount} phiếu đang xử lý
                      {member.slaRiskCount ? ` · ${member.slaRiskCount} rủi ro SLA` : ""}
                    </span>
                  )}
                </div>
              </div>
              {isSelected && (
                <div className={styles.cardWorkloadMetrics}>
                  <div className={styles.metricItem}>
                    <span>Đang xử lý:</span> <strong>{member.activeTicketCount}</strong>
                  </div>
                  <div className={styles.metricItem}>
                    <span>Đang chờ:</span> <strong>{member.waitingTicketCount ?? 0}</strong>
                  </div>
                  <div className={styles.metricItem}>
                    <span>Rủi ro SLA:</span>{" "}
                    <strong className={member.slaRiskCount ? styles.textWarning : ""}>
                      {member.slaRiskCount ?? 0}
                    </strong>
                  </div>
                  <div className={styles.metricItem}>
                    <span>Tổng:</span> <strong>{totalTickets}</strong>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
