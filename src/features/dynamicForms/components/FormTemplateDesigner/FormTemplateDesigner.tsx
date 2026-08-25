import * as React from "react";
import {
  DefaultButton,
  IconButton,
  PrimaryButton,
  TextField,
} from "@fluentui/react";
import { ConfirmDialog } from "@core/ui/fields";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import type { IFormFieldDefinition } from "../../models/formField";
import type { IFrmFinding } from "../../models/frmFinding";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "./FormTemplateDesigner.module.scss";
import mainStyles from "../DynamicForms.module.scss";
import { FrmManagementLayout } from "../FrmManagementLayout/FrmManagementLayout";
import {
  getFormScopeLabel,
  getFormTemplateVersionLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";
import { FormTemplateFieldEditor } from "./FormTemplateFieldEditor";
import { FormTemplateFieldList } from "./FormTemplateFieldList";
import {
  normalizeDefaultValueForFieldType,
  normalizeValidationForFieldType,
} from "../../services/policies/fieldConfigurationPolicy";

const getStatusClassName = (status: IFormTemplateVersion["status"]): string => {
  switch (status) {
    case "Published":
      return `${styles.templateStatus} ${styles.templateStatusPublished}`;
    case "Archived":
      return `${styles.templateStatus} ${styles.templateStatusArchived}`;
    default:
      return `${styles.templateStatus} ${styles.templateStatusDraft}`;
  }
};

const createField = (displayOrder: number): IFormFieldDefinition => ({
  fieldCode: `Field${displayOrder}`,
  label: `Trường ${displayOrder}`,
  type: "SingleLine",
  required: false,
  displayOrder,
});

export interface IFormTemplateDesignerProps {
  template: IFormTemplateVersion;
  fields: readonly IFormFieldDefinition[];
  findings?: readonly IFrmFinding[];
  isSaving?: boolean;
  isDirty?: boolean;
  canManageTemplates?: boolean;
  canReopenAsDraft?: boolean;
  canStartPublish?: boolean;
  canPublish?: boolean;
  canArchive?: boolean;
  onFieldsChange(fields: readonly IFormFieldDefinition[]): void;
  onTemplateChange?(changes: Partial<IFormTemplateVersion>): void;
  onSave(): void;
  onCancel(): void;
  onEmailTemplates(): void;
  onPreview(): void;
  onPublish(): void;
  onReopenAsDraft(): void;
  onArchive?(): void;
}

export const FormTemplateDesigner: React.FC<IFormTemplateDesignerProps> = ({
  template,
  fields,
  findings = [],
  isSaving,
  isDirty = false,
  canManageTemplates = true,
  canReopenAsDraft = true,
  canStartPublish = true,
  canPublish = true,
  canArchive = false,
  onFieldsChange,
  onTemplateChange,
  onSave,
  onCancel,
  onEmailTemplates,
  onPreview,
  onPublish,
  onReopenAsDraft,
  onArchive,
}) => {
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [deleteFieldIndex, setDeleteFieldIndex] = React.useState<number>();

  React.useEffect(() => {
    if (fields.length === 0) {
      setSelectedIndex(0);
    } else if (selectedIndex >= fields.length) {
      setSelectedIndex(fields.length - 1);
    }
  }, [fields.length, selectedIndex]);

  const selectedField = fields[selectedIndex];

  const updateField = (
    index: number,
    changes: Partial<IFormFieldDefinition>,
  ): void => {
    onFieldsChange(fields.map((field, fieldIndex) => {
      if (fieldIndex !== index) return field;
      const nextField = { ...field, ...changes };
      if (changes.type && changes.type !== field.type) {
        const enteringChoice = (changes.type === "Choice" || changes.type === "MultiChoice")
          && field.type !== "Choice"
          && field.type !== "MultiChoice";
        nextField.defaultValue = enteringChoice
          ? undefined
          : normalizeDefaultValueForFieldType(nextField.type, nextField.defaultValue);
        nextField.validation = normalizeValidationForFieldType(
          nextField.type,
          nextField.validation,
        );
      }
      return nextField;
    }));
  };

  const moveSelectedField = (offset: -1 | 1): void => {
    const targetIndex = selectedIndex + offset;
    if (targetIndex < 0 || targetIndex >= fields.length) return;
    reorderFields(selectedIndex, targetIndex);
  };

  const reorderFields = (sourceIndex: number, targetIndex: number): void => {
    if (
      sourceIndex === targetIndex
      || sourceIndex < 0
      || targetIndex < 0
      || sourceIndex >= fields.length
      || targetIndex >= fields.length
    ) {
      return;
    }

    const selectedFieldCode = fields[selectedIndex]?.fieldCode;
    const reordered = [...fields];
    const [movedField] = reordered.splice(sourceIndex, 1);
    reordered.splice(targetIndex, 0, movedField);
    onFieldsChange(reordered.map((field, index) => ({
      ...field,
      displayOrder: index + 1,
    })));

    const nextSelectedIndex = selectedFieldCode
      ? reordered.findIndex((field) => field.fieldCode === selectedFieldCode)
      : targetIndex;
    setSelectedIndex(nextSelectedIndex >= 0 ? nextSelectedIndex : targetIndex);
  };

  const addField = (): void => {
    const nextIndex = fields.length;
    onFieldsChange([...fields, createField(nextIndex + 1)]);
    setSelectedIndex(nextIndex);
  };

  const requestDeleteSelectedField = (): void => {
    if (template.status !== "Draft" || !canManageTemplates || !selectedField) return;
    setDeleteFieldIndex(selectedIndex);
  };

  const confirmDeleteField = (): void => {
    if (deleteFieldIndex === undefined || deleteFieldIndex < 0 || deleteFieldIndex >= fields.length) {
      setDeleteFieldIndex(undefined);
      return;
    }

    const remainingFields = fields
      .filter((_field, index) => index !== deleteFieldIndex)
      .map((field, index) => ({
        ...field,
        displayOrder: index + 1,
      }));
    onFieldsChange(remainingFields);
    setSelectedIndex(remainingFields.length === 0
      ? 0
      : Math.min(deleteFieldIndex, remainingFields.length - 1));
    setDeleteFieldIndex(undefined);
  };

  const fieldPendingDeletion = deleteFieldIndex === undefined
    ? undefined
    : fields[deleteFieldIndex];
  const blockingFindings = findings.filter((finding) =>
    finding.severity === "blocking");
  const getFindingMessage = (fieldCode: string): string | undefined =>
    findings.find((finding) =>
      finding.severity === "blocking" && finding.fieldCode === fieldCode)?.message;
  const toLocalInput = (value: string | undefined): string => {
    if (!value) return "";
    const date = new Date(value);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  };
  const toIso = (value: string): string | undefined =>
    value ? new Date(value).toISOString() : undefined;

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "frm-template-designer:preview",
      label: "Xem trước",
      iconName: "Preview",
      disabled: isSaving,
      onInvoke: onPreview,
      ariaLabel: "Xem trước biểu mẫu",
    },
    {
      id: "frm-template-designer:save",
      label: "Lưu bản nháp",
      iconName: "Save",
      visible: template.status === "Draft" && canManageTemplates,
      disabled: isSaving || !isDirty,
      loading: isSaving,
      onInvoke: onSave,
      ariaLabel: "Lưu bản nháp biểu mẫu",
    },
    {
      id: "frm-template-designer:publish",
      label: "Phát hành biểu mẫu",
      iconName: "PublishContent",
      intent: "primary",
      visible: template.status === "Draft" && canStartPublish,
      disabled: isSaving || !canPublish,
      onInvoke: onPublish,
      ariaLabel: "Phát hành biểu mẫu",
    },
    {
      id: "frm-template-designer:reopen",
      label: "Chỉnh sửa bản nháp",
      iconName: "Edit",
      intent: "primary",
      visible: (template.status === "Published" || template.status === "Archived") && canReopenAsDraft,
      disabled: isSaving,
      onInvoke: onReopenAsDraft,
      ariaLabel: "Chuyển biểu mẫu về bản nháp để chỉnh sửa",
    },
    {
      id: "frm-template-designer:archive",
      label: "Lưu trữ",
      iconName: "Archive",
      visible: template.status === "Published" && canArchive && Boolean(onArchive),
      disabled: isSaving,
      onInvoke: () => onArchive?.(),
      ariaLabel: "Lưu trữ biểu mẫu",
    },
  ], [canArchive, canManageTemplates, canPublish, canReopenAsDraft, canStartPublish, isDirty, isSaving, onArchive, onPreview, onPublish, onReopenAsDraft, onSave, template.status]);
  useRegisterMobileActions("frm-template-designer", mobileActions);

  return (
    <FrmManagementLayout
      activeArea="designer"
      onTemplates={onCancel}
      onEmailTemplates={onEmailTemplates}
    >
      <section aria-labelledby="frm-designer-title">
        <div className={mainStyles.header}>
          <div>
            <h1 id="frm-designer-title">{template.templateCode} {getFormTemplateVersionLabel(template)}</h1>
            <div className={styles.templateContext}>
              <span>
                {getFormScopeLabel(template.scope.type)}
                {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
              </span>
              <span className={getStatusClassName(template.status)}>
                {getTemplateStatusLabel(template.status)}
              </span>
            </div>
          </div>
          <div className={`${mainStyles.actions} ${mainStyles.desktopOnly}`}>
            <DefaultButton className={styles.headerActionButton} text="Xem trước" onClick={onPreview} disabled={isSaving} />
            {template.status === "Draft" && canManageTemplates && (
              <DefaultButton
                className={styles.headerActionButton}
                text="Lưu bản nháp"
                onClick={onSave}
                disabled={isSaving || !isDirty}
              />
            )}
            {template.status === "Draft" && canStartPublish && (
              <PrimaryButton
                className={styles.headerActionButton}
                text="Phát hành biểu mẫu"
                onClick={onPublish}
                disabled={isSaving || !canPublish}
              />
            )}
            {(template.status === "Published" ||
              template.status === "Archived") &&
              canReopenAsDraft && (
              <PrimaryButton
                text="Chỉnh sửa bản nháp"
                onClick={onReopenAsDraft}
                disabled={isSaving}
              />
            )}
            {template.status === "Published" && canArchive && (
              <DefaultButton
                text="Lưu trữ"
                onClick={() => onArchive?.()}
                disabled={isSaving}
              />
            )}
          </div>
        </div>

        {template.status === "Draft" && blockingFindings.length > 0 && (
          <div className={styles.publishValidationSummary} role="alert">
            <strong>Chưa thể phát hành biểu mẫu:</strong>
            <ul>
              {blockingFindings.map((finding) => (
                <li key={`${finding.code}-${finding.fieldCode || "form"}`}>
                  {finding.message}
                </li>
              ))}
            </ul>
          </div>
        )}

        {template.status === "Draft" && (
          <div className={styles.effectivePeriodCard}>
            <div className={styles.effectivePeriodHeader}>
              <h2>Thời hạn hiệu lực</h2>
              <p>Để trống nếu biểu mẫu không có giới hạn thời gian áp dụng.</p>
            </div>
            <div className={styles.effectivePeriodGrid}>
              <TextField
                disabled={!canManageTemplates}
                label="Hiệu lực từ"
                type="datetime-local"
                value={toLocalInput(template.effectiveFrom)}
                errorMessage={getFindingMessage("EffectiveFrom")}
                onChange={(_event, value) => onTemplateChange?.({
                  effectiveFrom: toIso(value || ""),
                })}
              />
              <TextField
                disabled={!canManageTemplates}
                label="Hiệu lực đến"
                type="datetime-local"
                value={toLocalInput(template.effectiveTo)}
                errorMessage={getFindingMessage("EffectiveTo")}
                onChange={(_event, value) => onTemplateChange?.({
                  effectiveTo: toIso(value || ""),
                })}
              />
            </div>
          </div>
        )}

        <div className={styles.designerWorkspace}>
          <div className={styles.fieldListCard}>
            <div className={styles.fieldListHeader}>
              <div>
                <h2>Danh sách trường</h2>
                <p className={styles.fieldListHint}>
                  Chọn trường để chỉnh sửa hoặc kéo thả để đổi thứ tự.
                </p>
              </div>
              {template.status === "Draft" && canManageTemplates && (
                <div className={styles.fieldListActions}>
                  <IconButton
                    className={styles.fieldListAddButton}
                    iconProps={{ iconName: "Add" }}
                    ariaLabel="Thêm trường"
                    title="Thêm trường"
                    onClick={addField}
                    disabled={isSaving}
                  />
                  <IconButton
                    className={styles.fieldListRemoveButton}
                    iconProps={{ iconName: "Delete" }}
                    ariaLabel="Xóa trường đang chọn"
                    title="Xóa trường đang chọn"
                    onClick={requestDeleteSelectedField}
                    disabled={isSaving || !selectedField}
                  />
                </div>
              )}
            </div>
            {fields.length > 0 ? (
              <FormTemplateFieldList
                fields={fields}
                selectedIndex={selectedIndex}
                onSelect={setSelectedIndex}
                disabled={template.status !== "Draft" || !canManageTemplates || !!isSaving}
                onReorder={reorderFields}
              />
            ) : (
              <p role="status">Biểu mẫu này chưa có trường. Thêm trường đầu tiên để bắt đầu.</p>
            )}
          </div>

          {selectedField ? (
            <FormTemplateFieldEditor
              field={selectedField}
              index={selectedIndex}
              total={fields.length}
              disabled={template.status !== "Draft" || !canManageTemplates}
              onChange={(changes) => updateField(selectedIndex, changes)}
              onMoveUp={() => moveSelectedField(-1)}
              onMoveDown={() => moveSelectedField(1)}
            />
          ) : (
            <div className={styles.emptyWorkspaceMessage}>
              <p>Chọn một trường từ danh sách phía trên hoặc bấm nút + để bắt đầu thiết kế.</p>
            </div>
          )}
        </div>
        <ConfirmDialog
          open={deleteFieldIndex !== undefined && Boolean(fieldPendingDeletion)}
          title="Xác nhận xóa trường"
          subText={fieldPendingDeletion
            ? `Trường "${fieldPendingDeletion.fieldCode}" sẽ bị xóa khỏi bản nháp hiện tại. Bạn có chắc chắn muốn tiếp tục?`
            : ""}
          confirmLabel="Xóa trường"
          cancelLabel="Hủy bỏ"
          confirmButtonClassName={styles.deleteConfirmButton}
          onConfirm={confirmDeleteField}
          onCancel={() => setDeleteFieldIndex(undefined)}
        />
      </section>
    </FrmManagementLayout>
  );
};
