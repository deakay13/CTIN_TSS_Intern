import type { IEmailTemplateVersion } from "@features/dynamicForms/models/emailTemplate";
import type { IFormFieldDefinition } from "@features/dynamicForms/models/formField";
import type { IFormResponse } from "@features/dynamicForms/models/formResponse";
import type { IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";
import {
  MOCK_EMAIL_TEMPLATES,
  MOCK_FORM_FIELDS,
  MOCK_FORM_TEMPLATES,
} from "./mockFrmSeeds";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export default class MockFrmStore {
  public formTemplates: IFormTemplateVersion[] =
    clone(MOCK_FORM_TEMPLATES) as IFormTemplateVersion[];
  public formFields: Record<string, IFormFieldDefinition[]> =
    clone(MOCK_FORM_FIELDS) as Record<string, IFormFieldDefinition[]>;
  public formResponses: IFormResponse[] = [];
  public emailTemplates: IEmailTemplateVersion[] =
    clone(MOCK_EMAIL_TEMPLATES) as IEmailTemplateVersion[];

  public reset(): void {
    this.formTemplates = clone(MOCK_FORM_TEMPLATES) as IFormTemplateVersion[];
    this.formFields = clone(MOCK_FORM_FIELDS) as Record<string, IFormFieldDefinition[]>;
    this.formResponses = [];
    this.emailTemplates = clone(MOCK_EMAIL_TEMPLATES) as IEmailTemplateVersion[];
  }
}

export const cloneMockFrmValue = clone;
