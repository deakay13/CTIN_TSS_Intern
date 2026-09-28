import * as React from "react";
import { EMAIL_PHASE_2_UI } from "../../../../config/emailPhase2Ui";
import {
  DefaultButton,
  Icon,
  MessageBar,
  MessageBarType,
  PrimaryButton,
  Spinner,
  SpinnerSize,
  TextField,
} from "@fluentui/react";

import type { IIntakeRequest } from "../../models/IIntakeRequest";
import { getIntakeEmailClassificationReasonLabel } from "../presentation/intakeEmailClassificationPresentation";
import type {
  IIntakeEmailReviewCommandResult,
  IIntakeEmailReviewRuntime,
} from "../contracts/IntakeEmailReviewContracts";
import { useIntakeEmailNeedsReviewVM } from "../viewmodels/useIntakeEmailNeedsReviewVM";
import styles from "./IntakeEmailNeedsReviewActionSurface.module.scss";
import { useToast } from "@core/ui/Toast";

export interface IIntakeEmailNeedsReviewActionSurfaceProps {
  readonly item: IIntakeRequest;
  readonly runtime?: IIntakeEmailReviewRuntime;
  readonly onCreateTicketFallback?: (item: IIntakeRequest) => void;
  readonly onCompleted?: (result: IIntakeEmailReviewCommandResult) => void;
}

export const IntakeEmailNeedsReviewActionSurface: React.FC<IIntakeEmailNeedsReviewActionSurfaceProps> = ({
  item,
  runtime,
  onCreateTicketFallback,
  onCompleted,
}) => {
  const toast = useToast();
  const vm = useIntakeEmailNeedsReviewVM({
    item,
    runtime,
    onCreateTicketFallback,
    onCompleted,
  });

  React.useEffect(() => {
    if (vm.error) toast.error(vm.error, { title: "Xử lý email thất bại" });
  }, [toast, vm.error]);

  React.useEffect(() => {
    if (vm.successMessage) toast.success(vm.successMessage, { title: "Thành công" });
  }, [toast, vm.successMessage]);

  const reasonLabel = getIntakeEmailClassificationReasonLabel(item.classificationReason);
  const folderName = item.mailboxFolder || "Chưa xác định";

  const moveStatusBadge = React.useMemo(() => {
    switch (item.moveStatus) {
      case "Succeeded":
        return { className: `${styles.badge} ${styles.badgeSuccess}`, label: "Đã chuyển thư" };
      case "Failed":
        return { className: `${styles.badge} ${styles.badgeFailed}`, label: "Lỗi chuyển thư" };
      case "Pending":
        return { className: `${styles.badge} ${styles.badgePending}`, label: "Đang chuyển thư" };
      case "NotRequired":
        return { className: `${styles.badge} ${styles.badgeNeutral}`, label: "Không yêu cầu" };
      default:
        return { className: `${styles.badge} ${styles.badgeNeutral}`, label: "Chưa chuyển" };
    }
  }, [item.moveStatus]);

  return (
    <div className={styles.container} data-testid="needs-review-action-surface">
      <h4 className={styles.headerTitle}>
        <Icon iconName="ReviewRequestMirrored" aria-hidden="true" />
        Xử lý email chờ xem xét
      </h4>

      {/* Metadata Panel */}
      <div className={styles.metadataGrid}>
        <div className={styles.metaItem} style={EMAIL_PHASE_2_UI.spamReview ? undefined : { gridColumn: "1 / -1" }}>
          <span className={styles.metaLabel}>Lý do phân loại</span>
          <span className={styles.metaValue}>{reasonLabel}</span>
        </div>
        {EMAIL_PHASE_2_UI.spamReview && <div className={styles.metaItem}>
          <span className={styles.metaLabel}>Thư mục Exchange</span>
          <span className={styles.metaValue}>{folderName}</span>
        </div>}
        {EMAIL_PHASE_2_UI.spamReview && <div className={styles.metaItem}>
          <span className={styles.metaLabel}>Chuyển thư Exchange</span>
          <span className={moveStatusBadge.className}>{moveStatusBadge.label}</span>
        </div>}
      </div>

      {/* External Review Endpoint Unavailable Notice */}
      {!vm.isRuntimeAvailable && (
        <MessageBar messageBarType={MessageBarType.info}>
          {runtime?.unavailableReason ||
            (EMAIL_PHASE_2_UI.spamReview
              ? "Dịch vụ xử lý xét duyệt email qua Power Automate hiện chưa khả dụng hoặc chưa được cấu hình. Các thao tác chuyển thư và liên kết tự động bên ngoài tạm thời bị vô hiệu hóa."
              : "Chức năng gắn Ticket và đánh dấu trùng lặp hiện chưa khả dụng. Vui lòng thử lại sau.")}
        </MessageBar>
      )}

      {/* Feedback Alerts */}
      {vm.validationError && (
        <MessageBar messageBarType={MessageBarType.warning}>
          {vm.validationError}
        </MessageBar>
      )}
      {vm.error && (
        <MessageBar messageBarType={MessageBarType.error}>
          {vm.error}
        </MessageBar>
      )}
      {vm.successMessage && (
        <MessageBar messageBarType={MessageBarType.success}>
          {vm.successMessage}
        </MessageBar>
      )}

      {/* Review actions; spam and mail moves are deferred to phase 2. */}
      <div className={styles.actionStrip}>
        <PrimaryButton
          iconProps={{ iconName: "Ticket" }}
          text="Tạo Ticket mới"
          disabled={!vm.canPerformAction("CreateNewTicket") || vm.submitting}
          className={styles.actionButtonSolid}
          onClick={() => vm.selectAction("CreateNewTicket")}
        />
        <DefaultButton
          iconProps={{ iconName: "Link" }}
          text="Gắn Ticket hiện có"
          disabled={!vm.canPerformAction("LinkExistingTicket") || vm.submitting}
          className={styles.actionButtonOutline}
          onClick={() => vm.selectAction("LinkExistingTicket")}
        />
        <DefaultButton
          iconProps={{ iconName: "Copy" }}
          text="Đánh dấu trùng lặp"
          disabled={!vm.canPerformAction("Duplicate") || vm.submitting}
          className={styles.actionButtonOutline}
          onClick={() => vm.selectAction("Duplicate")}
        />
        {EMAIL_PHASE_2_UI.spamReview && <DefaultButton
          iconProps={{ iconName: "Blocked" }}
          text="Xác nhận spam"
          disabled={!vm.canPerformAction("RejectSpam") || vm.submitting}
          className={styles.actionButtonOutline}
          onClick={() => vm.selectAction("RejectSpam")}
        />}
        {EMAIL_PHASE_2_UI.spamReview && <DefaultButton
          iconProps={{ iconName: "Sync" }}
          text="Thử lại chuyển thư"
          disabled={!vm.canPerformAction("RetryMove") || vm.submitting}
          className={styles.actionButtonOutline}
          onClick={() => vm.selectAction("RetryMove")}
        />}
      </div>

      {/* Active Action Input / Confirmation Form */}
      {vm.selectedAction && (EMAIL_PHASE_2_UI.spamReview ||
        (vm.selectedAction !== "RejectSpam" && vm.selectedAction !== "RetryMove")) && (
        <div className={styles.actionForm}>
          {vm.selectedAction === "LinkExistingTicket" && !vm.confirmPending && (
            <TextField
              label="Mã Ticket hiện có"
              placeholder="Nhập mã số Ticket (số nguyên dương, ví dụ: 1024)"
              value={vm.targetTicketId}
              onChange={(_, val) => vm.setTargetTicketId(val || "")}
              type="number"
              min={1}
              required
              disabled={vm.submitting}
            />
          )}

          {vm.selectedAction === "Duplicate" && !vm.confirmPending && (
            <TextField
              label="Lý do trùng lặp"
              placeholder="Nhập lý do đánh dấu trùng lặp yêu cầu này..."
              value={vm.reason}
              onChange={(_, val) => vm.setReason(val || "")}
              multiline
              rows={3}
              required
              disabled={vm.submitting}
            />
          )}

          {vm.selectedAction === "RejectSpam" && !vm.confirmPending && (
            <TextField
              label="Lý do xác nhận spam"
              placeholder="Nhập lý do xác nhận yêu cầu này là thư rác..."
              value={vm.reason}
              onChange={(_, val) => vm.setReason(val || "")}
              multiline
              rows={3}
              required
              disabled={vm.submitting}
            />
          )}

          {/* Form Actions when input is needed */}
          {!vm.confirmPending &&
            (vm.selectedAction === "LinkExistingTicket" ||
              vm.selectedAction === "Duplicate" ||
              vm.selectedAction === "RejectSpam") && (
              <div className={styles.formActions}>
                <PrimaryButton
                  text="Tiếp tục"
                  disabled={vm.submitting}
                  className={styles.actionButtonSolid}
                  onClick={vm.requestConfirm}
                />
                <DefaultButton
                  text="Hủy"
                  disabled={vm.submitting}
                  className={styles.actionButtonOutline}
                  onClick={vm.resetDraft}
                />
              </div>
            )}

          {/* Confirmation Box for Consequential Actions */}
          {(vm.confirmPending ||
            vm.selectedAction === "CreateNewTicket" ||
            vm.selectedAction === "RetryMove") && (
            <div className={styles.confirmBox}>
              <div className={styles.confirmMessage}>
                {vm.selectedAction === "CreateNewTicket" &&
                  "Bạn có chắc chắn muốn tạo Ticket mới từ email này?"}
                {vm.selectedAction === "LinkExistingTicket" &&
                  `Bạn có chắc chắn muốn gắn email này vào Ticket #${vm.targetTicketId}?`}
                {vm.selectedAction === "Duplicate" &&
                  "Bạn có chắc chắn muốn đánh dấu yêu cầu này là trùng lặp?"}
                {vm.selectedAction === "RejectSpam" &&
                  "Bạn có chắc chắn muốn xác nhận yêu cầu này là thư rác (spam)?"}
                {vm.selectedAction === "RetryMove" &&
                  "Bạn có chắc chắn muốn thử lại chuyển thư trong Exchange?"}
              </div>

              <div className={styles.formActions}>
                <PrimaryButton
                  text={vm.submitting ? "Đang xử lý..." : "Xác nhận"}
                  disabled={vm.submitting}
                  className={styles.actionButtonSolid}
                  onClick={() => void vm.executeAction()}
                />
                <DefaultButton
                  text="Hủy"
                  disabled={vm.submitting}
                  className={styles.actionButtonOutline}
                  onClick={
                    vm.selectedAction === "CreateNewTicket" || vm.selectedAction === "RetryMove"
                      ? vm.resetDraft
                      : vm.cancelConfirm
                  }
                />
              </div>
            </div>
          )}

          {vm.submitting && (
            <Spinner size={SpinnerSize.small} label="Đang gửi yêu cầu xử lý..." />
          )}
        </div>
      )}
    </div>
  );
};
