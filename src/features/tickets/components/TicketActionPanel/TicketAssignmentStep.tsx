import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert";
import { Modal } from "@core/ui/Modal";
import type { ITicket } from "../../models/ITicket";
import { TicketMemberWorkloadCard, type ITeamMemberWorkload } from "./TicketMemberWorkloadCard";
import { useTicketAssignmentVM, type IAssignmentFormValues } from "../../viewmodels/useTicketAssignmentVM";
import styles from "./TicketActionPanel.module.scss";

export interface ITicketAssignmentStepProps {
  ticket: ITicket;
  availableTeams: readonly { value: string; label: string }[];
  teamMembers?: readonly ITeamMemberWorkload[];
  proposedTeamId?: number | string;
  onBackToTriage(): void;
  onSubmitAssignment(values: IAssignmentFormValues): Promise<void> | void;
}

export const TicketAssignmentStep: React.FC<ITicketAssignmentStepProps> = ({
  ticket,
  availableTeams,
  teamMembers = [],
  proposedTeamId,
  onBackToTriage,
  onSubmitAssignment,
}) => {
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);

  const vm = useTicketAssignmentVM({
    ticket,
    availableTeams,
    teamMembers,
    proposedTeamId,
    onSubmitAssignment,
  });

  const selectedTeamLabel = React.useMemo(() => {
    const found = availableTeams.find((t) => String(t.value) === String(vm.values.assignedTeamId));
    return found ? found.label : "Chưa chọn";
  }, [availableTeams, vm.values.assignedTeamId]);

  const selectedAssigneeLabel = React.useMemo(() => {
    const found = teamMembers.find((m) => String(m.userId) === String(vm.values.primaryAssigneeId));
    return found ? found.userName : "Chưa chọn";
  }, [teamMembers, vm.values.primaryAssigneeId]);

  const selectedCollaboratorNames = React.useMemo(() => {
    if (vm.values.collaboratorIds.length === 0) return "Chưa chọn";
    return teamMembers
      .filter((m) => vm.values.collaboratorIds.some((id) => String(id) === String(m.userId)))
      .map((m) => m.userName)
      .join(", ");
  }, [teamMembers, vm.values.collaboratorIds]);

  const primaryAssigneeOptions = React.useMemo(() => {
    return vm.filteredTeamMembers.map((m) => ({
      value: String(m.userId),
      label: `${m.userName} — ${m.activeTicketCount} Ticket đang xử lý${m.slaRiskCount ? ` (${m.slaRiskCount} rủi ro SLA)` : ""}`,
    }));
  }, [vm.filteredTeamMembers]);

  const handleConfirmAndSubmit = async (): Promise<void> => {
    setIsConfirmOpen(false);
    await vm.submitAssignment();
  };

  return (
    <div className={styles.stepContentBox}>
      <div className={styles.triageStepCard}>
        <h5>2. Phân công Chuyên viên</h5>

        <div className={styles.formGrid}>
          {/* Nhóm xử lý chính (Prefill từ Triage) */}
          <div className={styles.fieldBlock}>
            <DropdownField
              disabled={vm.isSubmitting}
              error={vm.errors.assignedTeamId}
              label="Nhóm xử lý chính"
              onChange={(val) => vm.updateField("assignedTeamId", val || "")}
              options={[...availableTeams]}
              placeholder="Chọn nhóm hỗ trợ xử lý..."
              required
              searchable
              value={String(vm.values.assignedTeamId)}
            />
          </div>

          {/* Người xử lý chính (Primary Assignee) */}
          <div className={styles.fieldBlock}>
            <DropdownField
              disabled={vm.isSubmitting || !vm.values.assignedTeamId}
              error={vm.errors.primaryAssigneeId}
              label="Người xử lý chính (Primary Assignee)"
              onChange={(val) => vm.updateField("primaryAssigneeId", val || "")}
              options={primaryAssigneeOptions}
              placeholder={
                !vm.values.assignedTeamId
                  ? "Vui lòng chọn nhóm xử lý trước..."
                  : primaryAssigneeOptions.length === 0
                  ? "Không có chuyên viên khả dụng"
                  : "Chọn chuyên viên xử lý chính..."
              }
              required
              searchable
              value={String(vm.values.primaryAssigneeId)}
            />
          </div>

          {/* Cảnh báo & Ô nhập Lý do thay đổi nhóm khi chọn khác kết quả Triage */}
          {vm.isTeamChanged && (
            <div className={styles.fullWidth}>
              <InlineAlert
                type="warning"
                message="Bạn đang chọn nhóm khác với kết quả phân loại từ bước Triage."
              />
              <div style={{ marginTop: 8 }}>
                <CustomTextField
                  disabled={vm.isSubmitting}
                  error={vm.errors.teamChangeReason}
                  label="Lý do thay đổi nhóm"
                  onChange={(val) => vm.updateField("teamChangeReason", val)}
                  placeholder="Nhập lý do thay đổi nhóm hỗ trợ xử lý..."
                  required
                  value={vm.values.teamChangeReason || ""}
                />
              </div>
            </div>
          )}

          {/* Trường Chọn Người phối hợp (Collaborators - Multi-select) */}
          <div className={styles.fullWidth}>
            <label className={styles.fieldLabel}>Người phối hợp (Collaborators)</label>
            <div className={styles.collaboratorBox}>
              {vm.availableCollaborators.length === 0 ? (
                <div className={styles.emptyCollaboratorText}>
                  {!vm.values.assignedTeamId
                    ? "Vui lòng chọn nhóm xử lý trước..."
                    : "Không có chuyên viên khả dụng khác để phối hợp trong nhóm."}
                </div>
              ) : (
                <div className={styles.collaboratorCheckGrid}>
                  {vm.availableCollaborators.map((member) => {
                    const isChecked = vm.values.collaboratorIds.some(
                      (id) => String(id) === String(member.userId)
                    );
                    return (
                      <label
                        key={member.userId}
                        className={`${styles.collaboratorCheckItem} ${
                          isChecked ? styles.collaboratorChecked : ""
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          disabled={vm.isSubmitting}
                          onChange={(e) => {
                            if (e.target.checked) {
                              vm.updateField("collaboratorIds", [
                                ...vm.values.collaboratorIds,
                                member.userId,
                              ]);
                            } else {
                              vm.updateField(
                                "collaboratorIds",
                                vm.values.collaboratorIds.filter(
                                  (id) => String(id) !== String(member.userId)
                                )
                              );
                            }
                          }}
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

        {/* Thẻ hiển thị Tải công việc chuyên viên (Workload Card) */}
        <TicketMemberWorkloadCard
          members={vm.filteredTeamMembers}
          selectedPrimaryAssigneeId={vm.values.primaryAssigneeId}
          onSelectMember={(userId) => vm.updateField("primaryAssigneeId", userId)}
        />
      </div>

      {/* Sticky Footer Action Bar */}
      <div className={styles.stickyFooter}>
        <ActionButton
          disabled={vm.isSubmitting}
          iconName="Edit"
          label="Chỉnh lại phân loại"
          onClick={onBackToTriage}
          variant="ghost"
        />
        <ActionButton
          disabled={!vm.isValidToSubmit || vm.isSubmitting}
          iconName="AddGroup"
          label={vm.isSubmitting ? "Đang gán..." : "Xác nhận phân công"}
          loading={vm.isSubmitting}
          onClick={() => setIsConfirmOpen(true)}
          variant="full"
        />
      </div>

      {/* Confirmation Modal */}
      {isConfirmOpen && (
        <Modal
          isOpen={isConfirmOpen}
          onClose={() => setIsConfirmOpen(false)}
          title="Xác nhận Phân công Ticket"
          size="medium"
        >
          <div style={{ padding: "8px 4px" }}>
            <p style={{ margin: "0 0 12px", color: "#475569", fontSize: 13 }}>
              Vui lòng kiểm tra lại thông tin phân công cho Ticket{" "}
              <strong>{ticket.ticketNumber || `#${ticket.id}`}</strong> trước khi ghi nhận:
            </p>

            <dl className={styles.confirmDetails}>
              <div className={styles.confirmRow}>
                <dt>Mã Ticket:</dt>
                <dd>{ticket.ticketNumber || `#${ticket.id}`}</dd>
              </div>
              <div className={styles.confirmRow}>
                <dt>Nhóm xử lý chính:</dt>
                <dd>{selectedTeamLabel}</dd>
              </div>
              {vm.isTeamChanged && (
                <div className={styles.confirmRow}>
                  <dt>Lý do đổi nhóm:</dt>
                  <dd>{vm.values.teamChangeReason || "Chưa nhập"}</dd>
                </div>
              )}
              <div className={styles.confirmRow}>
                <dt>Người xử lý chính:</dt>
                <dd>{selectedAssigneeLabel}</dd>
              </div>
              <div className={styles.confirmRow}>
                <dt>Người phối hợp:</dt>
                <dd>{selectedCollaboratorNames}</dd>
              </div>
              <div className={styles.confirmRow}>
                <dt>Trạng thái sau thao tác:</dt>
                <dd style={{ color: "#0078d4" }}>Assigned (Đã phân công)</dd>
              </div>
            </dl>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 16 }}>
              <ActionButton
                disabled={vm.isSubmitting}
                iconName="Undo"
                label="Quay lại"
                onClick={() => setIsConfirmOpen(false)}
                variant="ghost"
              />
              <ActionButton
                disabled={vm.isSubmitting}
                iconName="CheckMark"
                label={vm.isSubmitting ? "Đang xử lý..." : "Xác nhận phân công"}
                loading={vm.isSubmitting}
                onClick={() => void handleConfirmAndSubmit()}
                variant="full"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
