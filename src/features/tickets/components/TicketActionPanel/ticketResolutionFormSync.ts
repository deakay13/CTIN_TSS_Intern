import type {
  ITicketDynamicFormField,
  TicketDynamicFormAnswers,
} from "../../contracts/ITicketDependencyGateways";
import type { ITicketResolutionContent } from "../../contracts/ITicketContracts";

export const TICKET_RESOLUTION_FIELD_CODES = ["RootCause", "Workaround", "Resolution"] as const;

export function isTicketResolutionField(fieldCode: string): boolean {
  return TICKET_RESOLUTION_FIELD_CODES.indexOf(fieldCode as typeof TICKET_RESOLUTION_FIELD_CODES[number]) >= 0;
}

export function validateTicketResolutionFields(fields: readonly ITicketDynamicFormField[]): string | undefined {
  const invalid = fields.find((field) => isTicketResolutionField(field.fieldCode) && field.type !== "MultipleLines");
  return invalid
    ? `Trường tích hợp ${invalid.fieldCode} phải có kiểu MultipleLines trong template FRM.`
    : undefined;
}

export function supplementalFormFields(fields: readonly ITicketDynamicFormField[]): readonly ITicketDynamicFormField[] {
  return fields.filter((field) => !isTicketResolutionField(field.fieldCode));
}

export function syncTicketResolutionAnswers(
  fields: readonly ITicketDynamicFormField[],
  answers: TicketDynamicFormAnswers,
  content: ITicketResolutionContent,
): TicketDynamicFormAnswers {
  const result: Record<string, import("../../contracts/ITicketDependencyGateways").TicketDynamicFormValue> = { ...answers };
  fields.forEach((field) => {
    if (field.fieldCode === "RootCause") result.RootCause = content.rootCause || "";
    if (field.fieldCode === "Workaround") result.Workaround = content.workaround || "";
    if (field.fieldCode === "Resolution") result.Resolution = content.resolution || "";
  });
  return result;
}
