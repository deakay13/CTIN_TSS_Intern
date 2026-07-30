import type { IFormFieldDefinition } from "../models/formField";
import type { IFormTemplateVersion } from "../models/formTemplate";

export interface IFormTemplateRepository {
  list(signal?: AbortSignal): Promise<readonly IFormTemplateVersion[]>;
  listByTemplateCode(
    templateCode: string,
    signal?: AbortSignal,
  ): Promise<readonly IFormTemplateVersion[]>;
  get(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<IFormTemplateVersion | undefined>;
  saveDraft(template: IFormTemplateVersion): Promise<IFormTemplateVersion>;
  publish(templateCode: string, version: number): Promise<IFormTemplateVersion>;
  archive(templateCode: string, version: number): Promise<IFormTemplateVersion>;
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
