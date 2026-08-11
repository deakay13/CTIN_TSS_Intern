import type { IFormFieldDefinition } from "../models/formField";
import type { IFormTemplateRevision, IFormTemplateVersion } from "../models/formTemplate";

export interface IFormTemplateRepository {
  list(signal?: AbortSignal): Promise<readonly IFormTemplateVersion[]>;
  listByTemplateCode(
    templateCode: string,
    signal?: AbortSignal,
  ): Promise<readonly IFormTemplateVersion[]>;
  listVersions(
    itemId: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormTemplateRevision[]>;
  get(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<IFormTemplateVersion | undefined>;
  saveDraft(template: IFormTemplateVersion): Promise<IFormTemplateVersion>;
  setStatus(
    templateCode: string,
    version: number,
    status: IFormTemplateVersion["status"],
  ): Promise<IFormTemplateVersion>;
  getFields(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormFieldDefinition[]>;
  saveFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]>;
}
