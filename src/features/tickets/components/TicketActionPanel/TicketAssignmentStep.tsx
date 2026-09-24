import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import CustomTextField from "@core/ui/fields/CustomTextField";
import { InlineAlert } from "@core/ui/InlineAlert";
import { Modal } from "@core/ui/Modal";
import { ChoiceGroup, type IChoiceGroupOption } from "@fluentui/react";
import { Icon } from "@fluentui/react/lib/Icon";
import { useTicketAssignmentSelectionVM, type ITicketAssignmentStepProps } from "../../viewmodels/useTicketAssignmentSelectionVM";
import styles from "../../styles/TicketActionPanel.module.scss";
export type { ITicketAssignmentStepProps } from "../../viewmodels/useTicketAssignmentSelectionVM";

export const TicketAssignmentStep: React.FC<ITicketAssignmentStepProps> = (props) => {
  const { ticket, onBackToTriage, onInitialLoadComplete } = props;
  const { vm, isOutOfScope, isConfirmOpen, setIsConfirmOpen, routingTaxonomy, routingSelection,
    routingSpecializationOptions, routingTechnologyOptions,
    handleSpecializationChange, handleTechnologyChange, teamOptions,
    assigneeOptions, memberError, isLoadingMembers, selectedScopeLabel,
    effectiveRegionLabel, assigneeSupportRegionLabel, assigneeSupportRegionHint, collaboratorEmptyMessage,
    collaboratorPlaceholderHint,
    isAssignmentReady, selectedTeamLabel, selectedAssigneeLabel, selectedCollaboratorNames,
    employeeFirst, selectedEmployee, employeeOptions, handleEmployeeChange, handleTeamChange, handleModeChange,
    handleAssigneeChange, isCollaboratorSelected, handleCollaboratorChange,
    domainOptions, handleDomainChange, candidatesVM, selectionNotice, selectionError, eligibilityMessage,
    waitingForEmployee, showAssignmentDetails, showTeamDetails, assignmentValues, assignmentRecommendation,
    showNoMatchingTeams, blockingReason, domainError, specializationError, technologyError, isInitialLoading,
  } = useTicketAssignmentSelectionVM(props);

  const assignmentChangeRef = React.useRef(props.onAssignmentChange);
  assignmentChangeRef.current = props.onAssignmentChange;
  React.useEffect(() => {
    assignmentChangeRef.current?.(assignmentValues, isAssignmentReady, assignmentRecommendation);
  }, [
    isAssignmentReady,
    assignmentValues.assignedTeamId,
    assignmentValues.collaboratorIds,
    assignmentValues.primaryAssigneeId,
    assignmentValues.routingDomainKey,
    assignmentValues.routingProjectKey,
    assignmentValues.routingRegion,
    assignmentValues.routingSpecializationKey,
    assignmentValues.routingTechnologyKey,
    assignmentValues.assigneeRegion,
    assignmentValues.teamChangeReason,
    assignmentRecommendation.prompt,
    assignmentRecommendation.title,
    assignmentRecommendation.suggestedTeam?.teamId,
    assignmentRecommendation.suggestedTeam?.teamCode,
    assignmentRecommendation.suggestedTeam?.teamName,
    assignmentRecommendation.suggestedTeam?.eligibleMemberCount,
    assignmentRecommendation.suggestedMember?.userId,
    assignmentRecommendation.suggestedMember?.userName,
    assignmentRecommendation.suggestedMemberIsLeader,
    assignmentRecommendation.matchReasons,
    assignmentRecommendation.isLoading,
    assignmentRecommendation.error,
    assignmentRecommendation.conflictMessage,
    assignmentRecommendation.conflictReason,
  ]);

  React.useEffect(() => {
    if (!isInitialLoading) onInitialLoadComplete?.();
  }, [isInitialLoading, onInitialLoadComplete]);

  const teamField = (
    <div className={employeeFirst ? styles.fullWidth : styles.fieldBlock}>
      <DropdownField
        disabled={vm.isSubmitting}
        error={vm.errors.assignedTeamId}
        label="Nhóm phụ trách"
        onChange={handleTeamChange}
        options={[...teamOptions]}
        placeholder="Chọn nhóm phụ trách..."
        required
        searchable
        value={String(vm.values.assignedTeamId)}
      />
    </div>
  );
  const capabilityFields = (
    <>
      <div className={styles.fullWidth}>
        <div className={styles.routingScopeHeader}>
          <div className={styles.routingScopeTitleGroup}>
            <strong>Tiêu chí tìm nhân sự</strong>
            {effectiveRegionLabel && (
              <span className={styles.ticketScopeBadge}>
                Phạm vi phiếu: {effectiveRegionLabel}
              </span>
            )}
          </div>
          <span>{employeeFirst
            ? "Chọn lĩnh vực để lọc nhân sự phù hợp."
            : "Chọn lĩnh vực; thêm chuyên môn hoặc công nghệ để thu hẹp kết quả."}</span>
        </div>
      </div>
      <div className={styles.fullWidth}>
        <DropdownField disabled={vm.isSubmitting} label="Lĩnh vực" required error={domainError}
          value={routingSelection.domainKey} onChange={handleDomainChange}
          options={domainOptions} searchable placeholder="Chọn lĩnh vực..." />
      </div>
      <div className={styles.fieldBlock}>
        <DropdownField
          disabled={vm.isSubmitting}
          label="Chuyên môn (tùy chọn)"
          error={specializationError}
          onChange={handleSpecializationChange}
          options={[{ value: "", label: "Không lọc chuyên môn" }, ...routingSpecializationOptions]}
          placeholder={routingTaxonomy.isLoading ? "Đang tải chuyên môn..." : "Chọn chuyên môn..."}
          searchable
          value={routingSelection.specializationKey}
        />
      </div>
      <div className={styles.fieldBlock}>
        <DropdownField
          disabled={vm.isSubmitting || !routingSelection.specializationKey}
          label="Công nghệ (tùy chọn)"
          error={technologyError}
          onChange={handleTechnologyChange}
          options={[{ value: "", label: "Không lọc công nghệ" }, ...routingTechnologyOptions]}
          placeholder={!routingSelection.specializationKey ? "Chọn chuyên môn trước" : "Chọn công nghệ..."}
          searchable
          value={routingSelection.technologyKey}
        />
        {!routingSelection.specializationKey && <div className={styles.routingScopeHint}>Chọn chuyên môn trước để lọc theo công nghệ.</div>}
      </div>
    </>
  );

  const modeOptions: IChoiceGroupOption[] = [
    { key: "specialization", text: "Theo lĩnh vực" },
    { key: "employee", text: "Theo nhân viên" },
  ];

  const isExistingAssignment = Boolean(ticket.assigneeEmail?.trim());
  const assignmentActionLabel = isExistingAssignment ? "Cập nhật phân bổ" : "Phân công và thực hiện";
  const assignmentSubmittingLabel = isExistingAssignment ? "Đang cập nhật..." : "Đang phân công và thực hiện...";

  return (
    <div className={props.embedded ? styles.assignmentStepBox : `${styles.stepContentBox} ${styles.assignmentStepBox}`}>
      <div className={styles.triageStepCard}>
        <div className={styles.formGrid}>
          {isOutOfScope && (
            <div className={styles.fullWidth}>
              <InlineAlert type="info"
                message="Phiếu ngoài phạm vi vẫn cần chọn Lĩnh vực để tìm nhân sự phù hợp. Khi phân công và thực hiện thành công, phiếu ghi nhận phản hồi đầu tiên." />
            </div>
          )}
          <div className={styles.fullWidth}>
            <ChoiceGroup
              label="Cách chọn nhân sự"
              selectedKey={employeeFirst ? "employee" : "specialization"}
              disabled={vm.isSubmitting}
              onChange={(_ev, option) => handleModeChange(option?.key || "specialization")}
              options={modeOptions}
              styles={{ flexContainer: { display: 'flex', flexWrap: 'wrap', columnGap: '16px' } }}
            />
          </div>
          {employeeFirst && (
            <div className={styles.fullWidth}>
              <DropdownField label="Tìm nhân viên" searchable required
                disabled={vm.isSubmitting || candidatesVM.isLoading}
                value={selectedEmployee} options={employeeOptions} onChange={handleEmployeeChange}
                error={selectionError || vm.errors.primaryAssigneeId} searchPlaceholder="Tìm theo tên hoặc email..."
                placeholder={candidatesVM.isLoading ? "Đang tải nhân viên..." : "Chọn nhân viên từ các nhóm hỗ trợ..."} />
              {waitingForEmployee && (
                <div className={styles.routingScopeHint} role="status">
                  Chọn nhân viên để xem nhóm tham gia và chuyên môn phù hợp.
                </div>
              )}
              {selectedEmployee && (
                <div className={styles.routingScopeHint}>Nhân viên đã chọn sẽ phụ trách xử lý phiếu.</div>
              )}
              {!candidatesVM.isLoading && !candidatesVM.error && employeeOptions.length === 0 && (
                <InlineAlert type="info" message="Không có nhân viên khả dụng theo tiêu chí hiện tại. Hãy đổi tiêu chí hoặc chọn nhóm trước." />
              )}
            </div>
          )}
          {routingTaxonomy.error && (
            <div className={styles.fullWidth}>
              <InlineAlert type="warning" message={routingTaxonomy.error} />
              <ActionButton iconName="Refresh" label="Thử lại tải danh mục" onClick={routingTaxonomy.retry} variant="ghost" />
            </div>
          )}
          {selectionNotice && (
            <div className={styles.fullWidth}>
              <div className={styles.compactSelectionNotice} role="status">
                <Icon iconName="Info" className={styles.compactNoticeIcon} />
                <span>{selectionNotice}</span>
              </div>
            </div>
          )}
          {eligibilityMessage && <div className={styles.fullWidth}><InlineAlert type="warning" message={eligibilityMessage} /></div>}
          {Object.keys(vm.errors).length > 0 && <div className={styles.fullWidth} role="alert">
            <InlineAlert type="error" message={Object.values(vm.errors).filter(Boolean).join(' ')} />
          </div>}
          {candidatesVM.isLoading && <div className={styles.fullWidth}><InlineAlert type="info" message="Đang kiểm tra nhân sự và năng lực theo tiêu chí..." /></div>}
          {candidatesVM.error && <div className={styles.fullWidth}>
            <InlineAlert type="error" message={candidatesVM.error} />
            <ActionButton label="Thử lại tải nhân sự" iconName="Refresh" variant="ghost" onClick={candidatesVM.retry} />
          </div>}
          {showAssignmentDetails && (
            <>
              {showNoMatchingTeams && (
                <div className={styles.fullWidth}>
                  <InlineAlert type="info" message="Không có nhóm phù hợp. Hãy kiểm tra nhân viên và tiêu chí đã chọn." />
                </div>
              )}
              {employeeFirst ? (
                <>{teamField}{capabilityFields}</>
              ) : (
                <>
                  {capabilityFields}
                  {teamField}
                  <div className={styles.fieldBlock}>
                    <DropdownField
                      disabled={vm.isSubmitting || isLoadingMembers}
                      error={vm.errors.primaryAssigneeId || memberError}
                      label="Nhân viên phụ trách"
                      onChange={handleAssigneeChange}
                      options={[...assigneeOptions]}
                      placeholder={isLoadingMembers ? "Đang tải thành viên..." : "Chọn nhân viên phụ trách..."}
                      required
                      searchable
                      searchPlaceholder="Tìm theo tên hoặc email..."
                      value={String(vm.values.primaryAssigneeId || "")}
                    />
                  </div>
                </>
              )}
            </>
          )}

          {memberError && <div className={styles.fullWidth}><InlineAlert type="error" message={memberError} /></div>}
          {showAssignmentDetails && vm.isTeamChanged && (
            <div className={styles.fullWidth}>
              <InlineAlert type="warning" message="Bạn đang chọn nhóm khác với gợi ý phân bổ." />
              <div style={{ marginTop: 8 }}>
                <CustomTextField
                  disabled={vm.isSubmitting}
                  error={vm.errors.teamChangeReason}
                  label="Lý do thay đổi nhóm"
                  onChange={(value) => vm.updateField("teamChangeReason", value)}
                  placeholder="Nhập lý do chọn nhóm khác với gợi ý phân bổ..."
                  required
                  value={vm.values.teamChangeReason || ""}
                />
              </div>
            </div>
          )}

          {showAssignmentDetails && (
            <div className={styles.fieldBlock}>
              <label className={styles.fieldLabel}>Khu vực hỗ trợ của nhân viên</label>
              <div className={styles.staticRegionText} role="status">
                {assigneeSupportRegionLabel}
              </div>
              {assigneeSupportRegionHint && <span className={styles.helperText}>{assigneeSupportRegionHint}</span>}
            </div>
          )}
          {showTeamDetails && <div className={styles.fieldBlock}>
            <label className={styles.fieldLabel}>Người phối hợp</label>
            {!vm.values.assignedTeamId ? (
              <>
                <div className={styles.staticRegionText} role="status">
                  —
                </div>
                {collaboratorPlaceholderHint && <span className={styles.helperText}>{collaboratorPlaceholderHint}</span>}
              </>
            ) : (
              <div className={styles.collaboratorBox}>
                {vm.availableCollaborators.length === 0 ? (
                  <div className={styles.emptyCollaboratorText}>{collaboratorEmptyMessage}</div>
                ) : (
                  <div className={styles.collaboratorCheckGrid}>
                    {vm.availableCollaborators.map((member) => {
                      const checked = isCollaboratorSelected(member);
                      return (
                        <label key={member.userId} className={`${styles.collaboratorCheckItem} ${checked ? styles.collaboratorChecked : ""}`}>
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={vm.isSubmitting}
                            onChange={(event) => handleCollaboratorChange(member, event.target.checked)}
                          />
                          <span>{member.userName}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>}
        </div>

      </div>

      {!props.embedded && <div className={`${styles.stickyFooter} ${styles.assignmentFooter}`}>
        <div className={styles.assignmentFooterContent}>
          {!isAssignmentReady && blockingReason && (
            <div className={styles.assignmentBlockingReason} role="status">
              {blockingReason}
            </div>
          )}
          <div className={styles.assignmentFooterActions}>
            {props.canBackToTriage && <ActionButton
              className={styles.backToTriageButton}
              disabled={vm.isSubmitting}
              iconName="Edit"
              label="Điều chỉnh phân loại"
              onClick={onBackToTriage}
              variant="ghost"
            />}
            <ActionButton
              disabled={!isAssignmentReady || vm.isSubmitting}
              iconName="AddGroup"
              label={vm.isSubmitting ? assignmentSubmittingLabel : assignmentActionLabel}
              loading={vm.isSubmitting}
              onClick={() => setIsConfirmOpen(true)}
              variant="full"
            />
          </div>
        </div>
      </div>}

      {!props.embedded && isConfirmOpen && (
        <Modal isOpen onClose={() => setIsConfirmOpen(false)} title={isExistingAssignment ? "Xác nhận cập nhật phân bổ" : "Xác nhận phân công và thực hiện"} size="medium">
          <div style={{ padding: "8px 4px" }}>
            <InlineAlert type="info" message={(ticket.status as string) === "InProgress"
              ? "Phiếu tiếp tục ở trạng thái Đang xử lý. Mốc phản hồi đầu tiên được giữ nguyên."
              : "Phân công và thực hiện sẽ bắt đầu xử lý phiếu và ghi nhận phản hồi đầu tiên nếu chưa có."} />
            <dl className={styles.confirmDetails}>
              <div className={styles.confirmRow}><dt>Mã phiếu:</dt><dd>{ticket.ticketNumber || `#${ticket.id}`}</dd></div>
              <div className={styles.confirmRow}><dt>Phạm vi định tuyến:</dt><dd>{selectedScopeLabel}</dd></div>
              <div className={styles.confirmRow}><dt>Nhóm phụ trách:</dt><dd>{selectedTeamLabel}</dd></div>
              {vm.isTeamChanged && <div className={styles.confirmRow}><dt>Lý do đổi nhóm:</dt><dd>{vm.values.teamChangeReason}</dd></div>}
              <div className={styles.confirmRow}><dt>Nhân viên phụ trách:</dt><dd>{selectedAssigneeLabel}</dd></div>
              <div className={styles.confirmRow}><dt>Người phối hợp:</dt><dd>{selectedCollaboratorNames}</dd></div>
            </dl>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 12, marginTop: 16 }}>
              <ActionButton disabled={vm.isSubmitting} iconName="Undo" label="Quay lại" onClick={() => setIsConfirmOpen(false)} variant="ghost" />
              <ActionButton
                disabled={vm.isSubmitting || !isAssignmentReady}
                iconName="CheckMark"
                label={vm.isSubmitting ? "Đang xử lý..." : assignmentActionLabel}
                loading={vm.isSubmitting}
                onClick={() => { if (isAssignmentReady) { setIsConfirmOpen(false); void vm.submitAssignment(); } }}
                variant="full"
              />
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
