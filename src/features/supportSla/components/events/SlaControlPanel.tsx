import * as React from "react";

import { ActionButton } from "@core/ui/buttons";
import {
  ConfirmDialog,
  CustomTextField,
  DropdownField,
} from "@core/ui/fields";
import { useToast } from "@core/ui/Toast";

import type { SlaAdministrationVM } from "../SlaAdministrationUiTypes";
import {
  slaPauseStatusLabel,
  slaRoleLabel,
  slaStateLabel,
  slaWaitingStatusLabel,
} from "../SlaUiLabels";
import { SlaFlowShell } from "../flow/SlaFlowShell";
import { SlaReviewGrid } from "../flow/SlaReviewGrid";
import formStyles from "../../styles/SlaForms.module.scss";
import styles from "../../styles/SlaManagementPage.module.scss";

type PauseDecision = "approve" | "reject" | "resume";

const slaTargetLabel: Record<string, string> = {
  response: "Phản hồi đầu tiên",
  onsite: "Xử lý trực tiếp",
  workaround: "Khắc phục tạm thời",
  resolution: "Xử lý hoàn tất",
  update: "Cập nhật",
};

const SLA_TIME_TARGETS = ["response", "onsite", "workaround", "resolution"] as const;

export interface ISlaControlPanelProps {
  vm: SlaAdministrationVM;
  /** Pause form state — lifted to parent so footer can host the submit button */
  pauseReason: string;
  onPauseReasonChange: (v: string) => void;
  waitingStatus: "WaitingCustomer" | "ApprovedHold";
  onWaitingStatusChange: (v: "WaitingCustomer" | "ApprovedHold") => void;
  expectedResumeAt: string;
  onExpectedResumeAtChange: (v: string) => void;
  /** Recalculate flow state — lifted so footer can host the trigger button */
  showRecalculation: boolean;
  onShowRecalculationChange: (v: boolean) => void;
}

export const SlaControlPanel: React.FC<ISlaControlPanelProps> = ({
  vm,
  pauseReason,
  onPauseReasonChange,
  waitingStatus,
  onWaitingStatusChange,
  expectedResumeAt,
  onExpectedResumeAtChange,
  showRecalculation,
  onShowRecalculationChange,
}) => {
  const toast = useToast();
  const [decisionNote, setDecisionNote] = React.useState("");
  const [decision, setDecision] = React.useState<PauseDecision>();
  const [isDeciding, setIsDeciding] = React.useState(false);
  const [recalculationReason, setRecalculationReason] = React.useState("");
  const [recalculationStep, setRecalculationStep] = React.useState(0);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const pause = vm.ticketSla.snapshot.activePause;
  const isResolved = !!vm.ticketSla.snapshot.actuals.resolvedAt;
  const canApprove = vm.canApprovePause;
  const canReject = vm.canRejectPause;
  const canResume = vm.canResumeSla;
  const isPauseRequester = !!pause &&
    pause.requestedBy.id.trim().toLowerCase() === vm.commandActor.id.trim().toLowerCase();
  const isSlaAdmin = vm.commandActor.role === "SlaAdmin";
  const canApprovePause = canApprove && (!isPauseRequester || isSlaAdmin);
  const canRejectPause = canReject && (!isPauseRequester || isSlaAdmin);

  const requestPause = async (): Promise<void> => {
    if (isResolved) return;
    const detail = `${pauseReason}${expectedResumeAt
      ? ` · Dự kiến tiếp tục: ${expectedResumeAt}`
      : ""}`;
    if (await vm.requestPause(detail, waitingStatus)) {
      toast.success("Đã gửi yêu cầu tạm dừng SLA.");
      onPauseReasonChange("");
      onExpectedResumeAtChange("");
    } else {
      toast.error(vm.error || "Không thể gửi yêu cầu tạm dừng.");
    }
  };

  const runDecision = async (): Promise<void> => {
    if (!decision) return;
    setIsDeciding(true);
    try {
      const success = decision === "approve"
        ? await vm.approvePause(decisionNote)
        : decision === "reject"
          ? await vm.rejectPause(decisionNote)
          : await vm.resumeSla();
      if (success) {
        toast.success(
          decision === "resume"
            ? "Đã tiếp tục và cộng bù thời hạn SLA."
            : "Đã cập nhật yêu cầu tạm dừng.",
        );
        setDecision(undefined);
        setDecisionNote("");
      } else {
        toast.error(vm.error || "Không thể cập nhật quy trình tạm dừng.");
      }
    } finally {
      setIsDeciding(false);
    }
  };

  const recalculate = async (): Promise<void> => {
    if (isResolved || pause) {
      toast.error("Không thể tính lại SLA khi yêu cầu tạm dừng đang chờ hoặc SLA đang tạm dừng.");
      return;
    }
    setIsSubmitting(true);
    try {
      if (await vm.recalculateSla(recalculationReason)) {
        toast.success("Tính lại SLA thành công; nhật ký đã được ghi.");
        setRecalculationReason("");
        onShowRecalculationChange(false);
        setRecalculationStep(0);
      } else {
        toast.error(vm.error || "Không thể tính lại SLA.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const decisionCopy = decision === "approve"
    ? {
      title: "Phê duyệt tạm dừng?",
      message: "Bộ đếm thời gian SLA sẽ dừng sau khi được phê duyệt; thao tác tạm dừng không tạo trạng thái SLA mới.",
      label: "Phê duyệt",
    }
    : decision === "reject"
      ? {
        title: "Từ chối tạm dừng?",
        message: "Yêu cầu tạm dừng sẽ bị từ chối và SLA tiếp tục chạy.",
        label: "Từ chối",
      }
      : {
        title: "Tiếp tục SLA?",
        message: "Thời hạn sẽ được cộng bù theo thời gian tạm dừng và bản chụp lịch chính sách.",
        label: "Tiếp tục",
      };

  return (
    <section className={styles.controlPanel}>
      <section className={styles.slaControlSection} aria-labelledby="sla-context-heading">
        <header className={styles.slaControlSectionHeader}>
          <h3 id="sla-context-heading">Quyền, quy trình và chính sách SLA</h3>
          <p>Thông tin quyền thao tác, quy trình tạm dừng và chính sách đang áp dụng.</p>
        </header>
        <div className={styles.slaInfoCard}>
          <div className={styles.slaInfoItem}>
            <span className={styles.slaInfoLabel}>Quyền hiện tại</span>
            <span className={`${styles.slaInfoBadge} ${styles.slaInfoBadgeRole}`}>
              {slaRoleLabel(vm.commandActor.role)}
            </span>
          </div>
          <div className={styles.slaInfoItem}>
            <span className={styles.slaInfoLabel}>Quy trình tạm dừng</span>
            <span
              className={styles.slaInfoBadge}
              data-pause={pause?.status ?? "none"}
            >
              {slaPauseStatusLabel(pause?.status)}
            </span>
          </div>
          <div className={styles.slaInfoItem}>
            <span className={styles.slaInfoLabel}>Bản chụp chính sách</span>
            <span className={styles.slaInfoValue}>
              {vm.ticketSlaReadModel.policyCode || "Chưa cấu hình"}
              {" · "}{vm.ticketSlaReadModel.policyRevisionLabel ||
                vm.ticketSlaReadModel.policyVersion || "—"}
            </span>
          </div>
        </div>
      </section>

      <section className={styles.slaControlSection} aria-labelledby="sla-targets-heading">
        <header className={styles.slaControlSectionHeader}>
          <h3 id="sla-targets-heading">Các mốc thời gian SLA</h3>
          <p>Thời hạn và thời gian còn lại của từng mục tiêu trong bản chụp SLA.</p>
        </header>
        <SlaReviewGrid items={SLA_TIME_TARGETS.map((targetKey) => {
          const target = vm.ticketSlaReadModel.targets.find((item) => item.target === targetKey);
          return target
            ? {
              label: `${slaTargetLabel[targetKey]} (${target.targetMinutes} phút)`,
              value: `${target.dueAt.toLocaleString()} · còn ${target.remainingMinutes} phút · ${slaStateLabel(target.state)}`,
            }
            : {
              label: slaTargetLabel[targetKey],
              value: "Không áp dụng trong chính sách hiện tại.",
            };
        })} />
      </section>

      <section className={styles.slaControlSection} aria-labelledby="sla-pause-request-heading">
        <header className={styles.slaControlSectionHeader}>
          <h3 id="sla-pause-request-heading">Yêu cầu tạm dừng SLA</h3>
          <p>Nhập lý do và thời điểm dự kiến tiếp tục để gửi yêu cầu.</p>
        </header>
        <div className={styles.slaControlBody}>
          {isResolved && (
            <div className={styles.pauseSummary}>
              Phiếu yêu cầu đã hoàn tất; sự kiện SLA chỉ còn ở chế độ xem lịch sử.
            </div>
          )}
          {!pause && (
            <>
              <div className={formStyles.formGrid}>
                <DropdownField
                  label="Trạng thái chờ"
                  options={[
                    { value: "WaitingCustomer", label: slaWaitingStatusLabel("WaitingCustomer") },
                    { value: "ApprovedHold", label: slaWaitingStatusLabel("ApprovedHold") },
                  ]}
                  value={waitingStatus}
                  onChange={(value) => onWaitingStatusChange(
                    value as "WaitingCustomer" | "ApprovedHold",
                  )}
                />
                <CustomTextField
                  label="Lý do tạm dừng"
                  required
                  value={pauseReason}
                  onChange={onPauseReasonChange}
                />
                <div className={formStyles.fullWidth}>
                  <CustomTextField
                    label="Dự kiến tiếp tục"
                    type="datetime-local"
                    value={expectedResumeAt}
                    onChange={onExpectedResumeAtChange}
                  />
                </div>
              </div>
              <div className={styles.slaActionRow}>
                <ActionButton
                  disabled={!vm.canOperateSla || isResolved || !pauseReason.trim()}
                  iconName="Pause"
                  label="Gửi yêu cầu tạm dừng"
                  onClick={() => { void requestPause(); }}
                  variant="ghost"
                />
              </div>
            </>
          )}
          {pause && (
            <div className={styles.pauseSummary} role="status">
              <strong>Phiếu yêu cầu đang có một yêu cầu tạm dừng SLA. Xem phần xử lý yêu cầu bên dưới.</strong>
            </div>
          )}
        </div>
      </section>

      {pause && (
        <section className={styles.slaControlSection} aria-labelledby="sla-pause-approval-heading">
          <header className={styles.slaControlSectionHeader}>
            <h3 id="sla-pause-approval-heading">Xử lý yêu cầu tạm dừng</h3>
            <p>Xem nội dung yêu cầu và thực hiện phê duyệt, từ chối hoặc tiếp tục SLA.</p>
          </header>
          <div className={styles.slaControlBody}>
            {pause.status === "PendingApproval" && (
              <div className={styles.pauseSummary}>
                <div>
                  <small>Người yêu cầu</small>
                  <strong>{pause.requestedBy.displayName}</strong>
                </div>
                <div>
                  <small>Trạng thái chờ</small>
                  <strong>{slaWaitingStatusLabel(pause.ticketStatus)}</strong>
                </div>
                <div>
                  <small>Lý do</small>
                  <strong>{pause.reason}</strong>
                </div>
              </div>
            )}

            {pause.status === "PendingApproval" && (canApprovePause || canRejectPause) && (
              <div className={styles.pauseSummary} role="status">
                <strong>Yêu cầu tạm dừng SLA đang chờ bạn phê duyệt hoặc từ chối.</strong>
              </div>
            )}

            {pause.status === "PendingApproval" && isPauseRequester && !isSlaAdmin && (
              <div className={styles.pauseSummary}>
                <small>Người yêu cầu không thể tự phê duyệt hoặc từ chối yêu cầu tạm dừng này.</small>
              </div>
            )}

            {pause.status === "PendingApproval" && (canApprovePause || canRejectPause) && (
              <div className={styles.controlDecision}>
                <CustomTextField
                  label="Ghi chú phê duyệt / từ chối"
                  value={decisionNote}
                  onChange={setDecisionNote}
                />
                <div className={styles.compactActions}>
                  <button
                    className={styles.slaDecisionBtn}
                    data-variant="approve"
                    disabled={!canApprovePause}
                    type="button"
                    onClick={() => setDecision("approve")}
                  >
                    ✓ Phê duyệt
                  </button>
                  <button
                    className={styles.slaDecisionBtn}
                    data-variant="reject"
                    disabled={!canRejectPause || !decisionNote.trim()}
                    type="button"
                    onClick={() => setDecision("reject")}
                  >
                    ✕ Từ chối
                  </button>
                </div>
              </div>
            )}

            {pause.status === "Approved" && canResume && (
              <div className={styles.controlRow}>
                <span>
                  Đang tạm dừng từ {pause.pausedAt?.toLocaleString()}: {pause.reason}
                </span>
                <button
                  className={styles.slaDecisionBtn}
                  data-variant="resume"
                  type="button"
                  onClick={() => setDecision("resume")}
                >
                  ▶ Tiếp tục SLA
                </button>
              </div>
            )}
          </div>
        </section>
      )}

      <SlaFlowShell
        canContinue={recalculationStep < 2 ||
          !!recalculationReason.trim()}
        currentStep={recalculationStep}
        description="BR-09: bắt buộc kiểm tra quyền, lý do, xác nhận và ghi nhận giá trị trước/sau."
        flowId="SLA-RECALC"
        isDirty={!!recalculationReason}
        isSubmitting={isSubmitting}
        onCancel={() => onShowRecalculationChange(false)}
        onStepChange={setRecalculationStep}
        onSubmit={() => { void recalculate(); }}
        open={showRecalculation}
        steps={[
          { id: "current", label: "Hiện tại" },
          { id: "candidate", label: "Chính sách mới" },
          { id: "confirm", label: "Xác nhận" },
        ]}
        submitLabel="Xác nhận và ghi nhật ký"
        title="Tính lại SLA cho phiếu yêu cầu"
      >
        {recalculationStep === 0 && (
          <SlaReviewGrid items={[
            { label: "Phiếu yêu cầu", value: vm.ticketSlaReadModel.ticketCode },
            {
              label: "Chính sách hiện tại",
              value: `${vm.ticketSlaReadModel.policyCode || "—"} · ${vm.ticketSlaReadModel.policyRevisionLabel || vm.ticketSlaReadModel.policyVersion || "—"}`,
            },
            {
              label: "Trạng thái",
              value: slaStateLabel(vm.ticketSlaReadModel.state),
            },
            {
              label: "Lịch chính sách",
              value: `${vm.ticketSlaReadModel.calendarName || "-"} · ${vm.ticketSlaReadModel.timeZone || "-"}`,
            },
          ]} />
        )}
        {recalculationStep === 1 && (
          <div className={styles.previewCard}>
            <small>Xem trước kết quả lựa chọn chính sách</small>
            <strong>
              {vm.preview(
                vm.ticketSla.snapshot.projectId,
                vm.ticketSla.snapshot.severity,
              ).policy?.code || "SLA chưa được cấu hình"}
            </strong>
            <span>
              Hệ thống dùng danh mục mới nhất khi xác nhận.
            </span>
          </div>
        )}
        {recalculationStep === 2 && (
          <CustomTextField
            label="Lý do tính lại SLA"
            multiline
            required
            rows={5}
            value={recalculationReason}
            onChange={setRecalculationReason}
          />
        )}
      </SlaFlowShell>

      <ConfirmDialog
        cancelDisabled={isDeciding}
        confirmDisabled={isDeciding}
        confirmLabel={isDeciding ? "Đang xử lý..." : decisionCopy.label}
        open={!!decision}
        subText={decisionCopy.message}
        title={decisionCopy.title}
        onCancel={() => setDecision(undefined)}
        onConfirm={() => { void runDecision(); }}
      />
    </section>
  );
};

export default SlaControlPanel;
