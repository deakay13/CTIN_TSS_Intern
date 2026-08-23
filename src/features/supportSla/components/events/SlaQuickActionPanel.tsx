import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog, CustomTextField } from "@core/ui/fields";
import { SidePanel } from "@core/ui/SidePanel";
import { useToast } from "@core/ui/Toast";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import { slaStateLabel, slaWaitingStatusLabel } from "../SlaUiLabels";
import styles from "../../styles/SlaManagementPage.module.scss";

export type SlaQuickAction = "pause" | "firstResponse" | "recalculate" | "resolve";
type PauseDecision = "approve" | "reject" | "resume";

export interface ISlaQuickActionPanelProps {
  vm: SlaAdministrationVM;
  action?: SlaQuickAction;
  onClose: () => void;
  pauseReason: string;
  onPauseReasonChange: (value: string) => void;
  waitingStatus: "WaitingCustomer" | "ApprovedHold";
  onWaitingStatusChange: (value: "WaitingCustomer" | "ApprovedHold") => void;
  expectedResumeAt: string;
  onExpectedResumeAtChange: (value: string) => void;
  onRequestPause: () => Promise<boolean>;
  onApprovePause: (note?: string) => Promise<boolean>;
  onRejectPause: (note: string) => Promise<boolean>;
  onResumeSla: () => Promise<boolean>;
  recalculationReason: string;
  onRecalculationReasonChange: (value: string) => void;
  onRecalculate: () => Promise<boolean>;
  onCommand: (command: () => Promise<boolean>, message: string) => Promise<void>;
}

export const SlaQuickActionPanel: React.FC<ISlaQuickActionPanelProps> = ({
  vm, action, onClose, pauseReason, onPauseReasonChange, waitingStatus,
  onWaitingStatusChange, expectedResumeAt, onExpectedResumeAtChange,
  onRequestPause, recalculationReason, onRecalculationReasonChange,
  onApprovePause, onRejectPause, onResumeSla, onRecalculate, onCommand,
}) => {
  const toast = useToast();
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [pauseSubmitted, setPauseSubmitted] = React.useState(false);
  const [pauseDecision, setPauseDecision] = React.useState<PauseDecision>();
  const [decisionNote, setDecisionNote] = React.useState("");
  const [confirmAction, setConfirmAction] = React.useState<"firstResponse" | "resolve">();
  const open = !!action;

  React.useEffect(() => {
    setConfirmAction(action === "firstResponse" || action === "resolve" ? action : undefined);
    setIsSubmitting(false);
    setPauseSubmitted(false);
    setPauseDecision(undefined);
    setDecisionNote("");
  }, [action]);

  const pause = vm.ticketSla.snapshot.activePause;
  const isPauseRequester = !!pause &&
    pause.requestedBy.id.trim().toLowerCase() === vm.commandActor.id.trim().toLowerCase();
  const isSlaAdmin = vm.commandActor.role === "SlaAdmin";
  const canApprovePause = vm.canApprovePause && (!isPauseRequester || isSlaAdmin);
  const canRejectPause = vm.canRejectPause && (!isPauseRequester || isSlaAdmin);

  const submitPause = async (): Promise<void> => {
    setPauseSubmitted(true);
    if (!pauseReason.trim()) {
      return;
    }
    setIsSubmitting(true);
    try {
      if (await onRequestPause()) onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitRecalculation = async (): Promise<void> => {
    if (!recalculationReason.trim()) {
      toast.error("Vui lòng nhập lý do tính lại SLA.");
      return;
    }
    setIsSubmitting(true);
    try {
      if (await onRecalculate()) onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitPauseDecision = async (): Promise<void> => {
    if (!pauseDecision) return;
    if (pauseDecision === "reject" && !decisionNote.trim()) return;
    setIsSubmitting(true);
    try {
      const saved = pauseDecision === "approve"
        ? await onApprovePause(decisionNote)
        : pauseDecision === "reject"
          ? await onRejectPause(decisionNote)
          : await onResumeSla();
      if (saved) {
        toast.success(pauseDecision === "resume" ? "Đã tiếp tục SLA." : "Đã cập nhật yêu cầu tạm dừng SLA.");
        setPauseDecision(undefined);
        setDecisionNote("");
      } else {
        toast.error(vm.error || "Không thể cập nhật yêu cầu tạm dừng SLA.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmCopy = confirmAction === "firstResponse"
    ? { title: "Ghi phản hồi đầu tiên?", message: "Hệ thống sẽ ghi nhận thời điểm phản hồi đầu tiên của Ticket vào SLA." }
    : { title: "Hoàn tất phiếu yêu cầu?", message: "Hệ thống sẽ ghi nhận mốc xử lý hoàn tất và cập nhật SLA của Ticket." };

  return (
    <>
      <SidePanel
        isOpen={open && (action === "pause" || action === "recalculate")}
        onClose={onClose}
        title={action === "pause" ? "Gửi yêu cầu tạm dừng SLA" : "Tính lại SLA cho phiếu yêu cầu"}
        headerIcon={action === "pause" ? "Pause" : "Refresh"}
        width="extra-wide"
        footer={action === "pause" ? (
          <div className={styles.slaQuickActionFooter}>
            <ActionButton disabled={isSubmitting || !vm.canOperateSla} loading={isSubmitting} iconName="Pause" label="Gửi yêu cầu tạm dừng" onClick={() => { void submitPause(); }} variant="full" />
          </div>
        ) : (
          <div className={styles.slaEventPanelFooterActions}>
            <ActionButton disabled={isSubmitting || !vm.canRecalculateSla} loading={isSubmitting} iconName="Save" label="Xác nhận và ghi nhật ký" onClick={() => { void submitRecalculation(); }} variant="full" />
          </div>
        )}
      >
        {action === "pause" && (
          <section className={styles.slaControlSection}>
            <header className={styles.slaControlSectionHeader}>
              <h3>Yêu cầu tạm dừng SLA</h3>
              <p>Chọn trạng thái chờ, nhập lý do và thời điểm dự kiến tiếp tục.</p>
            </header>
            <div className={styles.slaControlBody}>
              <CustomTextField
                label="Trạng thái chờ"
                select
                value={waitingStatus}
                options={[
                  { value: "WaitingCustomer", label: slaWaitingStatusLabel("WaitingCustomer") },
                  { value: "ApprovedHold", label: slaWaitingStatusLabel("ApprovedHold") },
                ]}
                onChange={(value) => onWaitingStatusChange(value as "WaitingCustomer" | "ApprovedHold")}
              />
              <CustomTextField
                label="Lý do tạm dừng"
                required
                value={pauseReason}
                error={pauseSubmitted && !pauseReason.trim() ? "Vui lòng nhập lý do tạm dừng SLA." : undefined}
                onChange={onPauseReasonChange}
              />
              <CustomTextField
                label="Dự kiến tiếp tục"
                type="datetime-local"
                value={expectedResumeAt}
                onChange={onExpectedResumeAtChange}
              />
              {pause && (
                <div className={styles.pauseSummary} role="status">
                  <div>
                    <small>Người yêu cầu</small>
                    <strong>{pause.requestedBy.displayName}</strong>
                  </div>
                  <div>
                    <small>Trạng thái</small>
                    <strong>{slaWaitingStatusLabel(pause.ticketStatus)} · {pause.status}</strong>
                  </div>
                  <div>
                    <small>Lý do</small>
                    <strong>{pause.reason}</strong>
                  </div>
                </div>
              )}
              {pause?.status === "PendingApproval" && (canApprovePause || canRejectPause) && (
                <div className={styles.controlDecision}>
                  <CustomTextField
                    label="Ghi chú phê duyệt / từ chối"
                    value={decisionNote}
                    onChange={setDecisionNote}
                  />
                  <div className={styles.compactActions}>
                    <ActionButton
                      disabled={isSubmitting || !canApprovePause}
                      iconName="Accept"
                      label="Phê duyệt"
                      onClick={() => setPauseDecision("approve")}
                      variant="ghost"
                    />
                    <ActionButton
                      disabled={isSubmitting || !canRejectPause || !decisionNote.trim()}
                      iconName="Cancel"
                      label="Từ chối"
                      onClick={() => setPauseDecision("reject")}
                      variant="ghost"
                    />
                  </div>
                </div>
              )}
              {pause?.status === "PendingApproval" && isPauseRequester && !isSlaAdmin && (
                <div className={styles.pauseSummary} role="status">
                  Bạn không thể tự phê duyệt hoặc từ chối yêu cầu tạm dừng này.
                </div>
              )}
              {pause?.status === "Approved" && vm.canResumeSla && (
                <div className={styles.controlRow}>
                  <span>Đang tạm dừng từ {pause.pausedAt?.toLocaleString()}: {pause.reason}</span>
                  <ActionButton
                    disabled={isSubmitting}
                    iconName="Play"
                    label="Tiếp tục SLA"
                    onClick={() => setPauseDecision("resume")}
                    variant="ghost"
                  />
                </div>
              )}
            </div>
          </section>
        )}
        {action === "recalculate" && (
          <section className={styles.slaControlSection}>
            <h3>Tính lại SLA cho phiếu yêu cầu</h3>
            <p>Kiểm tra quyền, nhập lý do và ghi nhận giá trị trước/sau.</p>
            <SlaReviewGrid items={[
              { label: "Phiếu yêu cầu", value: vm.ticketSlaReadModel.ticketCode },
              { label: "Chính sách hiện tại", value: `${vm.ticketSlaReadModel.policyCode || "—"} · ${vm.ticketSlaReadModel.policyRevisionLabel || vm.ticketSlaReadModel.policyVersion || "—"}` },
              { label: "Trạng thái", value: slaStateLabel(vm.ticketSlaReadModel.state) },
              { label: "Lịch chính sách", value: `${vm.ticketSlaReadModel.calendarName || "-"} · ${vm.ticketSlaReadModel.timeZone || "-"}` },
            ]} />
            <CustomTextField label="Lý do tính lại SLA" multiline required rows={5} value={recalculationReason} onChange={onRecalculationReasonChange} />
          </section>
        )}
      </SidePanel>
      <ConfirmDialog
        open={open && !!pauseDecision}
        title={pauseDecision === "approve" ? "Phê duyệt tạm dừng?" : pauseDecision === "reject" ? "Từ chối tạm dừng?" : "Tiếp tục SLA?"}
        subText={pauseDecision === "approve"
          ? "Bộ đếm SLA sẽ dừng sau khi yêu cầu được phê duyệt."
          : pauseDecision === "reject"
            ? "Yêu cầu tạm dừng sẽ bị từ chối và SLA tiếp tục chạy."
            : "Thời hạn SLA sẽ được cộng bù theo thời gian đã tạm dừng."}
        cancelDisabled={isSubmitting}
        confirmDisabled={isSubmitting}
        confirmLabel={isSubmitting ? "Đang xử lý..." : "Xác nhận"}
        onCancel={() => setPauseDecision(undefined)}
        onConfirm={() => { void submitPauseDecision(); }}
      />
      <ConfirmDialog
        open={open && !!confirmAction}
        title={confirmCopy.title}
        subText={confirmCopy.message}
        cancelDisabled={isSubmitting}
        confirmDisabled={isSubmitting}
        confirmLabel={isSubmitting ? "Đang xử lý..." : "Xác nhận"}
        onCancel={onClose}
        onConfirm={() => {
          const command = confirmAction === "firstResponse" ? vm.recordFirstResponse : vm.resolveTicket;
          const message = confirmAction === "firstResponse" ? "Đã ghi phản hồi đầu tiên." : "Đã ghi mốc hoàn tất phiếu yêu cầu.";
          setIsSubmitting(true);
          void onCommand(command, message).finally(() => {
            setIsSubmitting(false);
            onClose();
          });
        }}
      />
    </>
  );
};

export default SlaQuickActionPanel;
