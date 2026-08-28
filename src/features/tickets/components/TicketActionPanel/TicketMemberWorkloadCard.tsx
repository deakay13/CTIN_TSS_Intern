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

  const selectedMember = React.useMemo(
    () => activeMembers.find((member) => matchesMemberIdentity(member, selectedPrimaryAssigneeId)),
    [activeMembers, selectedPrimaryAssigneeId]
  );

  if (activeMembers.length === 0) return null;

  return (
    <div className={styles.workloadContainer}>
      <label className={styles.fieldLabel}>Tải công việc của chuyên viên</label>
      <div className={styles.workloadGrid}>
        {activeMembers.map((member) => {
          const isSelected = matchesMemberIdentity(member, selectedPrimaryAssigneeId);
          return (
            <div
              key={member.userId}
              className={`${styles.workloadCard} ${isSelected ? styles.workloadCardSelected : ""}`}
              onClick={() => onSelectMember?.(member.userId)}
              tabIndex={0}
              role="button"
            >
              <div className={styles.memberAvatar}>
                <Icon iconName="Contact" />
              </div>
              <div className={styles.memberInfo}>
                <strong className={styles.memberName}>{member.userName}</strong>
                <span className={styles.memberTickets}>
                  {member.activeTicketCount} phiếu đang xử lý
                  {member.slaRiskCount ? ` · ${member.slaRiskCount} rủi ro SLA` : ""}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {selectedMember && (
        <div className={styles.selectedWorkloadSummary}>
          <div className={styles.summaryTitle}>
            <Icon iconName="UserGauge" /> Khối lượng công việc hiện tại của <strong>{selectedMember.userName}</strong>:
          </div>
          <div className={styles.summaryMetrics}>
            <div className={styles.metricItem}>
              <span>Đang xử lý:</span> <strong>{selectedMember.activeTicketCount}</strong>
            </div>
            <div className={styles.metricItem}>
              <span>Đang chờ:</span> <strong>{selectedMember.waitingTicketCount ?? 0}</strong>
            </div>
            <div className={styles.metricItem}>
              <span>Rủi ro SLA:</span> <strong className={selectedMember.slaRiskCount ? styles.textWarning : ""}>{selectedMember.slaRiskCount ?? 0}</strong>
            </div>
            <div className={styles.metricItem}>
              <span>Tổng phiếu đang mở:</span> <strong>{selectedMember.totalOpenTickets ?? selectedMember.activeTicketCount + (selectedMember.waitingTicketCount ?? 0)}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
