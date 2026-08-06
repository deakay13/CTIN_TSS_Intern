import * as React from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { DefaultButton } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { DynamicFieldRenderer } from "../components/DynamicFieldRenderer/DynamicFieldRenderer";
import { TicketSamplePicker } from "../components/TicketSamplePicker";
import { FrmManagementLayout } from "../components/FrmManagementLayout/FrmManagementLayout";
import styles from "../components/DynamicForms.module.scss";
import type { IFormValidationFinding } from "../models/runtimeForm";
import type { IResolvedRuntimeForm } from "../models/runtimeForm";
import type { IFrmTicketSample, ITicketSampleQueryPort } from "../contracts/ITicketSampleQueryPort";
import FieldDefinitionService from "../services/FieldDefinitionService";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";
import TemplatePreviewService from "../services/TemplatePreviewService";
import { presentFrmError } from "../viewmodels/frmErrorPresenter";
import { useTemplatePreviewVM } from "../viewmodels/useTemplatePreviewVM";
import { resolveRuntimeTemplateWithDiagnostics, type IRuntimeTemplateResolutionDiagnostics } from "../services/policies/runtimeTemplateResolver";

export interface ITemplatePreviewRoutePageProps {
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
  previewService: TemplatePreviewService;
  ticketSamples?: ITicketSampleQueryPort;
}

const getFieldErrors = (
  findings: readonly IFormValidationFinding[],
  fieldCode: string,
): string | undefined => {
  const matched = findings
    .filter((finding) => finding.fieldCode === fieldCode)
    .map((finding) => finding.message);
  return matched.length > 0 ? matched.join(" ") : undefined;
};

const getOrphanFindings = (
  findings: readonly IFormValidationFinding[],
  fieldCodes: readonly string[],
): readonly IFormValidationFinding[] =>
  findings.filter(
    (finding) => !finding.fieldCode || !fieldCodes.includes(finding.fieldCode),
  );

export const TemplatePreviewRoutePage: React.FC<ITemplatePreviewRoutePageProps> = ({
  fieldService,
  lifecycleService,
  previewService,
  ticketSamples,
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
  const [reloadVersion, setReloadVersion] = React.useState(0);
  const [sample, setSample] = React.useState<IFrmTicketSample>();
  const [diagnostics, setDiagnostics] = React.useState<IRuntimeTemplateResolutionDiagnostics>();
  const [diagnosticsError, setDiagnosticsError] = React.useState<string>();
  const vm = useTemplatePreviewVM(previewService, form);

  const runtimeContext = React.useMemo(() => ({
    action: form?.template.action || "Resolve",
    customerKey: sample?.customerKey,
    projectKey: sample?.projectKey,
    ticketTypeKey: sample?.ticketTypeKey,
    severityCode: sample?.severityCode,
    statusKey: sample?.statusKey,
    at: new Date(),
  }), [form?.template.action, sample]);

  React.useEffect(() => {
    if (!ticketSamples || !sample) {
      setDiagnostics(undefined);
      return undefined;
    }
    let active = true;
    setDiagnosticsError(undefined);
    void lifecycleService.list()
      .then((templates) => {
        if (active) setDiagnostics(resolveRuntimeTemplateWithDiagnostics(templates, runtimeContext).diagnostics);
      })
      .catch((reason) => {
        if (active) setDiagnosticsError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => { active = false; };
  }, [lifecycleService, runtimeContext, sample, ticketSamples]);

  React.useEffect(() => {
    if (!validRoute) return;
    let active = true;
    setIsLoading(true);
    setError(undefined);
    void Promise.all([
      lifecycleService.get(decodedCode, version),
      fieldService.getFields(decodedCode, version),
    ]).then(([template, fields]) => {
      if (active && template) setForm({ template, fields });
    }).catch((reason) => {
      if (active) {
        setError(presentFrmError(
          reason,
          "Không thể tải bản xem trước. Vui lòng thử lại.",
        ));
      }
    }).finally(() => {
      if (active) setIsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [
    decodedCode,
    fieldService,
    lifecycleService,
    reloadVersion,
    validRoute,
    version,
  ]);

  if (!validRoute) return <Navigate to="/admin/form-templates" replace />;
  if (isLoading) return <PageState kind="loading" message="Đang tải bản xem trước..." />;
  if (error) {
    return (
      <PageState
        kind="error"
        message={error}
        action={{
          label: "Thử lại",
          onClick: () => setReloadVersion((current) => current + 1),
        }}
      />
    );
  }
  if (!form) return <PageState kind="empty" message="Không tìm thấy mẫu biểu mẫu." />;

  const fieldCodes = form.fields.map((field) => field.fieldCode);
  const orphanFindings = getOrphanFindings(vm.findings, fieldCodes);

  return (
    <FrmManagementLayout
      activeArea="preview"
      onTemplates={() => navigate("/admin/form-templates")}
      onEmailTemplates={() => navigate("/admin/email-templates")}
    >
      <section aria-labelledby="frm-preview-title">
        <div className={styles.header}>
          <div>
            <h1 id="frm-preview-title">Xem trước {form.template.templateCode} v{form.template.version}</h1>
            <p>Dữ liệu yêu cầu mẫu chỉ dùng để xem trước và sẽ không được lưu.</p>
          </div>
          <div className={styles.actions}>
            <DefaultButton text="Kiểm tra dữ liệu" onClick={() => vm.validateAll()} />
            <DefaultButton text="Quay lại thiết kế" onClick={() => navigate(`/admin/form-templates/${encodeURIComponent(decodedCode)}/${version}`)} />
          </div>
        </div>
        {ticketSamples && (
          <div style={{ display: "grid", gap: 12, marginBottom: 16 }}>
            <TicketSamplePicker query={ticketSamples} selectedId={sample?.id} onChange={setSample} />
            {sample && (
              <div className={styles.card} aria-label="Context Ticket thật">
                <h2 className={styles.sectionHeading}>Context Ticket thật</h2>
                <p><strong>{sample.ticketCode}</strong> · {sample.subject}</p>
                <p>Customer: {sample.customerLabel || sample.customerKey || "Chưa có"} · Project: {sample.projectLabel || sample.projectKey || "Chưa có"}</p>
                <p>TicketType: {sample.ticketTypeKey || "Chưa có"} · Severity: {sample.severityCode || "Chưa có"} · Status: {sample.statusKey}</p>
              </div>
            )}
            <div className={styles.card} aria-label="Resolver diagnostics">
              <h2 className={styles.sectionHeading}>Resolver diagnostics</h2>
              {diagnosticsError && <p role="alert">Không thể đọc diagnostics: {diagnosticsError}</p>}
              {!diagnostics && !diagnosticsError && <p>Chọn Ticket thật để xem kết quả resolver.</p>}
              {diagnostics && (
                <dl style={{ display: "grid", gap: 6, margin: 0 }}>
                  <div><dt>Template được chọn</dt><dd>{diagnostics.selectedTemplateCode || "Không có"} {diagnostics.selectedVersion ? `v${diagnostics.selectedVersion}` : ""}</dd></div>
                  <div><dt>Scope match</dt><dd>{diagnostics.selectedScopeType || "Không có"}{diagnostics.selectedScopeValueKey ? ` · ${diagnostics.selectedScopeValueKey}` : ""}</dd></div>
                  <div><dt>Priority</dt><dd>{diagnostics.priority === undefined ? "—" : diagnostics.priority}</dd></div>
                  <div><dt>Default fallback</dt><dd>{diagnostics.usedDefaultFallback ? "Có" : "Không"}</dd></div>
                  <div><dt>Conflict</dt><dd>{diagnostics.conflictTemplateKeys.length ? diagnostics.conflictTemplateKeys.join(", ") : "Không"}</dd></div>
                </dl>
              )}
            </div>
          </div>
        )}
        {form.fields.map((field) => (
          <DynamicFieldRenderer
            key={field.fieldCode}
            field={field}
            value={vm.answers[field.fieldCode]}
            errorMessage={getFieldErrors(vm.findings, field.fieldCode)}
            onChange={(value) => vm.setAnswer(field.fieldCode, value as never)}
            onBlur={() => vm.markTouched(field.fieldCode)}
          />
        ))}
        {orphanFindings.length > 0 && (
          <aside className={styles.orphanFindings} role="status" aria-label="Lỗi chung">
            <ul>
              {orphanFindings.map((finding, index) => (
                <li key={`${finding.code}-${index}`}>{finding.message}</li>
              ))}
            </ul>
          </aside>
        )}
        <div className={styles.card} aria-label="Response Preview">
          <h2 className={styles.sectionHeading}>Response Preview</h2>
          <p>Dữ liệu dưới đây chỉ là payload dự kiến; Preview không ghi Form Response vào SharePoint.</p>
          <pre style={{ margin: 0, maxHeight: 260, overflow: "auto", whiteSpace: "pre-wrap" }}>{JSON.stringify({
            TicketId: sample?.id,
            TemplateCodeVersion: `${form.template.templateCode} v${form.template.version}`,
            ResponseJson: vm.answers,
          }, null, 2)}</pre>
        </div>
      </section>
    </FrmManagementLayout>
  );
};
