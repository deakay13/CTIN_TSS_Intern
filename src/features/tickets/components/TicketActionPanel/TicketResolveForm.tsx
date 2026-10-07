import * as React from "react";
import { toTicketUserMessage } from "../../viewmodels/ticketUserMessage";

import { ActionButton } from "@core/ui/buttons";
import type { ITicket } from "../../models/ITicket";
import type {
  ITicketWorkflowFormGateway,
  TicketDynamicFormAnswers,
  ITicketDynamicFormField,
  ITicketDynamicFormFinding,
  ITicketResolvedDynamicForm,
  ITicketStoredFormResponse,
} from "../../contracts/ITicketDependencyGateways";
import styles from "../../styles/TicketActionPanel.module.scss";
import { TicketDynamicFormField } from "./TicketDynamicFormField";
import type { ITicketResolutionContent } from "../../contracts/ITicketContracts";
import { TicketResolutionContentFields } from "./TicketResolutionContentFields";
import {
  getTicketResolutionContentErrors,
  getTicketResolutionContentRequirements,
  initializeTicketDynamicFormAnswers,
  supplementalFormFields,
  syncTicketResolutionAnswers,
  validateTicketResolutionFields,
} from "./ticketResolutionFormSync";

export interface ITicketResolveFormProps {
  ticket: ITicket;
  onBack(): void;
  onResolve?(
    ticketId: number | string,
    content: ITicketResolutionContent,
    expectedVersion?: string,
    closureFormResponseId?: number,
  ): Promise<void> | void;
  closureFormGateway?: ITicketWorkflowFormGateway;
  onSuccess(message: string): void;
  onError(message: string): void;
}

export const TicketResolveForm: React.FC<ITicketResolveFormProps> = ({
  ticket,
  onBack,
  onResolve,
  closureFormGateway,
  onSuccess,
  onError,
}) => {
  const [content, setContent] = React.useState<ITicketResolutionContent>({
    rootCause: ticket.rootCause,
    workaround: ticket.workaround,
    resolution: ticket.resolution,
  });
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [resolvedForm, setResolvedForm] = React.useState<ITicketResolvedDynamicForm>();
  const [answers, setAnswers] = React.useState<TicketDynamicFormAnswers>({});
  const [formFindings, setFormFindings] = React.useState<readonly ITicketDynamicFormFinding[]>([]);
  const [storedResponse, setStoredResponse] = React.useState<ITicketStoredFormResponse>();
  const [isFormLoading, setIsFormLoading] = React.useState(true);
  const [formError, setFormError] = React.useState<string>();
  const [formReloadKey, setFormReloadKey] = React.useState(0);

  React.useEffect(() => {
    let active = true;
    setResolvedForm(undefined);
    setFormFindings([]);
    setStoredResponse(undefined);
    setFormError(undefined);
    setIsFormLoading(true);

    if (!closureFormGateway) {
      setFormError("FRM chưa sẵn sàng hoặc bạn chưa có quyền sử dụng biểu mẫu động.");
      setIsFormLoading(false);
      return () => { active = false; };
    }

    void closureFormGateway.resolveForAction({
      ticketId: ticket.id,
      action: "Resolve",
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
      setAnswers((current) => initializeTicketDynamicFormAnswers(form.fields, current));
    }).catch((reason) => {
      if (active) setFormError(toTicketUserMessage(reason, "Không thể tải biểu mẫu hoàn tất xử lý."));
    }).finally(() => {
      if (active) setIsFormLoading(false);
    });

    return () => { active = false; };
  }, [
    closureFormGateway,
    ticket.customerSnapshot?.code,
    ticket.id,
    ticket.projectSnapshot?.code,
    ticket.severityCode,
    ticket.status,
    ticket.ticketType,
    formReloadKey,
  ]);

  const handleSubmit = async (): Promise<void> => {
    if (!onResolve || !closureFormGateway || !resolvedForm || !content.resolution?.trim()) return;
    setIsSubmitting(true);
    setFormFindings([]);
    try {
      let response = storedResponse;
      if (!response) {
        const result = await closureFormGateway.validateAndStore({
          ticketId: ticket.id,
          action: "Resolve",
          customerKey: ticket.customerSnapshot?.code,
          projectKey: ticket.projectSnapshot?.code,
          ticketTypeKey: ticket.ticketType,
          severityCode: ticket.severityCode,
          statusKey: String(ticket.status),
          templateCode: resolvedForm.templateCode,
          version: resolvedForm.version,
          answers: syncTicketResolutionAnswers(resolvedForm.fields, answers, content),
        });
        setFormFindings(result.findings);
        if (!result.response) {
          if (result.findings.some(isStaleBusinessReleaseFinding)) {
            setFormError("Biểu mẫu đã có bản phát hành mới hoặc không còn được phát hành. Câu trả lời vẫn được giữ; hãy tải lại biểu mẫu trước khi gửi lại.");
          }
          return;
        }
        if (result.response.templateCode !== resolvedForm.templateCode || result.response.version !== resolvedForm.version) {
          throw new Error("Phản hồi FRM không khớp với bản biểu mẫu đã chọn.");
        }
        response = result.response;
        setStoredResponse(response);
      }
      await onResolve(
        ticket.id,
        content,
        ticket.version,
        response.responseId,
      );
      onSuccess("Đã hoàn tất xử lý phiếu.");
    } catch (err) {
      onError(toTicketUserMessage(err, "Không thể hoàn tất xử lý phiếu."));
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitDisabled = isSubmitting || isFormLoading || !!formError || !resolvedForm || !content.resolution?.trim();
  const resolutionContentRequiredFields = resolvedForm
    ? { ...getTicketResolutionContentRequirements(resolvedForm.fields), rootCause: false, workaround: false, resolution: true }
    : undefined;
  const resolutionContentErrors = getTicketResolutionContentErrors(formFindings);

  return (
    <div className={styles.formBox}>
      <h4>Hoàn tất xử lý</h4>
      {!content.resolution?.trim() && (
        <div role="alert" className={styles.formError}>Giải pháp cuối cùng là trường bắt buộc khi hoàn tất xử lý.</div>
      )}
      <TicketResolutionContentFields
        value={content}
        mode="resolve"
        disabled={isSubmitting || Boolean(storedResponse)}
        errors={resolutionContentErrors}
        requiredFields={resolutionContentRequiredFields}
        onChange={setContent}
      />
      <div className={styles.fieldBlock}>
        <div className={styles.dynamicFormHeader}>
          <label className={styles.fieldLabel}>Biểu mẫu hoàn tất xử lý</label>
          {resolvedForm && <span>{resolvedForm.templateCode} · v{resolvedForm.version}</span>}
        </div>
        {isFormLoading && <div role="status">Đang tải biểu mẫu FRM...</div>}
        {formError && (
          <div role="alert" className={styles.formError}>
            <span>{formError}</span>
            <ActionButton
              iconName="Sync"
              label="Thử tải lại biểu mẫu"
              onClick={() => setFormReloadKey((current) => current + 1)}
              size="small"
              variant="ghost"
            />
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
                disabled={isSubmitting || !!storedResponse}
                onChange={(value) => setAnswers((current) => ({ ...current, [field.fieldCode]: value }))}
              />
            ))}
            {storedResponse && (
              <div className={styles.helperText}>
                Biểu mẫu đã được lưu. Có thể thử lại chuyển trạng thái bằng chính phản hồi này.
                <ActionButton
                  iconName="Edit"
                  label="Chỉnh sửa và tạo phản hồi mới"
                  onClick={() => { setStoredResponse(undefined); setFormFindings([]); }}
                  size="small"
                  variant="ghost"
                />
              </div>
            )}
            {formFindings.length > 0 && (
              <div role="alert" className={styles.formError}>
                {formFindings.map((finding) => finding.message).join(" ")}
              </div>
            )}
          </div>
        )}
      </div>
      <div className={styles.stickyFooter}>
        <ActionButton iconName="Cancel" label="Quay lại" onClick={onBack} variant="ghost" />
        <ActionButton
          disabled={submitDisabled}
          iconName="CheckMark"
          label={isSubmitting ? "Đang gửi..." : "Xác nhận hoàn tất"}
          loading={isSubmitting}
          onClick={() => void handleSubmit()}
          variant="full"
        />
      </div>
    </div>
  );
};

function isStaleBusinessReleaseFinding(finding: ITicketDynamicFormFinding): boolean {
  return finding.code === "TEMPLATE_NOT_PUBLISHED"
    || finding.code === "STALE_BUSINESS_RELEASE"
    || finding.code === "TEMPLATE_SELECTION_STALE";
}
