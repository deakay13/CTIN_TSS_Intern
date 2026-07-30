import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IDropdownOption,
  PrimaryButton,
  TextField,
  Toggle,
} from "@fluentui/react";
import {
  FORM_FIELD_TYPES,
  type IFormFieldDefinition,
} from "../../models/formField";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "../DynamicForms.module.scss";
import { FrmManagementLayout } from "../FrmManagementLayout/FrmManagementLayout";
import {
  getFormFieldTypeLabel,
  getFormScopeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";
import { FieldConfigurationDetails } from "./FieldConfigurationDetails";

const FIELD_TYPE_OPTIONS: IDropdownOption[] = FORM_FIELD_TYPES.map((type) => ({
  key: type,
  text: getFormFieldTypeLabel(type),
}));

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
  isSaving?: boolean;
  onFieldsChange(fields: readonly IFormFieldDefinition[]): void;
  onSave(): void;
  onCancel(): void;
  onEmailTemplates(): void;
  onPreview(): void;
  onPublish(): void;
}

export const FormTemplateDesigner: React.FC<IFormTemplateDesignerProps> = ({
  template,
  fields,
  isSaving,
  onFieldsChange,
  onSave,
  onCancel,
  onEmailTemplates,
  onPreview,
  onPublish,
}) => {
  const updateField = (
    index: number,
    changes: Partial<IFormFieldDefinition>,
  ): void => {
    onFieldsChange(fields.map((field, fieldIndex) =>
      fieldIndex === index ? { ...field, ...changes } : field,
    ));
  };

  return (
    <FrmManagementLayout
      activeArea="designer"
      onTemplates={onCancel}
      onDesigner={() => undefined}
      onEmailTemplates={onEmailTemplates}
      onPreview={onPreview}
    >
      <section aria-labelledby="frm-designer-title">
        <div className={styles.header}>
          <div>
            <h1 id="frm-designer-title">{template.templateCode} v{template.version}</h1>
            <p>
              {getFormScopeLabel(template.scope.type)} ·{" "}
              {getTemplateStatusLabel(template.status)}
            </p>
          </div>
          <div className={styles.actions}>
            <DefaultButton text="Hủy" onClick={onCancel} disabled={isSaving} />
            <DefaultButton text="Xem trước" onClick={onPreview} disabled={isSaving} />
            <DefaultButton
              text="Lưu bản nháp"
              onClick={onSave}
              disabled={isSaving || template.status !== "Draft"}
            />
            <PrimaryButton
              text="Phát hành mẫu"
              onClick={onPublish}
              disabled={isSaving || template.status !== "Draft"}
            />
          </div>
        </div>
        <div className={styles.fieldList}>
          {fields.map((field, index) => (
            <article className={styles.fieldCard} key={`${field.fieldCode}-${index}`}>
              <div className={styles.fieldSummary}>
                <strong>{field.fieldCode || `Trường ${index + 1}`}</strong>
                <span>{getFormFieldTypeLabel(field.type)}</span>
                <span>{field.required ? "Bắt buộc" : "Không bắt buộc"}</span>
              </div>
              <div className={styles.fieldGrid}>
                <TextField
                  label="Mã trường"
                  value={field.fieldCode}
                  onChange={(_event, value) => updateField(index, { fieldCode: value || "" })}
                  disabled={template.status !== "Draft"}
                />
                <TextField
                  label="Nhãn hiển thị"
                  value={field.label}
                  onChange={(_event, value) => updateField(index, { label: value || "" })}
                  disabled={template.status !== "Draft"}
                />
                <Dropdown
                  label="Kiểu dữ liệu"
                  options={FIELD_TYPE_OPTIONS}
                  selectedKey={field.type}
                  onChange={(_event, option) => option && updateField(index, {
                    type: option.key as IFormFieldDefinition["type"],
                  })}
                  disabled={template.status !== "Draft"}
                />
                <TextField
                  label="Thứ tự"
                  type="number"
                  value={String(field.displayOrder)}
                  onChange={(_event, value) =>
                    updateField(index, { displayOrder: Number(value || 0) })}
                  disabled={template.status !== "Draft"}
                />
              </div>
              <FieldConfigurationDetails
                field={field}
                disabled={template.status !== "Draft"}
                onChange={(changes) => updateField(index, changes)}
              />
              <div className={styles.actions}>
                <Toggle
                  label="Bắt buộc"
                  checked={field.required}
                  onChange={(_event, checked) => updateField(index, { required: !!checked })}
                  disabled={template.status !== "Draft"}
                />
              </div>
            </article>
          ))}
        </div>
        {template.status === "Draft" && (
          <DefaultButton
            text="Thêm trường"
            onClick={() => onFieldsChange([...fields, createField(fields.length + 1)])}
          />
        )}
      </section>
    </FrmManagementLayout>
  );
};
