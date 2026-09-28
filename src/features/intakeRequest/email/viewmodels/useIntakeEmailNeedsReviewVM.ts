import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";

import type { IIntakeRequest } from "../../models/IIntakeRequest";
import type {
  IIntakeEmailReviewCommandInput,
  IIntakeEmailReviewCommandResult,
  IIntakeEmailReviewRuntime,
  IntakeEmailNeedsReviewAction,
} from "../contracts/IntakeEmailReviewContracts";

export interface IUseIntakeEmailNeedsReviewVMOptions {
  readonly item: IIntakeRequest;
  readonly runtime?: IIntakeEmailReviewRuntime;
  readonly onCreateTicketFallback?: (item: IIntakeRequest) => void;
  readonly onCompleted?: (result: IIntakeEmailReviewCommandResult) => void;
}

export const useIntakeEmailNeedsReviewVM = ({
  item,
  runtime,
  onCreateTicketFallback,
  onCompleted,
}: IUseIntakeEmailNeedsReviewVMOptions) => {
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [successMessage, setSuccessMessage] = React.useState<string>();
  const [selectedAction, setSelectedAction] = React.useState<IntakeEmailNeedsReviewAction>();
  const [targetTicketId, setTargetTicketId] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [confirmPending, setConfirmPending] = React.useState(false);
  const [validationError, setValidationError] = React.useState<string>();

  const isRuntimeAvailable = runtime?.isAvailable === true;
  const canRetryMove = item.moveStatus === "Failed";

  const canPerformAction = React.useCallback(
    (action: IntakeEmailNeedsReviewAction): boolean => {
      if (action === "CreateNewTicket") {
        const runtimeAllowed = isRuntimeAvailable && (runtime?.allowedActions || []).indexOf("CreateNewTicket") >= 0;
        return runtimeAllowed || Boolean(onCreateTicketFallback);
      }
      if (!isRuntimeAvailable) return false;
      const allowed = (runtime?.allowedActions || []).indexOf(action) >= 0;
      if (!allowed) return false;
      if (action === "RetryMove") {
        return item.moveStatus === "Failed";
      }
      return true;
    },
    [isRuntimeAvailable, item.moveStatus, onCreateTicketFallback, runtime?.allowedActions],
  );

  const selectAction = React.useCallback((action: IntakeEmailNeedsReviewAction) => {
    setSelectedAction(action);
    setValidationError(undefined);
    setError(undefined);
    setConfirmPending(false);
  }, []);

  const resetDraft = React.useCallback(() => {
    setSelectedAction(undefined);
    setTargetTicketId("");
    setReason("");
    setConfirmPending(false);
    setValidationError(undefined);
  }, []);

  const validateInput = React.useCallback((): boolean => {
    if (!selectedAction) {
      setValidationError("Vui lòng chọn một thao tác xử lý.");
      return false;
    }

    if (selectedAction === "LinkExistingTicket") {
      const trimmed = targetTicketId.trim();
      const num = Number(trimmed);
      if (!trimmed || !Number.isInteger(num) || num <= 0) {
        setValidationError("Vui lòng nhập mã Ticket hợp lệ (số nguyên dương).");
        return false;
      }
    }

    if (selectedAction === "Duplicate") {
      if (!reason.trim()) {
        setValidationError("Vui lòng nhập lý do đánh dấu trùng lặp.");
        return false;
      }
    }

    if (selectedAction === "RejectSpam") {
      if (!reason.trim()) {
        setValidationError("Vui lòng nhập lý do xác nhận spam.");
        return false;
      }
    }

    if (selectedAction === "RetryMove") {
      if (item.moveStatus !== "Failed") {
        setValidationError("Chỉ có thể thử lại chuyển thư khi trạng thái chuyển thư là Thất bại.");
        return false;
      }
    }

    setValidationError(undefined);
    return true;
  }, [item.moveStatus, reason, selectedAction, targetTicketId]);

  const requestConfirm = React.useCallback(() => {
    if (validateInput()) {
      setConfirmPending(true);
    }
  }, [validateInput]);

  const cancelConfirm = React.useCallback(() => {
    setConfirmPending(false);
  }, []);

  const executeAction = React.useCallback(async () => {
    if (!selectedAction || !validateInput()) return;

    if (!canPerformAction(selectedAction)) {
      setError("Bạn không có quyền thực hiện thao tác này.");
      return;
    }

    const runtimeCanPerform = isRuntimeAvailable && (runtime?.allowedActions || []).indexOf(selectedAction) >= 0;

    if (!runtimeCanPerform) {
      if (selectedAction === "CreateNewTicket" && onCreateTicketFallback) {
        onCreateTicketFallback(item);
        resetDraft();
        return;
      }
      setError(runtime?.unavailableReason || "Dịch vụ xử lý xét duyệt email chưa khả dụng.");
      return;
    }

    setSubmitting(true);
    setError(undefined);
    setSuccessMessage(undefined);

    try {
      const commandInput: IIntakeEmailReviewCommandInput = {
        intakeId: item.id,
        action: selectedAction,
        targetTicketId: selectedAction === "LinkExistingTicket" ? Number(targetTicketId.trim()) : undefined,
        reason: reason.trim() || undefined,
      };

      const result = await runtime!.executeReview(commandInput);
      if (result.success) {
        setSuccessMessage(result.message || "Đã xử lý yêu cầu xét duyệt thành công.");
        resetDraft();
        onCompleted?.(result);
      } else {
        setError(result.message || "Xử lý yêu cầu xét duyệt không thành công.");
        setConfirmPending(false);
      }
    } catch (caught) {
      setError(toSupportDataAccessMessage(caught, "Đã xảy ra lỗi khi thực hiện xử lý.", "Quy tắc loại trừ email"));
      setConfirmPending(false);
    } finally {
      setSubmitting(false);
    }
  }, [
    canPerformAction,
    isRuntimeAvailable,
    item,
    onCreateTicketFallback,
    onCompleted,
    reason,
    resetDraft,
    runtime,
    selectedAction,
    targetTicketId,
    validateInput,
  ]);

  return {
    submitting,
    error,
    successMessage,
    selectedAction,
    targetTicketId,
    reason,
    confirmPending,
    validationError,
    isRuntimeAvailable,
    canRetryMove,
    canPerformAction,
    selectAction,
    setTargetTicketId,
    setReason,
    requestConfirm,
    cancelConfirm,
    resetDraft,
    executeAction,
  };
};
