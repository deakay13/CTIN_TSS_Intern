import type {
  IEmailTemplateIdentity,
  IEmailTemplateVersion,
} from "../models/emailTemplate";

export interface IEmailTemplateRepository {
  list(signal?: AbortSignal): Promise<readonly IEmailTemplateVersion[]>;
  get(
    identity: IEmailTemplateIdentity,
    signal?: AbortSignal,
  ): Promise<IEmailTemplateVersion | undefined>;
  saveDraft(template: IEmailTemplateVersion): Promise<IEmailTemplateVersion>;
  publish(identity: IEmailTemplateIdentity): Promise<IEmailTemplateVersion>;
  archive(identity: IEmailTemplateIdentity): Promise<IEmailTemplateVersion>;
}
