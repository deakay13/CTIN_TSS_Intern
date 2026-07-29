import type {
  EmailTemplateType,
  IEmailTemplateVersion,
} from "../models/emailTemplate";

export interface IEmailTemplateRepository {
  list(signal?: AbortSignal): Promise<readonly IEmailTemplateVersion[]>;
  get(
    templateType: EmailTemplateType,
    version: number,
    signal?: AbortSignal,
  ): Promise<IEmailTemplateVersion | undefined>;
  saveDraft(template: IEmailTemplateVersion): Promise<IEmailTemplateVersion>;
  publish(
    templateType: EmailTemplateType,
    version: number,
  ): Promise<IEmailTemplateVersion>;
  archive(
    templateType: EmailTemplateType,
    version: number,
  ): Promise<IEmailTemplateVersion>;
}
