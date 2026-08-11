import * as React from "react";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";

import { ActionButton } from "@core/ui/buttons";
import { ConfirmDialog } from "@core/ui/fields";
import type { ITicket } from "../../models/ITicket";
import type {
  ITicketWorkflowFormGateway,
  ITicketDynamicFormFinding,
  ITicketResolvedDynamicForm,
  ITicketStoredFormResponse,
  TicketDynamicFormAction,
  TicketDynamicFormAnswers,
} from "../../contracts/ITicketDependencyGateways";
import { TicketDynamicFormField } from "./TicketDynamicFormField";
import styles from "./TicketActionPanel.module.scss";
import type { ITicketResolutionContent } from "../../contracts/ITicketContracts";
import { TicketResolutionContentFields, type TicketResolutionContentMode } from "./TicketResolutionContentFields";
import { supplementalFormFields, syncTicketResolutionAnswers, validateTicketResolutionFields } from "./ticketResolutionFormSync";

export interface ITicketReasonActionFormProps {
  ticket: ITicket;
  title: string;
  submitLabel: string;
  placeholder: string;
  reasonRequired?: boolean;
  dynamicFormAction?: TicketDynamicFormAction;
  closureFormGateway?: ITicketWorkflowFormGateway;
  resolutionContentMode?: Extract<TicketResolutionContentMode, "close" | "readonly">;
  onBack(): void;
  onSubmit(ticketId: number, reason: string, expectedVersion?: string, formResponseId?: number, content?: ITicketResolutionContent): Promise<void> | void;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketReasonActionForm: React.FC<ITicketReasonActionFormProps> = ({
  ticket,
  title,
  submitLabel,
  placeholder,
  reasonRequired = true,
  dynamicFormAction,
  closureFormGateway,
  resolutionContentMode,
  onBack,
  onSubmit,
  onSuccess,
  onError,
}) => {
  const [reason, setReason] = React.useState("");
  const [content, setContent] = React.useState<ITicketResolutionContent>({
    rootCause: ticket.rootCause,
    workaround: ticket.workaround,
    resolution: ticket.resolution,
  });
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [resolvedForm, setResolvedForm] = React.useState<ITicketResolvedDynamicForm>();
  const [answers, setAnswers] = React.useState<TicketDynamicFormAnswers>({});
  const [formFindings, setFormFindings] = React.useState<readonly ITicketDynamicFormFinding[]>([]);
  const [storedResponse, setStoredResponse] = React.useState<ITicketStoredFormResponse>();
  const [isFormLoading, setIsFormLoading] = React.useState(Boolean(dynamicFormAction));
  const [formError, setFormError] = React.useState<string>();
  const [reloadKey, setReloadKey] = React.useState(0);
  const resolutionContentIncomplete = Boolean(resolutionContentMode)
    && (!content.rootCause?.trim() || !content.workaround?.trim() || !content.resolution?.trim());

  React.useEffect(() => {
    let active = true;
    setResolvedForm(undefined);
    setFormFindings([]);
    setStoredResponse(undefined);
    setFormError(undefined);
    if (!dynamicFormAction) {
      setIsFormLoading(false);
      return () => { active = false; };
    }
    if (!closureFormGateway) {
      setFormError("FRM workflow form gateway is not configured.");
      setIsFormLoading(false);
      return () => { active = false; };
    }
    setIsFormLoading(true);
    void closureFormGateway.resolveForAction({
      ticketId: ticket.id,
      action: dynamicFormAction,
      customerKey: ticket.customerSnapshot?.code,
      projectKey: ticket.projectSnapshot?.code,
      ticketTypeKey: ticket.ticketType,
      severityCode: ticket.severityCode,
      statusKey: String(ticket.status),
    }).then((form) => {
      if (!active) return;
      const configurationError = validateTicketResolutionFields(form.fields);
      if (configurationError) {
        setFormError(configurationError);
        return;
      }
      setResolvedForm(form);
      setAnswers((current) => form.fields.reduce<TicketDynamicFormAnswers>((result, field) => ({
        ...result,
        [field.fieldCode]: Object.prototype.hasOwnProperty.call(current, field.fieldCode)
          ? current[field.fieldCode]
          : field.defaultValue,
      }), {}));
    }).catch((error) => {
      if (active) setFormError(error instanceof Error ? error.message : `Không thể tải biểu mẫu ${dynamicFormAction}.`);
    }).finally(() => {
      if (active) setIsFormLoading(false);
    });
    return () => { active = false; };
  }, [closureFormGateway, dynamicFormAction, reloadKey, ticket.customerSnapshot?.code, ticket.id, ticket.projectSnapshot?.code, ticket.severityCode, ticket.status, ticket.ticketType]);

  const handleSubmit = async (): Promise<void> => {
    if (reasonRequired && !reason.trim()) return;
    if (resolutionContentIncomplete) return;
    setIsSubmitting(true);
    try {
      let response = storedResponse;
      if (dynamicFormAction) {
        if (!closureFormGateway || !resolvedForm) return;
        if (!response) {
          const result = await closureFormGateway.validateAndStore({
            ticketId: ticket.id,
            templateCode: resolvedForm.templateCode,
            version: resolvedForm.version,
            answers: resolutionContentMode
              ? syncTicketResolutionAnswers(resolvedForm.fields, answers, content)
              : answers,
          });
          setFormFindings(result.findings);
          if (!result.response) {
            if (result.findings.some(isStaleBusinessReleaseFinding)) {
              setFormError("Biểu mẫu đã có bản phát hành mới hoặc không còn được phát hành. Câu trả lời vẫn được giữ; hãy tải lại biểu mẫu trước khi gửi lại.");
            }
            return;
          }
          if (result.response.templateCode !== resolvedForm.templateCode || result.response.version !== resolvedForm.version) {
            throw new Error("FRM trả về response không khớp bản phát hành đã resolve.");
          }
          response = result.response;
          setStoredResponse(response);
        }
      }
      await onSubmit(ticket.id, reason.trim(), ticket.version, response?.responseId, resolutionContentMode ? content : undefined);
      setIsConfirmOpen(false);
      onSuccess(`${submitLabel} thành công.`);
    } catch (error) {
      onError(toTicketUserMessage(error, `Không thể ${submitLabel.toLowerCase()}.`));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formBox}>
      <h4>{title}</h4>
      {resolutionContentMode && (
        <TicketResolutionContentFields
          value={content}
          mode={resolutionContentMode}
          disabled={isSubmitting || Boolean(storedResponse)}
          onChange={resolutionContentMode === "close" ? setContent : undefined}
        />
      )}
      {resolutionContentIncomplete && (
        <div role="alert" className={styles.formError}>Cần nhập đủ Nguyên nhân gốc, Giải pháp tạm thời và Giải pháp cuối cùng trước khi đóng Ticket.</div>
      )}
      <div className={styles.fieldBlock}>
        <label className={styles.fieldLabel}>
          Lý do / Ghi chú{reasonRequired ? <b aria-hidden="true"> *</b> : ""}
        </label>
        <input
          className={styles.textInput}
          disabled={isSubmitting || Boolean(storedResponse)}
          onChange={(event) => setReason(event.target.value)}
          placeholder={placeholder}
          type="text"
          value={reason}
        />
      </div>
      {dynamicFormAction && (
        <div className={styles.fieldBlock}>
          <div className={styles.dynamicFormHeader}>
            <label className={styles.fieldLabel}>Biểu mẫu {dynamicFormAction}</label>
            {resolvedForm && <span>{resolvedForm.templateCode} · v{resolvedForm.version}</span>}
          </div>
          {isFormLoading && <div role="status">Đang tải biểu mẫu FRM...</div>}
          {formError && (
            <div role="alert" className={styles.formError}>
              <span>{formError}</span>
              <ActionButton iconName="Sync" label="Thử tải lại biểu mẫu" onClick={() => setReloadKey((value) => value + 1)} size="small" variant="ghost" />
            </div>
          )}
          {resolvedForm && (
            <div className={styles.dynamicFormBox}>
              <strong>{resolvedForm.name}</strong>
              {supplementalFormFields(resolvedForm.fields).map((field) => (
                <TicketDynamicFormField
                  key={field.fieldCode}
                  field={field}
                  value={answers[field.fieldCode]}
                  errorMessage={formFindings.find((finding) => finding.fieldCode === field.fieldCode)?.message}
                  disabled={isSubmitting || Boolean(storedResponse)}
                  onChange={(value) => setAnswers((current) => ({ ...current, [field.fieldCode]: value }))}
                />
              ))}
              {storedResponse && (
                <div className={styles.helperText}>
                  Biểu mẫu đã được lưu; lần thử lại sẽ tái sử dụng response #{storedResponse.responseId}.
                  <ActionButton
                    iconName="Edit"
                    label="Chỉnh sửa và tạo response mới"
                    onClick={() => { setStoredResponse(undefined); setFormFindings([]); }}
                    size="small"
                    variant="ghost"
                  />
                </div>
              )}
              {formFindings.length > 0 && <div role="alert" className={styles.formError}>{formFindings.map((finding) => finding.message).join(" ")}</div>}
            </div>
          )}
        </div>
      )}
      <div className={styles.stickyFooter}>
        <ActionButton disabled={isSubmitting} iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={isSubmitting || isFormLoading || Boolean(formError) || Boolean(dynamicFormAction && !resolvedForm) || (reasonRequired && !reason.trim()) || resolutionContentIncomplete}
          iconName="Completed"
          label={isSubmitting ? "Đang xử lý..." : submitLabel}
          loading={isSubmitting}
          onClick={() => setIsConfirmOpen(true)}
          variant="full"
        />
      </div>
      <ConfirmDialog
        open={isConfirmOpen}
        title={`Xác nhận ${submitLabel.toLowerCase()}`}
        subText={`Bạn có chắc muốn ${submitLabel.toLowerCase()} Ticket ${ticket.ticketNumber || `#${ticket.id}`}?`}
        onConfirm={() => void handleSubmit()}
        onCancel={() => setIsConfirmOpen(false)}
      />
    </div>
  );
};

function isStaleBusinessReleaseFinding(finding: ITicketDynamicFormFinding): boolean {
  return finding.code === "TEMPLATE_NOT_PUBLISHED" || finding.code === "STALE_BUSINESS_RELEASE";
}
