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
import { isFrmRuntimeContextAllowed } from "./policies/frmAuthorizationPolicy";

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
      throw new Error("Cần quyền 'UseRuntimeForms' (frm.runtime.use) để sử dụng biểu mẫu động.");
    }
    if (!isFrmRuntimeContextAllowed(this.authorization, "UseRuntimeForms", context)) {
      throw new Error("Bạn không có phạm vi dữ liệu phù hợp để sử dụng biểu mẫu động trong ngữ cảnh này.");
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

  public async resolveForSubmission(
    context: IRuntimeFormContext,
    signal?: AbortSignal,
  ): Promise<IResolvedRuntimeForm> {
    if (this.authorization.refresh) await this.authorization.refresh();
    return this.resolve(context, signal);
  }

  public async previewResolution(
    context: IRuntimeFormContext,
    signal?: AbortSignal,
  ): Promise<IRuntimeTemplateResolutionDiagnostics> {
    if (!this.authorization.can("ViewTemplates")) {
      throw new Error("Cần quyền 'ViewTemplates' để xem chẩn đoán phân giải biểu mẫu.");
    }
    return resolveRuntimeTemplateWithDiagnostics(
      await this.templates.list(signal),
      context,
    ).diagnostics;
  }
}
