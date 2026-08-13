import type { RuntimeEmailTemplateService } from "@features/dynamicForms";
import type { IFormTemplateScope } from
  "@features/dynamicForms/models/formTemplate";
import type {
  IIntakeEmailReplyContext,
  IIntakeEmailTemplateChoiceSet,
  IIntakeEmailTemplateGateway,
} from "@features/intakeRequest";

const SCOPE_LABELS: Record<IFormTemplateScope["type"], string> = {
  Customer: "Khách hàng",
  Project: "Dự án",
  TicketType: "Loại phiếu",
  Severity: "Mức độ",
  Status: "Trạng thái",
  Default: "Mặc định",
};

const scopeLabel = (scope: IFormTemplateScope): string =>
  scope.type === "Default"
    ? SCOPE_LABELS.Default
    : `${SCOPE_LABELS[scope.type]}: ${scope.valueKey}`;

export class FrmIntakeEmailTemplateGateway implements IIntakeEmailTemplateGateway {
  public constructor(
    private readonly runtimeEmailTemplates: RuntimeEmailTemplateService,
  ) {}

  public async prepare(
    context: IIntakeEmailReplyContext,
    signal?: AbortSignal,
  ): Promise<IIntakeEmailTemplateChoiceSet> {
    const result = await this.runtimeEmailTemplates.prepareChoices({
      templateType: "Acknowledgement",
      customerKey: context.customerKey,
      projectKey: context.projectKey,
      ticketTypeKey: context.ticketTypeKey,
      severityCode: context.severityCode,
      statusKey: context.statusKey,
      variables: {
        TicketNumber: context.referenceCode,
        Summary: context.summary,
        Status: context.statusKey,
        SeverityCode: context.severityCode,
        RequesterName: context.recipientName,
        RequesterEmail: context.recipientEmail,
        AssigneeName: context.assigneeName,
        AssigneeEmail: context.assigneeEmail,
        AssigneePhone: undefined,
        IssueDescription: context.issueDescription,
        RootCause: context.rootCause,
        Workaround: context.workaround,
        Resolution: context.resolution,
        EscalationLevel: undefined,
        EscalationReason: undefined,
      },
    }, signal);

    return {
      choices: result.choices.map((choice) => ({
        key: choice.key,
        name: choice.name,
        scopeLabel: scopeLabel(choice.scope),
        subject: choice.subject,
        body: choice.body,
      })),
      recommendedKey: result.recommendedKey,
      warning: result.isAmbiguous
        ? "Có nhiều mẫu email cùng phạm vi và độ ưu tiên. Vui lòng chọn một mẫu trước khi gửi."
        : undefined,
    };
  }
}
