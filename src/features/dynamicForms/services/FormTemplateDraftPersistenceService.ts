import type { IFormFieldDefinition } from "../models/formField";
import type { IFormTemplateVersion } from "../models/formTemplate";
import FieldDefinitionService from "./FieldDefinitionService";
import FormTemplateLifecycleService from "./FormTemplateLifecycleService";

export interface IFormTemplateDraftPersistenceResult {
  readonly template: IFormTemplateVersion;
  readonly fields: readonly IFormFieldDefinition[];
}

/** Coordinates draft metadata and field persistence; callers retain UI state and error presentation. */
export default class FormTemplateDraftPersistenceService {
  public constructor(
    private readonly lifecycle: FormTemplateLifecycleService,
    private readonly fields: FieldDefinitionService,
  ) {}

  public async save(
    templateCode: string,
    template: IFormTemplateVersion,
    fields: readonly IFormFieldDefinition[],
  ): Promise<IFormTemplateDraftPersistenceResult> {
    const savedTemplate = await this.lifecycle.updateExistingDraft(template);
    const savedFields = await this.fields.saveFields(templateCode, savedTemplate.version, fields);
    return { template: savedTemplate, fields: savedFields };
  }

  public async publish(
    templateCode: string,
    template: IFormTemplateVersion,
    fields: readonly IFormFieldDefinition[],
  ): Promise<IFormTemplateDraftPersistenceResult> {
    const saved = await this.save(templateCode, template, fields);
    const publishedTemplate = await this.lifecycle.publish(templateCode, saved.template.version);
    return { template: publishedTemplate, fields: saved.fields };
  }
}
