import type { IFrmAuthorizationPort } from "../contracts/IFrmAuthorizationPort";
import type { IFormTemplateRepository } from "../contracts/IFormTemplateRepository";
import type {
  IResolvedRuntimeForm,
  IRuntimeFormContext,
} from "../models/runtimeForm";
import { sortFieldDefinitions } from "./policies/fieldConfigurationPolicy";
import {
  resolveRuntimeTemplate,
  resolveRuntimeTemplateWithDiagnostics,
  type IRuntimeTemplateResolutionDiagnostics,
} from "./policies/runtimeTemplateResolver";

export default class RuntimeFormService {
  public constructor(
    private readonly templates: IFormTemplateRepository,
    private readonly authorization: IFrmAuthorizationPort,
  ) {}

  public async resolve(
    context: IRuntimeFormContext,
    signal?: AbortSignal,
  ): Promise<IResolvedRuntimeForm> {
    if (!this.authorization.can("UseRuntimeForms")) {
      throw new Error("Cần quyền 'UseRuntimeForms' để sử dụng biểu mẫu động.");
    }
    const template = resolveRuntimeTemplate(await this.templates.list(signal), context);
    const fields = sortFieldDefinitions(
      await this.templates.getFields(
        template.templateCode,
        template.version,
        signal,
      ),
    );
    return { template, fields };
  }

  public async previewResolution(
    context: IRuntimeFormContext,
    signal?: AbortSignal,
  ): Promise<IRuntimeTemplateResolutionDiagnostics> {
    return resolveRuntimeTemplateWithDiagnostics(
      await this.templates.list(signal),
      context,
    ).diagnostics;
  }
}
