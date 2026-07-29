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
import { FieldConfigurationDetails } from "./FieldConfigurationDetails";

const FIELD_TYPE_OPTIONS: IDropdownOption[] = FORM_FIELD_TYPES.map((type) => ({
  key: type,
  text: type,
}));

const createField = (displayOrder: number): IFormFieldDefinition => ({
  fieldCode: `Field${displayOrder}`,
  label: `Field ${displayOrder}`,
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

  const removeField = (index: number): void => {
    onFieldsChange(fields
      .filter((_field, fieldIndex) => fieldIndex !== index)
      .map((field, fieldIndex) => ({ ...field, displayOrder: fieldIndex + 1 })));
  };

  return (
    <section className={styles.shell} aria-labelledby="frm-designer-title">
      <div className={styles.header}>
        <div>
          <h1 id="frm-designer-title">{template.templateCode} v{template.version}</h1>
          <p>{template.scope.type} · {template.status}</p>
        </div>
        <div className={styles.actions}>
          <DefaultButton text="Cancel" onClick={onCancel} disabled={isSaving} />
          <DefaultButton text="Preview" onClick={onPreview} disabled={isSaving} />
          <DefaultButton text="Save Draft" onClick={onSave} disabled={isSaving || template.status !== "Draft"} />
          <PrimaryButton text="Publish Template" onClick={onPublish} disabled={isSaving || template.status !== "Draft"} />
        </div>
      </div>
      <div className={styles.fieldList}>
        {fields.map((field, index) => (
          <article className={styles.fieldCard} key={`${field.fieldCode}-${index}`}>
            <div className={styles.fieldGrid}>
              <TextField
                label="Field code"
                value={field.fieldCode}
                onChange={(_event, value) => updateField(index, { fieldCode: value || "" })}
                disabled={template.status !== "Draft"}
              />
              <TextField
                label="Label"
                value={field.label}
                onChange={(_event, value) => updateField(index, { label: value || "" })}
                disabled={template.status !== "Draft"}
              />
              <Dropdown
                label="Type"
                options={FIELD_TYPE_OPTIONS}
                selectedKey={field.type}
                onChange={(_event, option) =>
                  option && updateField(index, {
                    type: option.key as IFormFieldDefinition["type"],
                  })}
                disabled={template.status !== "Draft"}
              />
              <TextField
                label="Order"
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
                label="Required"
                checked={field.required}
                onChange={(_event, checked) => updateField(index, { required: !!checked })}
                disabled={template.status !== "Draft"}
              />
              <DefaultButton
                text="Remove field"
                onClick={() => removeField(index)}
                disabled={template.status !== "Draft"}
              />
            </div>
          </article>
        ))}
      </div>
      {template.status === "Draft" && (
        <DefaultButton
          text="Add field"
          onClick={() => onFieldsChange([...fields, createField(fields.length + 1)])}
        />
      )}
    </section>
  );
};
