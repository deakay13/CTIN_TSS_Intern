import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type { IFormFieldDefinition } from "../models/formField";
import {
  sortFieldDefinitions,
  validateFieldDefinitions,
} from "./policies/fieldConfigurationPolicy";
import { assertDraftEditable } from "./policies/templateLifecyclePolicy";

export default class FieldDefinitionService {
  public constructor(
    private readonly templates: IFormTemplateRepository,
    private readonly authorization: IFrmAuthorizationPort,
  ) {}

  public async getFields(
    templateCode: string,
    version: number,
    signal?: AbortSignal,
  ): Promise<readonly IFormFieldDefinition[]> {
    if (!this.authorization.can("ViewTemplates")) {
      throw new Error("Permission 'ViewTemplates' is required.");
    }
    return sortFieldDefinitions(
      await this.templates.getFields(templateCode, version, signal),
    );
  }

  public async saveFields(
    templateCode: string,
    version: number,
    fields: readonly IFormFieldDefinition[],
  ): Promise<readonly IFormFieldDefinition[]> {
    if (!this.authorization.can("ManageTemplates")) {
      throw new Error("Permission 'ManageTemplates' is required.");
    }
    const template = await this.templates.get(templateCode, version);
    if (!template) throw new Error(`Template '${templateCode}' v${version} was not found.`);
    assertDraftEditable(template);
    const sorted = sortFieldDefinitions(fields);
    const findings = validateFieldDefinitions(sorted);
    if (findings.length) throw new Error(findings.join(" "));
    return this.templates.saveFields(templateCode, version, sorted);
  }
}
