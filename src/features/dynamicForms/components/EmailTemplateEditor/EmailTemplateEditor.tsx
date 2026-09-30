import * as React from "react";
import {
  DefaultButton,
  Icon,
  PrimaryButton,
  TextField,
} from "@fluentui/react";
import {
  EMAIL_VARIABLE_WHITELIST,
  type EmailTemplateType,
  type IEmailTemplate,
} from "../../models/emailTemplate";
import {
  hasBlockingFindings,
  type IFrmFinding,
} from "../../models/frmFinding";
import { type IFormTemplateScope } from "../../models/formTemplate";
import type { IFrmScopeCatalogPort } from "../../contracts/IFrmScopeCatalogPort";
import type { IFrmTicketSample, ITicketSampleQueryPort } from "../../contracts/ITicketSampleQueryPort";
import type { IEmailTemplatePreview } from "../../services/TemplatePreviewService";
import { PageLayout } from "@core/ui/page/PageLayout";
import { ActionButton } from "@core/ui/buttons";
import { useIsMobile } from "@core/hooks";
import { VariableChipBar } from "@core/ui/VariableChipBar/VariableChipBar";
import { TemplatePreview } from "../TemplatePreview/TemplatePreview";
import styles from "../../styles/EmailTemplateEditor.module.scss";
import { getTemplateStatusLabel } from "../frmUiLabels";
import { EmailTemplateStartDraft } from "./EmailTemplateStartDraft";
import {
  EmailVariablePicker,
  QUICK_EMAIL_VARIABLES,
  type EmailVariableInsertionTarget,
} from "./EmailVariablePicker";
import { EmailTemplateMetadataCard } from "./EmailTemplateMetadataCard";
import { TicketSamplePicker } from "../TicketSamplePicker";
import { TicketSampleContext } from "../TicketSampleContext";

interface IEmailVariableInsertionPoint {
  readonly field: EmailVariableInsertionTarget;
  readonly start: number;
  readonly end: number;
}

export interface IEmailTemplateEditorProps {
  templates: readonly IEmailTemplate[];
  selected?: IEmailTemplate;
  scopeCatalogPort?: IFrmScopeCatalogPort;
  preview?: IEmailTemplatePreview;
  findings?: readonly IFrmFinding[];
  focusPreviewFindings?: boolean;
  ticketSamples?: ITicketSampleQueryPort;
  previewTicket?: IFrmTicketSample;
  onPreviewTicketChange?(sample: IFrmTicketSample | undefined): void;
  isSaving?: boolean;
  isLoading?: boolean;
  isDirty?: boolean;
  canEditIdentity?: boolean;
  canPreview?: boolean;
  canPublish?: boolean;
  canArchive?: boolean;
  canCreateEditDraft?: boolean;
  onTemplates?(): void;
  onReload?(): void;
  onSelect(template: IEmailTemplate): void;
  onStartDraft(
    name: string,
    templateType: EmailTemplateType,
    scope: IFormTemplateScope,
  ): boolean;
  onArchive(): void;
  onCreateEditDraft?(): void;
  onChange(changes: Partial<IEmailTemplate>): void;
  onSave(): void;
  onPreview(): void;
  onPublish(): void;
  openStartDraftRequest?: number;
}

export const EmailTemplateEditor: React.FC<IEmailTemplateEditorProps> = ({
  templates,
  selected,
  scopeCatalogPort,
  preview,
  findings = [],
  focusPreviewFindings,
  ticketSamples,
  previewTicket,
  onPreviewTicketChange,
  isSaving,
  isLoading = false,
  isDirty = false,
  canEditIdentity = false,
  canPreview = false,
  canPublish = true,
  canArchive = false,
  canCreateEditDraft = false,
  onTemplates,
  onReload,
  onSelect,
  onStartDraft,
  onArchive,
  onCreateEditDraft,
  onChange,
  onSave,
  onPreview,
  onPublish,
  openStartDraftRequest = 0,
}) => {
  const isMobile = useIsMobile(768);
  const [mobileTab, setMobileTab] = React.useState<"editor" | "preview">("editor");
  const [isStartingDraft, setIsStartingDraft] = React.useState(false);
  const [isVariablesExpanded, setIsVariablesExpanded] = React.useState(false);
  const [isTicketSearchOpen, setIsTicketSearchOpen] = React.useState(false);
  const [insertionTarget, setInsertionTarget] = React.useState<EmailVariableInsertionTarget>("body");
  const previousStartDraftRequest = React.useRef(openStartDraftRequest);
  const insertionPointRef = React.useRef<IEmailVariableInsertionPoint>({
    field: "body",
    start: Number.MAX_SAFE_INTEGER,
    end: Number.MAX_SAFE_INTEGER,
  });

  const handleTicketSelection = React.useCallback((sample: IFrmTicketSample | undefined): void => {
    onPreviewTicketChange?.(sample);
    if (sample) setIsTicketSearchOpen(false);
  }, [onPreviewTicketChange]);

  const isDraft = selected?.status === "Draft";
  const blockingFindings = findings.filter((finding) => finding.severity === "blocking");
  const hasBlockingValidation = hasBlockingFindings(findings);
  const errorFor = (fieldCode: string): string | undefined => findings
    .find((finding) => finding.fieldCode === fieldCode)?.message;

  React.useEffect(() => {
    if (previousStartDraftRequest.current !== openStartDraftRequest) {
      previousStartDraftRequest.current = openStartDraftRequest;
      setIsStartingDraft(true);
    }
  }, [openStartDraftRequest]);

  React.useEffect(() => {
    if (focusPreviewFindings && isMobile) {
      setMobileTab("preview");
    }
  }, [focusPreviewFindings, isMobile]);

  const rememberInsertionPoint = (
    field: EmailVariableInsertionTarget,
    event: React.SyntheticEvent<HTMLInputElement | HTMLTextAreaElement>,
  ): void => {
    const input = event.currentTarget;
    const fallback = input.value.length;
    insertionPointRef.current = {
      field,
      start: input.selectionStart ?? fallback,
      end: input.selectionEnd ?? fallback,
    };
    setInsertionTarget(field);
  };

  const handleInsertVariable = (variable: string): void => {
    if (!selected || !isDraft) return;
    const point = insertionPointRef.current;
    const currentValue = point.field === "subject" ? selected.subject : selected.body;
    const start = Math.min(point.start, currentValue.length);
    const end = Math.min(Math.max(point.end, start), currentValue.length);
    const token = `{{${variable}}}`;
    const nextValue = `${currentValue.slice(0, start)}${token}${currentValue.slice(end)}`;
    insertionPointRef.current = {
      field: point.field,
      start: start + token.length,
      end: start + token.length,
    };
    onChange(point.field === "subject"
      ? { subject: nextValue }
      : { body: nextValue });
  };

  const targetLabel = insertionTarget === "subject"
    ? "Tiêu đề email"
    : "Nội dung email";

  return (
    <div className={styles.container}>
      <PageLayout
        title="Mẫu email"
        description="Thiết lập nội dung thông báo email tự động khi xử lý yêu cầu hỗ trợ."
        actions={
          !isMobile && (
            <div className={styles.headerActions}>
              <div className={styles.headerActionButtons}>
                {onReload && (
                  <ActionButton
                    aria-label="Tải lại danh sách"
                    iconName="Refresh"
                    label="Làm mới"
                    onClick={onReload}
                    variant="ghost"
                    loading={isLoading}
                    disabled={isLoading || isSaving}
                  />
                )}
                <PrimaryButton
                  className={styles.desktopAddTemplateButton}
                  text="Thêm mẫu email"
                  iconProps={{ iconName: "Add" }}
                  aria-expanded={isStartingDraft}
                  aria-controls="frm-email-start-draft"
                  onClick={() => setIsStartingDraft(true)}
                  disabled={isSaving}
                />
              </div>
            </div>
          )
        }
      >
        {isStartingDraft && (
          <EmailTemplateStartDraft
            scopeCatalogPort={scopeCatalogPort}
            onStart={(name, templateType, scope) => {
              const started = onStartDraft(name, templateType, scope);
              if (started) setIsStartingDraft(false);
            }}
            onCancel={() => setIsStartingDraft(false)}
          />
        )}

        <div className={styles.emailFullWidthLayout}>
          <div className={styles.emailTemplateWorkspace}>
            {/* Metadata Banner Strip */}
            <EmailTemplateMetadataCard
              templates={templates}
              selected={selected}
              findings={findings}
              scopeCatalogPort={scopeCatalogPort}
              isDraft={isDraft}
              canEditIdentity={canEditIdentity}
              onSelect={onSelect}
              onChange={onChange}
            />

            {/* Mobile Tabbed Switcher */}
            {isMobile && (
              <div role="tablist" aria-label="Phân vùng làm việc email" className={styles.mobileTabNav}>
                <button
                  type="button"
                  role="tab"
                  id="tab-email-editor"
                  aria-controls="tabpanel-email-editor"
                  aria-selected={mobileTab === "editor"}
                  className={`${styles.mobileTabButton} ${mobileTab === "editor" ? styles.mobileTabActive : ""}`}
                  onClick={() => setMobileTab("editor")}
                >
                  <Icon iconName="Edit" />
                  <span>Soạn nội dung</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  id="tab-email-preview"
                  aria-controls="tabpanel-email-preview"
                  aria-selected={mobileTab === "preview"}
                  className={`${styles.mobileTabButton} ${mobileTab === "preview" ? styles.mobileTabActive : ""}`}
                  onClick={() => setMobileTab("preview")}
                >
                  <Icon iconName="Preview" />
                  <span>Xem trước</span>
                  {preview && <span className={styles.previewIndicatorDot} aria-label="Có dữ liệu xem trước" />}
                </button>
              </div>
            )}

            {/* Split Workspace Layout (52% Left Editor, 48% Right Preview on Desktop) */}
            <div className={styles.workspaceGrid}>
              {/* Left Pane: Editor */}
              <div
                id="tabpanel-email-editor"
                role={isMobile ? "tabpanel" : undefined}
                aria-labelledby={isMobile ? "tab-email-editor" : undefined}
                className={`${styles.editorPane} ${isMobile && mobileTab !== "editor" ? styles.mobileHidden : ""}`}
              >
                <section
                  className={styles.contentEditorCard}
                  aria-labelledby="frm-email-content-title"
                >
                  <div className={styles.contentEditorHeader}>
                    <h2 id="frm-email-content-title" className={styles.sectionHeading}>
                      <Icon iconName="Edit" />
                      Soạn nội dung
                    </h2>
                    <p>Chỉ dùng văn bản thường và các biến được phép.</p>
                  </div>

                  {/* Multi-field Validation Summary Banner */}
                  {blockingFindings.length > 1 && (
                    <div className={styles.validationSummary} role="alert" aria-label="Danh sách lỗi cần khắc phục">
                      <div className={styles.validationSummaryHeader}>
                        <Icon iconName="ErrorBadge" />
                        <strong>{`Vui lòng kiểm tra và sửa ${blockingFindings.length} lỗi sau:`}</strong>
                      </div>
                      <ul className={styles.validationSummaryList}>
                        {blockingFindings.map((finding, idx) => (
                          <li key={`${finding.code}-${idx}`}>{finding.message}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Quick Variable Chips Bar */}
                  {isDraft && (
                    <VariableChipBar
                      chips={QUICK_EMAIL_VARIABLES}
                      disabled={!isDraft}
                      targetLabel={targetLabel}
                      onSelect={handleInsertVariable}
                    />
                  )}

                  {/* Toggle Full Variable Catalog */}
                  <div className={styles.toggleVariablesBar}>
                    <DefaultButton
                      text={isVariablesExpanded
                        ? "Ẩn danh sách biến"
                        : isDraft
                          ? `Hiện biến có thể chèn (${EMAIL_VARIABLE_WHITELIST.length})`
                          : `Xem danh sách biến (${EMAIL_VARIABLE_WHITELIST.length})`}
                      iconProps={{ iconName: isVariablesExpanded ? "ChevronUp" : "ChevronDown" }}
                      aria-expanded={isVariablesExpanded}
                      onClick={() => setIsVariablesExpanded((current) => !current)}
                    />
                  </div>

                  {isVariablesExpanded && (
                    <EmailVariablePicker
                      disabled={!isDraft}
                      insertionTarget={insertionTarget}
                      onInsert={handleInsertVariable}
                    />
                  )}

                  {!isDraft && selected && (
                    <p className={styles.readOnlyNotice} role="status">
                      Mẫu {getTemplateStatusLabel(selected.status).toLocaleLowerCase("vi")} chỉ dùng để xem trước và không thể chỉnh sửa.
                    </p>
                  )}

                  {isDraft ? (
                    <>
                      <TextField
                        label="Tiêu đề email"
                        value={selected?.subject || ""}
                        disabled={!selected}
                        errorMessage={errorFor("Subject")}
                        placeholder="Nhập tiêu đề email (ví dụ: Xác nhận tiếp nhận {{TicketNumber}})"
                        onFocus={(event) => rememberInsertionPoint("subject", event)}
                        onSelect={(event) => rememberInsertionPoint("subject", event)}
                        onChange={(_event, value) => onChange({ subject: value || "" })}
                      />

                      <TextField
                        label="Nội dung email"
                        multiline
                        rows={10}
                        value={selected?.body || ""}
                        disabled={!selected}
                        errorMessage={errorFor("Body")}
                        placeholder="Nhập nội dung mẫu email..."
                        onFocus={(event) => rememberInsertionPoint("body", event)}
                        onSelect={(event) => rememberInsertionPoint("body", event)}
                        onChange={(_event, value) => onChange({ body: value || "" })}
                      />
                    </>
                  ) : (
                    <div className={styles.readOnlyContent}>
                      <div>
                        <span className={styles.fieldLabel}>Tiêu đề email</span>
                        <p>{selected?.subject || "—"}</p>
                      </div>
                      <div>
                        <span className={styles.fieldLabel}>Nội dung email</span>
                        <p>{selected?.body || "—"}</p>
                      </div>
                    </div>
                  )}

                  {(isDraft || (selected?.status === "Published" &&
                    (canCreateEditDraft || canArchive))) && (
                    <div className={styles.actionToolbar}>
                      <div className={styles.primaryActionGroup} aria-label="Thao tác mẫu email">
                        {isDraft && (
                          <DefaultButton
                            text="Lưu bản nháp"
                            onClick={onSave}
                            disabled={isSaving || !isDirty}
                          />
                        )}
                        {isDraft && canPublish && (
                          <PrimaryButton
                            text="Phát hành"
                            onClick={onPublish}
                            disabled={isSaving || hasBlockingValidation}
                          />
                        )}
                        {selected?.status === "Published" && canArchive && (
                          <DefaultButton
                            text="Lưu trữ"
                            onClick={onArchive}
                            disabled={isSaving}
                          />
                        )}
                        {selected?.status === "Published" && canCreateEditDraft && (
                          <PrimaryButton
                            text="Tạo bản nháp chỉnh sửa"
                            onClick={() => onCreateEditDraft?.()}
                            disabled={isSaving}
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {isDraft && hasBlockingValidation && (
                    <p className={styles.unsavedChangesNotice} role="status">
                      Thay đổi chưa được lưu. Hãy sửa các trường được đánh dấu trước khi lưu bản nháp hoặc phát hành.
                    </p>
                  )}
                </section>
              </div>

              {/* Right Pane: Live Preview */}
              <div
                id="tabpanel-email-preview"
                role={isMobile ? "tabpanel" : undefined}
                aria-labelledby={isMobile ? "tab-email-preview" : undefined}
                className={`${styles.previewPane} ${isMobile && mobileTab !== "preview" ? styles.mobileHidden : ""}`}
              >
                <section className={styles.previewSection} aria-labelledby="frm-email-preview-section-title">
                  <div className={styles.previewSectionHeader}>
                    <div>
                      <h2 id="frm-email-preview-section-title" className={styles.sectionHeading}>
                        <Icon iconName="Preview" />
                        Xem trước
                      </h2>
                      <p>Có thể chọn một phiếu yêu cầu thật để kiểm tra nội dung trước khi phát hành.</p>
                    </div>
                    {ticketSamples && onPreviewTicketChange && (
                      <DefaultButton
                        text={previewTicket ? "Đổi dữ liệu xem trước" : "Chọn dữ liệu xem trước"}
                        iconProps={{ iconName: "Search" }}
                        aria-expanded={isTicketSearchOpen}
                        aria-controls="frm-email-ticket-search"
                        onClick={() => setIsTicketSearchOpen((current) => !current)}
                        disabled={!selected}
                      />
                    )}
                  </div>

                  {isTicketSearchOpen && ticketSamples && onPreviewTicketChange && (
                    <div id="frm-email-ticket-search" className={styles.emailTicketSearch}>
                      <TicketSamplePicker
                        query={ticketSamples}
                        selectedId={previewTicket?.id}
                        onChange={handleTicketSelection}
                        label="Phiếu dùng để xem trước email"
                        hideHeader
                        autoSelectFirst={false}
                      />
                    </div>
                  )}

                  {previewTicket ? (
                    <TicketSampleContext
                      sample={previewTicket}
                      heading="Ngữ cảnh phiếu yêu cầu dùng cho email"
                    />
                  ) : (
                    <p className={styles.previewGuidance} role="status">
                      Chưa chọn dữ liệu xem trước. Hãy chọn một phiếu yêu cầu để kiểm tra các biến trong mẫu.
                    </p>
                  )}

                  <div className={styles.previewControls} aria-label="Xem trước email">
                    <DefaultButton
                      text="Xem trước"
                      onClick={onPreview}
                      disabled={!canPreview}
                    />
                  </div>

                  {preview && (
                    <TemplatePreview
                      title="Kết quả xem trước email"
                      preview={preview}
                      focusOnBlockingFindings={focusPreviewFindings}
                    />
                  )}
                </section>
              </div>
            </div>
          </div>
        </div>
      </PageLayout>
    </div>
  );
};
