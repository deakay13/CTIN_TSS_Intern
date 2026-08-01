import type {
  IEmailTemplateIdentity,
  IEmailTemplate,
} from "../models/emailTemplate";

export interface IEmailTemplateRepository {
  list(signal?: AbortSignal): Promise<readonly IEmailTemplate[]>;
  get(
    identity: IEmailTemplateIdentity,
    signal?: AbortSignal,
  ): Promise<IEmailTemplate | undefined>;
  saveDraft(template: IEmailTemplate): Promise<IEmailTemplate>;
  publish(identity: IEmailTemplateIdentity): Promise<IEmailTemplate>;
  archive(identity: IEmailTemplateIdentity): Promise<IEmailTemplate>;
}
