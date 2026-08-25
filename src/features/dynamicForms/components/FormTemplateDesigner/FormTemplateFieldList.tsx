import * as React from "react";
import { Icon, IconButton } from "@fluentui/react";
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

interface IFieldSummaryProps {
  field: IFormFieldDefinition;
  index: number;
  showDragHandle?: boolean;
}

const FieldSummary: React.FC<IFieldSummaryProps> = ({
  field,
  index,
  showDragHandle = true,
}) => (
  <>
    <div className={styles.fieldSelectorIdentity}>
      {showDragHandle && (
        <Icon
          className={styles.fieldSelectorDragHandle}
          iconName="GripperDotsVertical"
          aria-hidden="true"
        />
      )}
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
  </>
);

export interface IFormTemplateFieldListProps {
  fields: readonly IFormFieldDefinition[];
  selectedIndex: number;
  disabled?: boolean;
  onSelect(index: number): void;
  onReorder(sourceIndex: number, targetIndex: number): void;
  onDelete?(index: number): void;
}

export const FormTemplateFieldList: React.FC<IFormTemplateFieldListProps> = ({
  fields,
  selectedIndex,
  disabled = false,
  onSelect,
  onReorder,
  onDelete,
}) => {
  const [isMobileDropdownOpen, setIsMobileDropdownOpen] = React.useState(false);
  const [draggedMobileIndex, setDraggedMobileIndex] = React.useState<number>();
  const mobileDragRef = React.useRef<{ sourceIndex: number; pointerId: number }>();
  const mobileDropdownId = "frm-mobile-field-options";
  const selectedField = fields[selectedIndex] || fields[0];

  React.useEffect(() => {
    if (fields.length === 0) {
      setIsMobileDropdownOpen(false);
    }
  }, [fields.length]);

  const finishMobilePointerDrag = (event: React.PointerEvent<HTMLButtonElement>): void => {
    const drag = mobileDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    mobileDragRef.current = undefined;
    setDraggedMobileIndex(undefined);
  };

  const handleMobilePointerMove = (event: React.PointerEvent<HTMLButtonElement>): void => {
    const drag = mobileDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId || disabled) return;

    const element = document.elementFromPoint(event.clientX, event.clientY);
    const item = element?.closest("[data-mobile-field-index]");
    const targetIndex = item ? Number((item as HTMLElement).dataset.mobileFieldIndex) : NaN;
    if (Number.isInteger(targetIndex) && targetIndex !== drag.sourceIndex) {
      onReorder(drag.sourceIndex, targetIndex);
      mobileDragRef.current = { ...drag, sourceIndex: targetIndex };
      setDraggedMobileIndex(targetIndex);
    }
  };

  return (
    <>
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
              <div className={styles.fieldSelectorRow}>
                <button
                  type="button"
                  className={`${styles.fieldSelectorButton} ${
                    selectedIndex === index ? styles.fieldSelectorButtonActive : ""
                  }`}
                  aria-pressed={selectedIndex === index}
                  onClick={() => onSelect(index)}
                >
                  <FieldSummary field={field} index={index} />
                </button>
                {onDelete && (
                  <IconButton
                    className={styles.fieldSelectorDelete}
                    iconProps={{ iconName: "Delete" }}
                    ariaLabel={`Xóa trường ${field.fieldCode || `Trường ${index + 1}`}`}
                    title="Xóa trường"
                    disabled={disabled}
                    onClick={(event) => {
                      event?.stopPropagation();
                      onDelete(index);
                    }}
                  />
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className={styles.mobileFieldDropdown}>
        <button
          type="button"
          className={styles.mobileFieldDropdownTrigger}
          aria-label="Chọn trường để chỉnh sửa"
          aria-expanded={isMobileDropdownOpen}
          aria-controls={mobileDropdownId}
          onClick={() => setIsMobileDropdownOpen((isOpen) => !isOpen)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setIsMobileDropdownOpen(false);
            }
          }}
        >
          <span className={styles.mobileFieldDropdownTriggerContent}>
            {selectedField && (
              <FieldSummary field={selectedField} index={selectedIndex} showDragHandle={false} />
            )}
          </span>
          <Icon
            iconName={isMobileDropdownOpen ? "ChevronUp" : "ChevronDown"}
            aria-hidden="true"
          />
        </button>

        {isMobileDropdownOpen && (
          <div
            id={mobileDropdownId}
            className={styles.mobileFieldDropdownPanel}
            aria-label="Danh sách trường biểu mẫu"
          >
            <ol className={styles.mobileFieldDropdownList}>
              {fields.map((field, index) => (
                <li
                  key={`${field.fieldCode}-${index}`}
                  className={`${styles.mobileFieldDropdownItem} ${
                    draggedMobileIndex === index ? styles.mobileFieldDropdownItemDragging : ""
                  }`}
                  data-mobile-field-index={index}
                  draggable={!disabled}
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
                    className={styles.mobileFieldDropdownDragHandle}
                    aria-label={`Kéo trường ${field.fieldCode || `Trường ${index + 1}`} để đổi vị trí`}
                    title="Kéo để đổi vị trí"
                    disabled={disabled}
                    onPointerDown={(event) => {
                      if (disabled) return;
                      event.preventDefault();
                      event.stopPropagation();
                      event.currentTarget.setPointerCapture(event.pointerId);
                      mobileDragRef.current = { sourceIndex: index, pointerId: event.pointerId };
                      setDraggedMobileIndex(index);
                    }}
                    onPointerMove={handleMobilePointerMove}
                    onPointerUp={finishMobilePointerDrag}
                    onPointerCancel={finishMobilePointerDrag}
                  >
                    <Icon iconName="GripperDotsVertical" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={styles.mobileFieldDropdownOption}
                    aria-pressed={selectedIndex === index}
                    onClick={() => {
                      onSelect(index);
                      setIsMobileDropdownOpen(false);
                    }}
                  >
                    <FieldSummary field={field} index={index} showDragHandle={false} />
                  </button>
                  {onDelete && (
                    <IconButton
                      className={styles.mobileFieldDropdownDelete}
                      iconProps={{ iconName: "Delete" }}
                      ariaLabel={`Xóa trường ${field.fieldCode || `Trường ${index + 1}`}`}
                      title="Xóa trường"
                      disabled={disabled}
                      onClick={(event) => {
                        event?.stopPropagation();
                        setIsMobileDropdownOpen(false);
                        onDelete(index);
                      }}
                    />
                  )}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </>
  );
};
