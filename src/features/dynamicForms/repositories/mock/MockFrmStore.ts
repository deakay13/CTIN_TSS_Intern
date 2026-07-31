import type {
  IEmailTemplateVersion,
  IFormFieldDefinition,
  IFormResponse,
  IFormTemplateVersion,
} from "@features/dynamicForms";
import { getTemplateCodeVersionKey } from "@features/dynamicForms/services/policies/templateVersionPolicy";
import {
  INITIAL_MOCK_EMAIL_TEMPLATES,
  INITIAL_MOCK_FORM_FIELDS,
  INITIAL_MOCK_FORM_TEMPLATES,
} from "./mockFrmSeeds";

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface IMockFrmState {
  templates: IFormTemplateVersion[];
  fieldsByTemplateVersion: Record<string, IFormFieldDefinition[]>;
  responses: IFormResponse[];
  emailTemplates: IEmailTemplateVersion[];
}

export class MockFrmStore {
  private templates: IFormTemplateVersion[] = [];
  private fieldsByTemplateVersion: Record<string, IFormFieldDefinition[]> = {};
  private responses: IFormResponse[] = [];
  private emailTemplates: IEmailTemplateVersion[] = [];
  private responseCounter = 1;

  public constructor(
    initialTemplates: readonly IFormTemplateVersion[] = INITIAL_MOCK_FORM_TEMPLATES,
    initialFields: Readonly<Record<string, readonly IFormFieldDefinition[]>> = INITIAL_MOCK_FORM_FIELDS,
    initialEmailTemplates: readonly IEmailTemplateVersion[] = INITIAL_MOCK_EMAIL_TEMPLATES,
  ) {
    this.reset(initialTemplates, initialFields, initialEmailTemplates);
  }

  public reset(
    templates: readonly IFormTemplateVersion[] = INITIAL_MOCK_FORM_TEMPLATES,
    fields: Readonly<Record<string, readonly IFormFieldDefinition[]>> = INITIAL_MOCK_FORM_FIELDS,
    emailTemplates: readonly IEmailTemplateVersion[] = INITIAL_MOCK_EMAIL_TEMPLATES,
  ): void {
    this.templates = clone(templates as IFormTemplateVersion[]);
    this.fieldsByTemplateVersion = clone(fields as Record<string, IFormFieldDefinition[]>);
    this.emailTemplates = clone(emailTemplates as IEmailTemplateVersion[]);
    this.responses = [];
    this.responseCounter = 1;
  }

  public getTemplates(): readonly IFormTemplateVersion[] {
    return clone(this.templates);
  }

  public setTemplates(templates: readonly IFormTemplateVersion[]): void {
    this.templates = clone(templates as IFormTemplateVersion[]);
  }

  public getFields(
    templateCode: string,
    version: number,
  ): readonly IFormFieldDefinition[] {
    const key = getTemplateCodeVersionKey(templateCode, version);
    return clone(this.fieldsByTemplateVersion[key] || []);
  }

  public setFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): readonly IFormFieldDefinition[] {
    const key = getTemplateCodeVersionKey(templateCode, version);
    this.fieldsByTemplateVersion[key] = clone(fields as IFormFieldDefinition[]);
    return clone(this.fieldsByTemplateVersion[key]);
  }

  public getResponses(): readonly IFormResponse[] {
    return clone(this.responses);
  }

  public addResponse(response: IFormResponse): IFormResponse {
    const nextId = response.id || `MOCK-RESP-${this.responseCounter++}`;
    const saved: IFormResponse = clone({ ...response, id: nextId });
    this.responses.push(saved);
    return clone(saved);
  }

  public getEmailTemplates(): readonly IEmailTemplateVersion[] {
    return clone(this.emailTemplates);
  }

  public setEmailTemplates(templates: readonly IEmailTemplateVersion[]): void {
    this.emailTemplates = clone(templates as IEmailTemplateVersion[]);
  }
}
