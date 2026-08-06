import * as React from "react";
import { Icon } from "@fluentui/react";
import type { IFormFieldDefinition, FormFieldType } from "../../models/formField";
import styles from "./FormTemplateDesigner.module.scss";
import { getFormFieldTypeLabel } from "../frmUiLabels";

const getFieldTypeIconName = (type: FormFieldType): string => {
  switch (type) {
    case "SingleLine":
      return "TextField";
    case "MultipleLines":
      return "AlignLeft";
    case "Choice":
    case "MultiChoice":
      return "CheckList";
    case "Number":
      return "NumberField";
    case "YesNo":
      return "ToggleON";
    case "DateTime":
      return "Calendar";
    case "User":
      return "Contact";
    default:
      return "BulletList";
  }
};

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
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Icon iconName={getFieldTypeIconName(field.type)} style={{ color: "#0078d4" }} />
              <strong>{field.fieldCode || `Trường ${index + 1}`}</strong>
            </div>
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
