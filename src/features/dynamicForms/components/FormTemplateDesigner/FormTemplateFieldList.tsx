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
  disabled?: boolean;
  onSelect(index: number): void;
  onReorder(sourceIndex: number, targetIndex: number): void;
}

export const FormTemplateFieldList: React.FC<IFormTemplateFieldListProps> = ({
  fields,
  selectedIndex,
  disabled = false,
  onSelect,
  onReorder,
}) => (
  <div className={styles.fieldListScroller}>
    <ol className={styles.fieldSelectorList}>
      {fields.map((field, index) => (
        <li
          key={`${field.fieldCode}-${index}`}
          className={styles.fieldSelectorItem}
          data-field-index={index}
          draggable={!disabled}
          title={disabled ? undefined : "Kéo để đổi vị trí"}
          onDragStart={(event) => {
            if (disabled) return;
            event.dataTransfer.effectAllowed = "move";
            event.dataTransfer.setData("text/plain", String(index));
          }}
          onDragOver={(event) => {
            if (disabled) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
          }}
          onDrop={(event) => {
            if (disabled) return;
            event.preventDefault();
            const sourceIndex = Number(event.dataTransfer.getData("text/plain"));
            if (Number.isInteger(sourceIndex)) {
              onReorder(sourceIndex, index);
            }
          }}
        >
          <button
            type="button"
            className={`${styles.fieldSelectorButton} ${
              selectedIndex === index ? styles.fieldSelectorButtonActive : ""
            }`}
            aria-pressed={selectedIndex === index}
            onClick={() => onSelect(index)}
          >
            <div className={styles.fieldSelectorIdentity}>
              <Icon
                className={styles.fieldSelectorDragHandle}
                iconName="GripperDotsVertical"
                aria-hidden="true"
              />
              <Icon
                className={styles.fieldSelectorTypeIcon}
                iconName={getFieldTypeIconName(field.type)}
                aria-hidden="true"
              />
              <strong>{field.fieldCode || `Trường ${index + 1}`}</strong>
              <span className={styles.fieldSelectorType}>
                {getFormFieldTypeLabel(field.type)}
                {" · "}
                {field.required ? "Bắt buộc" : "Không bắt buộc"}
              </span>
            </div>
            <span className={styles.fieldSelectorLabel}>{field.label || "Chưa có nhãn"}</span>
          </button>
        </li>
      ))}
    </ol>
  </div>
);
