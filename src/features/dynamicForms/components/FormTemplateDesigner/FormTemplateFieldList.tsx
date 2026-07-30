import * as React from "react";
import type { IFormFieldDefinition } from "../../models/formField";
import styles from "../DynamicForms.module.scss";
import { getFormFieldTypeLabel } from "../frmUiLabels";

export interface IFormTemplateFieldListProps {
  fields: readonly IFormFieldDefinition[];
  selectedIndex: number;
  onSelect(index: number): void;
}

export const FormTemplateFieldList: React.FC<IFormTemplateFieldListProps> = ({
  fields,
  selectedIndex,
  onSelect,
}) => (
  <div>
    <h2 className={styles.sectionHeading}>Danh sách trường</h2>
    <ol className={styles.fieldSelectorList}>
      {fields.map((field, index) => (
        <li key={`${field.fieldCode}-${index}`}>
          <button
            type="button"
            className={`${styles.fieldSelectorButton} ${
              selectedIndex === index ? styles.fieldSelectorButtonActive : ""
            }`}
            aria-pressed={selectedIndex === index}
            onClick={() => onSelect(index)}
          >
            <strong>{field.fieldCode || `Trường ${index + 1}`}</strong>
            <span>{field.label || "Chưa có nhãn"}</span>
            <span>
              {getFormFieldTypeLabel(field.type)}
              {" · "}
              {field.required ? "Bắt buộc" : "Không bắt buộc"}
            </span>
          </button>
        </li>
      ))}
    </ol>
  </div>
);

