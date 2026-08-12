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
  getById(id: number, signal?: AbortSignal): Promise<IEmailTemplate | undefined>;
  saveDraft(template: IEmailTemplate): Promise<IEmailTemplate>;
  setStatus(
    identity: IEmailTemplateIdentity,
    status: IEmailTemplate["status"],
  ): Promise<IEmailTemplate>;
  setStatusById(
    id: number,
    status: IEmailTemplate["status"],
  ): Promise<IEmailTemplate>;
}
