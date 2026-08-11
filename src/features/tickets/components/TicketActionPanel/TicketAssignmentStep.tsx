import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert";
import { Modal } from "@core/ui/Modal";
import type { TicketCatalogAdapter } from "../../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../../adapters/TicketRoutingAdapter";
import type { ITicketRoutingRecommendation } from "../../contracts/ITicketDependencyGateways";
import type { ITicket } from "../../models/ITicket";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";
import { TicketMemberWorkloadCard, type ITeamMemberWorkload } from "./TicketMemberWorkloadCard";
import { useTicketAssignmentVM, type IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import styles from "./TicketActionPanel.module.scss";

const EMPTY_TEAM_MEMBERS: readonly ITeamMemberWorkload[] = [];

export interface ITicketAssignmentStepProps {
  ticket: ITicket;
  availableTeams: readonly { value: string; label: string }[];
  teamMembers?: readonly ITeamMemberWorkload[];
  catalogAdapter?: TicketCatalogAdapter;
  routingAdapter?: TicketRoutingAdapter;
  onBackToTriage(): void;
  onSubmitAssignment(values: IAssignmentFormValues): Promise<void> | void;
}

export const TicketAssignmentStep: React.FC<ITicketAssignmentStepProps> = ({
  ticket,
  availableTeams,
  teamMembers: fallbackMembers = EMPTY_TEAM_MEMBERS,
  catalogAdapter,
  routingAdapter,
  onBackToTriage,
  onSubmitAssignment,
}) => {
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const [recommendation, setRecommendation] = React.useState<ITicketRoutingRecommendation>();
  const [isRouting, setIsRouting] = React.useState(false);
  const [routingError, setRoutingError] = React.useState<string>();
  const [routingReloadToken, setRoutingReloadToken] = React.useState(0);
  const routingRequestRef = React.useRef(0);
  const [loadedMembers, setLoadedMembers] = React.useState<readonly ITeamMemberWorkload[]>(fallbackMembers);
  const [isLoadingMembers, setIsLoadingMembers] = React.useState(false);
  const [memberError, setMemberError] = React.useState<string>();
  const memberRequestRef = React.useRef(0);

  React.useEffect(() => {
    const requestId = routingRequestRef.current + 1;
    routingRequestRef.current = requestId;
    setRecommendation(undefined);
    setRoutingError(undefined);
    if (!routingAdapter) {
      setIsRouting(false);
      return;
    }
    setIsRouting(true);
    void routingAdapter.suggestTeam({
      customerKey: ticket.customerSnapshot?.code,
      projectKey: ticket.projectSnapshot?.code,
      technologyKey: ticket.technologyKey,
      region: ticket.region,
      slaKey: ticket.slaSnapshot?.policyCode,
      severity: ticket.severityCode || ticket.severity,
    }).then((result) => {
      if (routingRequestRef.current === requestId) setRecommendation(result);
    }).catch((error: unknown) => {
      if (routingRequestRef.current === requestId) {
        setRoutingError(toTicketUserMessage(error, "Không thể lấy gợi ý nhóm hỗ trợ từ ADM."));
      }
    }).finally(() => {
      if (routingRequestRef.current === requestId) setIsRouting(false);
    });
  }, [routingAdapter, routingReloadToken, ticket]);

  const vm = useTicketAssignmentVM({
    ticket,
    availableTeams,
    teamMembers: loadedMembers,
    proposedTeamId: recommendation?.suggestedTeam?.teamId,
    onSubmitAssignment,
  });

  React.useEffect(() => {
    const requestId = memberRequestRef.current + 1;
    memberRequestRef.current = requestId;
    const teamId = Number(vm.values.assignedTeamId);
    setMemberError(undefined);
    if (!teamId || !catalogAdapter) {
      setLoadedMembers(teamId ? fallbackMembers : []);
      setIsLoadingMembers(false);
      return;
    }
    setLoadedMembers([]);
    setIsLoadingMembers(true);
    void catalogAdapter.loadTeamMembers(teamId).then((members) => {
      if (memberRequestRef.current === requestId) setLoadedMembers(members);
    }).catch((error: unknown) => {
      if (memberRequestRef.current === requestId) {
        setMemberError(toTicketUserMessage(error, "Không thể tải thành viên của nhóm hỗ trợ."));
      }
    }).finally(() => {
      if (memberRequestRef.current === requestId) setIsLoadingMembers(false);
    });
  }, [catalogAdapter, fallbackMembers, vm.values.assignedTeamId]);

  const selectedTeamLabel = availableTeams.find((team) => String(team.value) === String(vm.values.assignedTeamId))?.label || "Chưa chọn";
  const selectedAssigneeLabel = loadedMembers.find((member) => String(member.userId) === String(vm.values.primaryAssigneeId))?.userName || "Chưa chọn";
  const selectedCollaboratorNames = loadedMembers
    .filter((member) => vm.values.collaboratorIds.some((id) => String(id) === String(member.userId)))
    .map((member) => member.userName)
    .join(", ") || "Chưa chọn";
  const primaryAssigneeOptions = vm.filteredTeamMembers.map((member) => ({
    value: String(member.userId),
    label: `${member.userName} — ${member.activeTicketCount} Ticket đang xử lý${member.slaRiskCount ? ` (${member.slaRiskCount} rủi ro SLA)` : ""}`,
  }));

  const suggested = recommendation?.suggestedTeam;

  return (
    <div className={styles.stepContentBox}>
      <div className={styles.triageStepCard}>
        <h5>2. Phân bổ nhân sự</h5>

        <div className={styles.admRecommendationBox} aria-live="polite">
          <div className={styles.recommendHeader}>
            <span>Gợi ý định tuyến ADM:</span>
            <strong>{isRouting ? "Đang tính..." : suggested ? `${suggested.teamName} (${suggested.teamCode})` : "Cần phân bổ thủ công"}</strong>
          </div>
          {suggested && (
            <>
              <div style={{ fontSize: 12, color: "#616161", marginTop: 6 }}>
                Điểm {suggested.totalScore} · Ưu tiên {suggested.highestPriority}
              </div>
              {suggested.matchReasons.length > 0 && (
                <ul className={styles.recommendCriteria}>
                  {suggested.matchReasons.map((reason) => <li key={reason}>{reason}</li>)}
                </ul>
              )}
            </>
          )}
          {recommendation?.conflictReason && <InlineAlert type="warning" message={recommendation.conflictReason} />}
          {routingError && (
            <div>
              <InlineAlert type="warning" message={`${routingError} Bạn vẫn có thể chọn nhóm thủ công.`} />
              <ActionButton iconName="Refresh" label="Thử lại gợi ý" onClick={() => setRoutingReloadToken((value) => value + 1)} variant="ghost" />
            </div>
          )}
        </div>

        <div className={styles.formGrid}>
          <div className={styles.fieldBlock}>
            <DropdownField
              disabled={vm.isSubmitting}
              error={vm.errors.assignedTeamId}
              label="Nhóm xử lý chính"
              onChange={(value) => vm.updateField("assignedTeamId", value || "")}
              options={[...availableTeams]}
              placeholder="Chọn nhóm hỗ trợ xử lý..."
              required
              searchable
              value={String(vm.values.assignedTeamId)}
            />
          </div>
          <div className={styles.fieldBlock}>
            <DropdownField
              disabled={vm.isSubmitting || !vm.values.assignedTeamId || isLoadingMembers}
              error={vm.errors.primaryAssigneeId}
              label="Người xử lý chính (Primary Assignee)"
              onChange={(value) => vm.updateField("primaryAssigneeId", value || "")}
              options={primaryAssigneeOptions}
              placeholder={isLoadingMembers ? "Đang tải thành viên..." : primaryAssigneeOptions.length ? "Chọn người xử lý chính..." : "Không có thành viên khả dụng"}
              required
              searchable
              value={String(vm.values.primaryAssigneeId)}
            />
          </div>

          {memberError && <div className={styles.fullWidth}><InlineAlert type="error" message={memberError} /></div>}
          {vm.isTeamChanged && (
            <div className={styles.fullWidth}>
              <InlineAlert type="warning" message="Bạn đang chọn nhóm khác với gợi ý định tuyến ADM." />
              <div style={{ marginTop: 8 }}>
                <CustomTextField
                  disabled={vm.isSubmitting}
                  error={vm.errors.teamChangeReason}
                  label="Lý do thay đổi nhóm"
                  onChange={(value) => vm.updateField("teamChangeReason", value)}
                  placeholder="Nhập lý do chọn nhóm khác với gợi ý ADM..."
                  required
                  value={vm.values.teamChangeReason || ""}
                />
              </div>
            </div>
          )}

          <div className={styles.fullWidth}>
            <label className={styles.fieldLabel}>Người phối hợp (Collaborators)</label>
            <div className={styles.collaboratorBox}>
              {vm.availableCollaborators.length === 0 ? (
                <div className={styles.emptyCollaboratorText}>Không có thành viên khả dụng khác trong nhóm.</div>
              ) : (
                <div className={styles.collaboratorCheckGrid}>
                  {vm.availableCollaborators.map((member) => {
                    const checked = vm.values.collaboratorIds.some((id) => String(id) === String(member.userId));
                    return (
                      <label key={member.userId} className={`${styles.collaboratorCheckItem} ${checked ? styles.collaboratorChecked : ""}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={vm.isSubmitting}
                          onChange={(event) => vm.updateField("collaboratorIds", event.target.checked
                            ? [...vm.values.collaboratorIds, member.userId]
                            : vm.values.collaboratorIds.filter((id) => String(id) !== String(member.userId)))}
                        />
                        <span>{member.userName}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <TicketMemberWorkloadCard
          members={vm.filteredTeamMembers}
          selectedPrimaryAssigneeId={vm.values.primaryAssigneeId}
          onSelectMember={(userId) => vm.updateField("primaryAssigneeId", userId)}
        />
      </div>

      <div className={styles.stickyFooter}>
        <ActionButton disabled={vm.isSubmitting} iconName="Edit" label="Chỉnh lại phân loại" onClick={onBackToTriage} variant="ghost" />
        <ActionButton
          disabled={!vm.isValidToSubmit || vm.isSubmitting}
          iconName="AddGroup"
          label={vm.isSubmitting ? "Đang phân bổ..." : ticket.assigneeEmail ? "Cập nhật phân bổ" : "Xác nhận phân bổ"}
          loading={vm.isSubmitting}
          onClick={() => setIsConfirmOpen(true)}
          variant="full"
        />
      </div>

      {isConfirmOpen && (
        <Modal isOpen onClose={() => setIsConfirmOpen(false)} title="Xác nhận phân bổ nhân sự" size="medium">
          <div style={{ padding: "8px 4px" }}>
            <dl className={styles.confirmDetails}>
              <div className={styles.confirmRow}><dt>Mã Ticket:</dt><dd>{ticket.ticketNumber || `#${ticket.id}`}</dd></div>
              <div className={styles.confirmRow}><dt>Nhóm xử lý:</dt><dd>{selectedTeamLabel}</dd></div>
              {vm.isTeamChanged && <div className={styles.confirmRow}><dt>Lý do đổi nhóm:</dt><dd>{vm.values.teamChangeReason}</dd></div>}
              <div className={styles.confirmRow}><dt>Người xử lý chính:</dt><dd>{selectedAssigneeLabel}</dd></div>
              <div className={styles.confirmRow}><dt>Người phối hợp:</dt><dd>{selectedCollaboratorNames}</dd></div>
            </dl>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 16 }}>
              <ActionButton disabled={vm.isSubmitting} iconName="Undo" label="Quay lại" onClick={() => setIsConfirmOpen(false)} variant="ghost" />
              <ActionButton
                disabled={vm.isSubmitting}
                iconName="CheckMark"
                label={vm.isSubmitting ? "Đang xử lý..." : "Xác nhận phân bổ"}
                loading={vm.isSubmitting}
                onClick={() => { setIsConfirmOpen(false); void vm.submitAssignment(); }}
                variant="full"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
