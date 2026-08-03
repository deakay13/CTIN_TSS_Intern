import * as React from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { DefaultButton } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { DynamicFieldRenderer } from "../components/DynamicFieldRenderer/DynamicFieldRenderer";
import { FrmManagementLayout } from "../components/FrmManagementLayout/FrmManagementLayout";
import styles from "../components/DynamicForms.module.scss";
import type { IFormValidationFinding } from "../models/runtimeForm";
import type { IResolvedRuntimeForm } from "../models/runtimeForm";
import FieldDefinitionService from "../services/FieldDefinitionService";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";
import TemplatePreviewService from "../services/TemplatePreviewService";
import { presentFrmError } from "../viewmodels/frmErrorPresenter";
import { useTemplatePreviewVM } from "../viewmodels/useTemplatePreviewVM";

export interface ITemplatePreviewRoutePageProps {
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
  previewService: TemplatePreviewService;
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
  const vm = useTemplatePreviewVM(previewService, form);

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
      onDesigner={() => navigate(`/admin/form-templates/${encodeURIComponent(decodedCode)}/${version}`)}
      onEmailTemplates={() => navigate("/admin/email-templates")}
      onPreview={() => undefined}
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
      </section>
    </FrmManagementLayout>
  );
};
