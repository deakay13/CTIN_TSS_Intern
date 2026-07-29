import * as React from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { DefaultButton, MessageBar, MessageBarType } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { DynamicFieldRenderer } from "../components/DynamicFieldRenderer/DynamicFieldRenderer";
import styles from "../components/DynamicForms.module.scss";
import type { IResolvedRuntimeForm } from "../models/runtimeForm";
import FieldDefinitionService from "../services/FieldDefinitionService";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";
import TemplatePreviewService from "../services/TemplatePreviewService";
import { useTemplatePreviewVM } from "../viewmodels/useTemplatePreviewVM";

export interface ITemplatePreviewRoutePageProps {
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
  previewService: TemplatePreviewService;
}

export const TemplatePreviewRoutePage: React.FC<ITemplatePreviewRoutePageProps> = ({
  fieldService,
  lifecycleService,
  previewService,
}) => {
  const navigate = useNavigate();
  const { templateCode = "", version: versionValue = "" } =
    useParams<{ templateCode: string; version: string }>();
  const decodedCode = decodeURIComponent(templateCode);
  const version = Number(versionValue);
  const validRoute = !!decodedCode && Number.isInteger(version) && version > 0;
  const [form, setForm] = React.useState<IResolvedRuntimeForm>();
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string>();
  const vm = useTemplatePreviewVM(previewService, form);

  React.useEffect(() => {
    if (!validRoute) return;
    let active = true;
    void Promise.all([
      lifecycleService.get(decodedCode, version),
      fieldService.getFields(decodedCode, version),
    ]).then(([template, fields]) => {
      if (active && template) setForm({ template, fields });
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "Unable to load preview.");
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [decodedCode, fieldService, lifecycleService, validRoute, version]);

  if (!validRoute) return <Navigate to="/admin/form-templates" replace />;
  if (isLoading) return <PageState kind="loading" message="Loading preview..." />;
  if (error) return <PageState kind="error" message={error} />;
  if (!form) return <PageState kind="empty" message="Form Template was not found." />;

  return (
    <section className={styles.shell} aria-labelledby="frm-preview-title">
      <div className={styles.header}>
        <div>
          <h1 id="frm-preview-title">Preview {form.template.templateCode} v{form.template.version}</h1>
          <p>Sample Ticket preview. No response will be stored.</p>
        </div>
        <DefaultButton text="Back to designer" onClick={() => navigate(`/admin/form-templates/${encodeURIComponent(decodedCode)}/${version}`)} />
      </div>
      {vm.findings.length > 0 && (
        <MessageBar messageBarType={MessageBarType.error}>
          <ul className={styles.findings}>
            {vm.findings.map((finding) => <li key={`${finding.fieldCode}-${finding.code}`}>{finding.message}</li>)}
          </ul>
        </MessageBar>
      )}
      {form.fields.map((field) => (
        <DynamicFieldRenderer
          key={field.fieldCode}
          field={field}
          value={vm.answers[field.fieldCode]}
          onChange={(value) => vm.setAnswer(field.fieldCode, value as never)}
        />
      ))}
    </section>
  );
};
