import type { IFormFieldDefinition } from "./formField";
import type { FormAnswers, IFormResponse } from "./formResponse";
import type {
  FormTemplateAction,
  IFormTemplateVersion,
} from "./formTemplate";
import type { IRuntimeTemplateResolutionDiagnostics } from "../services/policies/runtimeTemplateResolver";

export interface IRuntimeFormContext {
  action: FormTemplateAction;
  authorizationScope?: { readonly type: string; readonly valueKey?: string };
  customerKey?: string;
  projectKey?: string;
  ticketTypeKey?: string;
  severityCode?: string;
  statusKey?: string;
  at?: Date;
}

export interface IResolvedRuntimeForm {
  template: IFormTemplateVersion;
  fields: readonly IFormFieldDefinition[];
  diagnostics?: IRuntimeTemplateResolutionDiagnostics;
}

export interface IFormValidationFinding {
  fieldCode?: string;
  code: string;
  message: string;
}

export interface IRuntimeFormSubmission {
  ticketId: number;
  templateCode: string;
  version: number;
  answers: FormAnswers;
}

export interface IRuntimeFormSubmissionResult {
  response?: IFormResponse;
  findings: readonly IFormValidationFinding[];
}
