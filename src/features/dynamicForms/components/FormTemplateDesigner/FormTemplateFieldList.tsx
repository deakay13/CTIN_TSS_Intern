import * as React from "react";
import { Icon, IconButton } from "@fluentui/react";
import type { IFormFieldDefinition, FormFieldType } from "../../models/formField";
import styles from "../../styles/FormTemplateDesigner.module.scss";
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
  <div className={styles.fieldSummaryContainer}>
    <div className={styles.fieldSummaryHeader}>
      {showDragHandle && (
        <Icon
          className={styles.fieldSelectorDragHandle}
          iconName="GripperDotsVertical"
          aria-hidden="true"
        />
      )}
      <strong className={styles.fieldSelectorTitle}>
        {index + 1}. {field.label || field.fieldCode || `Trường ${index + 1}`}
      </strong>
    </div>
    <div className={styles.fieldSummaryMeta}>
      <span className={styles.fieldTypeBadge}>
        <Icon
          className={styles.fieldTypeBadgeIcon}
          iconName={getFieldTypeIconName(field.type)}
          aria-hidden="true"
        />
        {getFormFieldTypeLabel(field.type)}
      </span>
      <span
        className={
          field.required ? styles.fieldRequiredBadge : styles.fieldOptionalBadge
        }
      >
        {field.required ? "Bắt buộc" : "Tùy chọn"}
      </span>
    </div>
    {field.fieldCode ? (
      <span className={styles.fieldSelectorCode}>#{field.fieldCode}</span>
    ) : (
      <span className={styles.fieldSelectorCodeMissing}>Chưa có mã</span>
    )}
  </div>
);

const MOBILE_SHEET_FOCUSABLE_SELECTOR = [
  "button:not([disabled])",
  "[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex=\"-1\"])",
].join(", ");

export interface IFormTemplateFieldListProps {
  fields: readonly IFormFieldDefinition[];
  selectedIndex: number;
  disabled?: boolean;
  onSelect(index: number): void;
  onReorder(sourceIndex: number, targetIndex: number): void;
  onDelete?(index: number): void;
  onAdd?(): void;
}

export const FormTemplateFieldList: React.FC<IFormTemplateFieldListProps> = ({
  fields,
  selectedIndex,
  disabled = false,
  onSelect,
  onReorder,
  onDelete,
  onAdd,
}) => {
  const [isMobileDropdownOpen, setIsMobileDropdownOpen] = React.useState(false);
  const [draggedMobileIndex, setDraggedMobileIndex] = React.useState<number>();
  const mobileDragRef = React.useRef<{ sourceIndex: number; pointerId: number }>();
  const mobileTriggerRef = React.useRef<HTMLButtonElement>(null);
  const mobileBottomSheetRef = React.useRef<HTMLDivElement>(null);
  const fieldScrollerRef = React.useRef<HTMLDivElement>(null);
  const [showLeftFade, setShowLeftFade] = React.useState(false);
  const [showRightFade, setShowRightFade] = React.useState(false);
  const mobileDropdownId = "frm-mobile-field-options";
  const selectedField = fields[selectedIndex] || fields[0];

  const updateScrollFades = React.useCallback((): void => {
    const element = fieldScrollerRef.current;
    if (!element) {
      setShowLeftFade(false);
      setShowRightFade(false);
      return;
    }

    const maxScrollLeft = Math.max(0, element.scrollWidth - element.clientWidth);
    const nextShowLeftFade = element.scrollLeft > 1;
    const nextShowRightFade = maxScrollLeft - element.scrollLeft > 1;
    setShowLeftFade((current) => current === nextShowLeftFade ? current : nextShowLeftFade);
    setShowRightFade((current) => current === nextShowRightFade ? current : nextShowRightFade);
  }, []);

  React.useEffect(() => {
    const element = fieldScrollerRef.current;
    updateScrollFades();
    if (!element) return undefined;

    element.addEventListener("scroll", updateScrollFades, { passive: true });
    window.addEventListener("resize", updateScrollFades);
    return () => {
      element.removeEventListener("scroll", updateScrollFades);
      window.removeEventListener("resize", updateScrollFades);
    };
  }, [fields.length, updateScrollFades]);

  const closeMobileDropdown = React.useCallback((): void => {
    setIsMobileDropdownOpen(false);
    mobileTriggerRef.current?.focus();
  }, []);

  React.useEffect(() => {
    if (!isMobileDropdownOpen) return undefined;

    const panel = mobileBottomSheetRef.current;
    if (!panel) return undefined;

    const previousBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const firstFocusable = panel.querySelector<HTMLElement>(MOBILE_SHEET_FOCUSABLE_SELECTOR);
    (firstFocusable || panel).focus();

    return () => {
      document.body.style.overflow = previousBodyOverflow;
    };
  }, [isMobileDropdownOpen]);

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
      <div
        className={`${styles.fieldListScrollerWrapper} ${
          showLeftFade ? styles.fieldListScrollerWrapperLeftFade : ""
        } ${showRightFade ? styles.fieldListScrollerWrapperRightFade : ""}`}
      >
        <div
          ref={fieldScrollerRef}
          className={styles.fieldListScroller}
          onScroll={updateScrollFades}
        >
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

            {onAdd && !disabled && (
              <li className={styles.fieldSelectorAddWrapper}>
                <button
                  type="button"
                  className={styles.fieldSelectorAddDashedButton}
                  onClick={onAdd}
                  title="Thêm trường mới"
                  aria-label="Thêm trường mới"
                >
                  <Icon
                    iconName="Add"
                    className={styles.fieldSelectorAddDashedIcon}
                    aria-hidden="true"
                  />
                  <span>Thêm trường</span>
                </button>
              </li>
            )}
          </ol>
        </div>
      </div>

      <div className={styles.mobileFieldDropdown}>
        <button
          type="button"
          className={styles.mobileFieldDropdownTrigger}
          ref={mobileTriggerRef}
          aria-label="Chọn trường để chỉnh sửa"
          aria-expanded={isMobileDropdownOpen}
          aria-controls={mobileDropdownId}
          onClick={() => setIsMobileDropdownOpen((isOpen) => !isOpen)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              closeMobileDropdown();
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
          <>
            <div
              className={styles.mobileBottomSheetOverlay}
              onClick={closeMobileDropdown}
              aria-hidden="true"
            />
            <div
              id={mobileDropdownId}
              className={styles.mobileBottomSheetPanel}
              ref={mobileBottomSheetRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="frm-mobile-field-options-title"
              tabIndex={-1}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  closeMobileDropdown();
                  return;
                }
                if (event.key !== "Tab") return;

                const focusableElements = Array.from(
                  event.currentTarget.querySelectorAll<HTMLElement>(MOBILE_SHEET_FOCUSABLE_SELECTOR),
                );
                if (focusableElements.length === 0) {
                  event.preventDefault();
                  event.currentTarget.focus();
                  return;
                }

                const firstElement = focusableElements[0];
                const lastElement = focusableElements[focusableElements.length - 1];
                if (event.shiftKey && document.activeElement === firstElement) {
                  event.preventDefault();
                  lastElement.focus();
                } else if (!event.shiftKey && document.activeElement === lastElement) {
                  event.preventDefault();
                  firstElement.focus();
                }
              }}
            >
              <div className={styles.mobileBottomSheetHandleBar} aria-hidden="true" />
              <div className={styles.mobileBottomSheetHeader}>
                <h3 id="frm-mobile-field-options-title" className={styles.mobileBottomSheetTitle}>
                  Danh sách trường
                </h3>
                <IconButton
                  iconProps={{ iconName: "Cancel" }}
                  ariaLabel="Đóng danh sách trường"
                  className={styles.mobileBottomSheetCloseButton}
                  onClick={closeMobileDropdown}
                />
              </div>
              <div className={styles.mobileBottomSheetBody}>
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
                          closeMobileDropdown();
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
                            closeMobileDropdown();
                            onDelete(index);
                          }}
                        />
                      )}
                    </li>
                  ))}
                </ol>
              </div>
              {onAdd && !disabled && (
                <div className={styles.mobileBottomSheetFooter}>
                  <button
                    type="button"
                    className={styles.mobileBottomSheetAddButton}
                    onClick={() => {
                      closeMobileDropdown();
                      onAdd();
                    }}
                  >
                    <Icon iconName="Add" aria-hidden="true" />
                    <span>Thêm trường mới</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
};
