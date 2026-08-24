import type {
  EmailVariableValues,
  RuntimeEmailTemplateService,
} from "@features/dynamicForms";
import type { IFormTemplateScope } from
  "@features/dynamicForms/models/formTemplate";
import type {
  IIntakeEmailReplyContext,
  IIntakeEmailTemplateChoiceSet,
  IIntakeEmailTemplateGateway,
} from "@features/intakeRequest";

import type {
  IIntakeEmailContact,
  IIntakeEmailContactResolver,
} from "./SharePointIntakeEmailContactResolver";

const SCOPE_LABELS: Record<IFormTemplateScope["type"], string> = {
  Customer: "Khách hàng",
  Project: "Dự án",
  TicketType: "Loại phiếu",
  Severity: "Mức độ",
  Status: "Trạng thái",
  Default: "Mặc định",
};

const ASSIGNEE_CONTACT_REQUIRED_MESSAGE =
  "Kỹ sư được phân công chưa có thông tin liên hệ đầy đủ trong danh mục nhân viên.";

const scopeLabel = (scope: IFormTemplateScope): string =>
  scope.type === "Default"
    ? SCOPE_LABELS.Default
    : `${SCOPE_LABELS[scope.type]}: ${scope.valueKey}`;

const getAssigneeNameSource = (
  contact: IIntakeEmailContact,
  name?: string,
): string => {
  if (contact.found && name) return "TSS_Employees.FullName";
  if (name) return "context.assigneeName fallback";
  return "No assignee or acknowledgement operator name is available";
};

const getAssigneePhoneSource = (
  contact: IIntakeEmailContact,
  phone: string | undefined,
  lookupFailed: boolean,
  assigneeEmail?: string,
): string => {
  if (phone) return "TSS_Employees.Phone";
  if (lookupFailed) return "Unable to read TSS_Employees";
  if (contact.found) return "Matching TSS_Employees record has no Phone value";
  if (assigneeEmail?.trim()) {
    return "No matching TSS_Employees record for the acknowledgement contact";
  }
  return "No assignee or acknowledgement operator email is available";
};

export class FrmIntakeEmailTemplateGateway implements IIntakeEmailTemplateGateway {
  public constructor(
    private readonly runtimeEmailTemplates: RuntimeEmailTemplateService,
    private readonly contactResolver: IIntakeEmailContactResolver,
  ) {}

  public async prepare(
    context: IIntakeEmailReplyContext,
    signal?: AbortSignal,
  ): Promise<IIntakeEmailTemplateChoiceSet> {
    const assigneeEmail = context.assigneeEmail?.trim();
    if (!assigneeEmail) {
      throw new Error("Phiếu chưa được phân công kỹ sư xử lý. Vui lòng phân công trước khi gửi email.");
    }

    let contact: IIntakeEmailContact = {
      name: undefined,
      found: false,
    };
    let contactLookupFailed = false;
    try {
      contact = await this.contactResolver.resolve({
        email: assigneeEmail,
        fallbackName: context.assigneeName,
      }, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      contactLookupFailed = true;
    }
    if (!contact.found || !contact.name || !contact.phone) {
      throw new Error(ASSIGNEE_CONTACT_REQUIRED_MESSAGE);
    }

    const variables: EmailVariableValues = {
      TicketNumber: context.referenceCode,
      Summary: context.summary,
      Status: context.statusKey,
      SeverityCode: context.severityCode,
      RequesterName: context.recipientName,
      RequesterEmail: context.recipientEmail,
      AssigneeName: contact.name,
      AssigneeEmail: assigneeEmail,
      AssigneePhone: contact.phone,
      IssueDescription: context.issueDescription,
      RootCause: context.rootCause,
      Workaround: context.workaround,
      Resolution: context.resolution,
      EscalationLevel: undefined,
      EscalationReason: undefined,
    };
    console.info("[TSS_INTAKE_EMAIL_ASSIGNEE_VARIABLES]", JSON.stringify({
      event: "TSS_INTAKE_EMAIL_ASSIGNEE_VARIABLES",
      ticketId: context.ticketId ?? null,
      intakeId: context.intakeId ?? null,
      referenceCode: context.referenceCode,
      context: {
        assigneeName: context.assigneeName ?? null,
        assigneeEmail: context.assigneeEmail ?? null,
      },
      templateVariables: {
        AssigneeName: variables.AssigneeName ?? null,
        AssigneeEmail: variables.AssigneeEmail ?? null,
        assigneePhonePresent: Boolean(variables.AssigneePhone?.trim()),
      },
      diagnosis: {
        missingAssigneeName: !variables.AssigneeName?.trim(),
        missingAssigneePhone: !variables.AssigneePhone?.trim(),
        assigneeNameSource: getAssigneeNameSource(
          contact,
          variables.AssigneeName,
        ),
        assigneePhoneSource: getAssigneePhoneSource(
          contact,
          variables.AssigneePhone,
          contactLookupFailed,
          context.assigneeEmail,
        ),
        contactLookupFailed,
      },
    }, null, 2));

    const result = await this.runtimeEmailTemplates.prepareChoices({
      templateType: "Acknowledgement",
      customerKey: context.customerKey,
      projectKey: context.projectKey,
      ticketTypeKey: context.ticketTypeKey,
      severityCode: context.severityCode,
      statusKey: context.statusKey,
      variables,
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
