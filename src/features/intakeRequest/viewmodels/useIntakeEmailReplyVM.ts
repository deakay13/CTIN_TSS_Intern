import * as React from "react";
import { toSupportDataAccessMessage } from "@features/supportCore";
import {
  isValidIntakeEmailAddress,
  resolveIntakeEmailReplyRecipients,
  splitIntakeEmailRecipients,
} from "../email/policies/IntakeEmailReplyRecipientPolicy";

import type {
  IIntakeEmailReplyContext,
  IIntakeEmailReplyRuntime,
  IIntakeEmailTemplateChoice,
} from "../contracts/IIntakeEmailReply";

export interface IUseIntakeEmailReplyVMOptions {
  readonly isOpen: boolean;
  readonly context?: IIntakeEmailReplyContext;
  readonly runtime: IIntakeEmailReplyRuntime;
  readonly onSent?: () => void;
  readonly onSendFailed?: (message: string) => void;
  readonly onSendWarning?: (message: string) => void;
}

export interface IIntakeEmailReplyFieldErrors {
  readonly selectedTemplateKey?: string;
  readonly recipientEmail?: string;
  readonly ccRecipients?: string;
  readonly subject?: string;
  readonly body?: string;
}

const isValidRecipientList = (value: string): boolean => {
  const addresses = splitIntakeEmailRecipients(value);
  return addresses.length > 0 && addresses.every(isValidIntakeEmailAddress);
};

const getErrorMessage = (error: unknown, fallback: string): string =>
  toSupportDataAccessMessage(error, fallback, "Mẫu email");

const getCarriedForwardCc = (
  sourceToRecipients?: readonly string[],
  sourceCcRecipients?: readonly string[],
): string => resolveIntakeEmailReplyRecipients(
  "",
  sourceToRecipients,
  sourceCcRecipients,
).cc.join("; ");

export const useIntakeEmailReplyVM = ({
  isOpen,
  context,
  runtime,
  onSent,
  onSendFailed,
  onSendWarning,
}: IUseIntakeEmailReplyVMOptions) => {
  const [choices, setChoices] = React.useState<readonly IIntakeEmailTemplateChoice[]>([]);
  const [selectedTemplateKey, setSelectedTemplateKey] = React.useState<string>();
  const [recipientEmail, setRecipientEmailState] = React.useState("");
  const [recipientName, setRecipientName] = React.useState("");
  const [sourceToRecipients, setSourceToRecipients] = React.useState<readonly string[] | undefined>();
  const [sourceCcRecipients, setSourceCcRecipients] = React.useState<readonly string[] | undefined>();
  const [systemCcRecipient, setSystemCcRecipient] = React.useState<string>();
  const [additionalCcRecipients, setAdditionalCcRecipientsState] = React.useState("");
  const [subject, setSubjectState] = React.useState("");
  const [body, setBodyState] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [isSending, setIsSending] = React.useState(false);
  const [isSendLocked, setIsSendLocked] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [warning, setWarning] = React.useState<string>();
  const [success, setSuccess] = React.useState<string>();
  const [canRetry, setCanRetry] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<IIntakeEmailReplyFieldErrors>({});
  const [loadAttempt, setLoadAttempt] = React.useState(0);
  const sendInFlightRef = React.useRef(false);

  const contextKey = context ? JSON.stringify(context) : "";
  const requiredCcRecipients = resolveIntakeEmailReplyRecipients(
    recipientEmail,
    [],
    [],
    [],
    systemCcRecipient ? [systemCcRecipient] : [],
  ).cc;
  const ccRecipients = resolveIntakeEmailReplyRecipients(
    recipientEmail,
    [],
    [],
    [
      ...splitIntakeEmailRecipients(additionalCcRecipients),
      ...(systemCcRecipient ? [systemCcRecipient] : []),
    ],
  ).cc;
  const ccError = ccRecipients.every(isValidIntakeEmailAddress)
    ? undefined : "Danh sách CC không hợp lệ. Vui lòng kiểm tra lại.";
  const ccWarning = context?.intakeId !== undefined
    && (sourceToRecipients === undefined || sourceCcRecipients === undefined)
    ? "Thư này chưa lưu hoặc chưa đọc được To/Cc gốc. Danh sách đã có email hệ thống; vui lòng bổ sung CC của khách hàng nếu cần."
    : undefined;

  React.useEffect(() => {
    setChoices([]);
    setSelectedTemplateKey(undefined);
    setRecipientEmailState(context?.recipientEmail || "");
    setRecipientName(context?.recipientName || "");
    setSourceToRecipients(context?.sourceToRecipients);
    setSourceCcRecipients(context?.sourceCcRecipients);
    setSystemCcRecipient(undefined);
    setAdditionalCcRecipientsState(getCarriedForwardCc(
      context?.sourceToRecipients,
      context?.sourceCcRecipients,
    ));
    setSubjectState("");
    setBodyState("");
    setIsSending(false);
    setIsSendLocked(false);
    setError(undefined);
    setWarning(undefined);
    setSuccess(undefined);
    setCanRetry(false);
    setFieldErrors({});
    sendInFlightRef.current = false;

    if (!isOpen) {
      setIsLoading(false);
      return undefined;
    }
    if (!context) {
      setIsLoading(false);
      setError("Không có dữ liệu yêu cầu để chuẩn bị email phản hồi.");
      return undefined;
    }
    if (runtime.status === "loading") {
      setIsLoading(true);
      return undefined;
    }
    if (runtime.status === "error") {
      setIsLoading(false);
      setError(runtime.error || "Không thể kết nối chức năng mẫu email FRM.");
      setCanRetry(true);
      return undefined;
    }
    if (!runtime.service) {
      setIsLoading(false);
      setError("Chức năng phản hồi email chưa sẵn sàng.");
      return undefined;
    }

    let disposed = false;
    const controller = new AbortController();
    setIsLoading(true);
    void runtime.service.prepare(context, controller.signal)
      .then((result) => {
        if (disposed) return;
        setChoices(result.choices);
        const preparedSourceTo = result.sourceToRecipients ?? context.sourceToRecipients;
        const preparedSourceCc = result.sourceCcRecipients ?? context.sourceCcRecipients;
        setSourceToRecipients(preparedSourceTo);
        setSourceCcRecipients(preparedSourceCc);
        setAdditionalCcRecipientsState(getCarriedForwardCc(
          preparedSourceTo,
          preparedSourceCc,
        ));
        setSystemCcRecipient(result.systemCcRecipient);
        setWarning(result.warning);
        if (!result.choices.length) {
          setError("Không có mẫu email đã phát hành phù hợp.");
          setCanRetry(true);
          return;
        }
        if (!result.recommendedKey) return;
        const recommended = result.choices.find((choice) =>
          choice.key === result.recommendedKey);
        if (!recommended) {
          setError("Không thể xác định mẫu email được khuyến nghị.");
          setCanRetry(true);
          return;
        }
        setSelectedTemplateKey(recommended.key);
        setSubjectState(recommended.subject);
        setBodyState(recommended.body);
      })
      .catch((reason) => {
        if (disposed || controller.signal.aborted) return;
        setError(getErrorMessage(reason, "Không thể tải mẫu email phù hợp."));
        setCanRetry(true);
      })
      .finally(() => {
        if (!disposed) setIsLoading(false);
      });

    return () => {
      disposed = true;
      controller.abort();
    };
  }, [contextKey, isOpen, loadAttempt, runtime.error, runtime.service, runtime.status]);

  const selectTemplate = React.useCallback((key: string) => {
    const selected = choices.find((choice) => choice.key === key);
    setSelectedTemplateKey(selected?.key);
    setSubjectState(selected?.subject || "");
    setBodyState(selected?.body || "");
    setWarning(undefined);
    setError(undefined);
    setCanRetry(false);
    setFieldErrors((current) => ({
      ...current,
      selectedTemplateKey: undefined,
      subject: undefined,
      body: undefined,
    }));
  }, [choices]);

  const setRecipientEmail = React.useCallback((value: string) => {
    setRecipientEmailState(value);
    setFieldErrors((current) => ({ ...current, recipientEmail: undefined }));
  }, []);

  const setAdditionalCcRecipients = React.useCallback((value: string) => {
    setAdditionalCcRecipientsState(value);
    setFieldErrors((current) => ({ ...current, ccRecipients: undefined }));
  }, []);

  const setSubject = React.useCallback((value: string) => {
    setSubjectState(value);
    setFieldErrors((current) => ({ ...current, subject: undefined }));
  }, []);

  const setBody = React.useCallback((value: string) => {
    setBodyState(value);
    setFieldErrors((current) => ({ ...current, body: undefined }));
  }, []);

  const validate = React.useCallback((): boolean => {
    const nextErrors: IIntakeEmailReplyFieldErrors = {
      selectedTemplateKey: !selectedTemplateKey ? "Vui lòng chọn mẫu email." : undefined,
      recipientEmail: !isValidRecipientList(recipientEmail) ? "Địa chỉ email người nhận không hợp lệ." : undefined,
      ccRecipients: ccError,
      subject: !subject.trim() ? "Vui lòng nhập tiêu đề email." : undefined,
      body: !body.trim() ? "Vui lòng nhập nội dung email." : undefined,
    };

    setFieldErrors(nextErrors);
    if (
      nextErrors.selectedTemplateKey ||
      nextErrors.recipientEmail ||
      nextErrors.ccRecipients ||
      nextErrors.subject ||
      nextErrors.body
    ) {
      setError("Vui lòng kiểm tra các trường thông tin email.");
      return false;
    }
    return true;
  }, [body, ccError, recipientEmail, selectedTemplateKey, subject]);

  const send = React.useCallback(async (): Promise<void> => {
    if (sendInFlightRef.current || isSending || isSendLocked
      || !context || !runtime.service || !validate()) return;
    sendInFlightRef.current = true;
    setIsSending(true);
    setError(undefined);
    setCanRetry(false);
    setSuccess(undefined);
    try {
      const result = await runtime.service.send({
        context: { ...context, sourceToRecipients, sourceCcRecipients },
        selectedTemplateKey: selectedTemplateKey!,
        recipientEmail,
        recipientName,
        additionalCcRecipients: splitIntakeEmailRecipients(additionalCcRecipients),
        subject,
        body,
      });
      setIsSendLocked(true);
      setSuccess("Email phản hồi đã được gửi thành công.");
      if (result.status === "sent_with_tracking_error") {
        setWarning(result.warning);
        onSendWarning?.(result.warning);
      } else {
        setWarning(undefined);
        onSent?.();
      }
    } catch (reason) {
      sendInFlightRef.current = false;
      const message = getErrorMessage(reason, "Không thể gửi email phản hồi.");
      setError(message);
      onSendFailed?.(message);
    } finally {
      setIsSending(false);
    }
  }, [
    body,
    context,
    isSendLocked,
    isSending,
    onSent,
    onSendFailed,
    onSendWarning,
    additionalCcRecipients,
    recipientEmail,
    recipientName,
    runtime.service,
    selectedTemplateKey,
    sourceToRecipients,
    sourceCcRecipients,
    subject,
    validate,
  ]);

  const retry = React.useCallback(() => {
    if (runtime.status === "error") {
      runtime.retry();
      return;
    }
    setCanRetry(false);
    setLoadAttempt((current) => current + 1);
  }, [runtime]);

  const canSend = Boolean(
    runtime.status === "ready"
    && runtime.service
    && selectedTemplateKey
    && recipientEmail.trim()
    && subject.trim()
    && body.trim()
    && !isLoading
    && !isSending
    && !isSendLocked,
  );

  return {
    choices,
    selectedTemplateKey,
    recipientEmail,
    recipientName,
    subject,
    body,
    isLoading,
    isSending,
    isSendLocked,
    canSend: canSend && !ccError,
    requiredCcRecipients: requiredCcRecipients.join("; "),
    ccRecipients: ccRecipients.join("; "),
    additionalCcRecipients,
    ccWarning,
    ccError,
    error,
    warning,
    success,
    canRetry,
    fieldErrors,
    setRecipientEmail,
    setAdditionalCcRecipients,
    setSubject,
    setBody,
    selectTemplate,
    retry,
    send,
  };
};
