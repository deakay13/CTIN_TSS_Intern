import * as React from "react";
import { DefaultButton, TextField } from "@fluentui/react";
import type { IFormFieldDefinition } from "../../models/formField";
import styles from "../../styles/FieldChoiceEditor.module.scss";

export interface IFieldChoiceEditorProps {
  field: IFormFieldDefinition;
  disabled?: boolean;
  onChange(changes: Partial<IFormFieldDefinition>): void;
}

export const FieldChoiceEditor: React.FC<IFieldChoiceEditorProps> = ({
  field,
  disabled,
  onChange,
}) => {
  const choices = React.useMemo(() => field.choices || [], [field.choices]);
  const [inputValue, setInputValue] = React.useState("");

  const handleAddChoice = (): void => {
    const trimmed = inputValue.trim();
    if (!trimmed) return;
    if (choices.includes(trimmed)) {
      setInputValue("");
      return;
    }
    onChange({ choices: [...choices, trimmed] });
    setInputValue("");
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter") {
      event.preventDefault();
      handleAddChoice();
    }
  };

  const handleRemoveChoice = (index: number): void => {
    const nextChoices = choices.filter((_, i) => i !== index);
    onChange({ choices: nextChoices });
  };

  return (
    <div className={styles.choiceEditorContainer}>
      <label className={styles.choiceLabel}>
        Danh sách lựa chọn <span className={styles.requiredStar}>*</span>
      </label>

      <div className={styles.choiceInputRow}>
        <TextField
          placeholder="Nhập tên lựa chọn rồi nhấn phím Enter..."
          value={inputValue}
          disabled={disabled}
          onChange={(_event, val) => setInputValue(val || "")}
          onKeyDown={handleKeyDown}
        />
        <DefaultButton
          iconProps={{ iconName: "Add" }}
          text="Thêm"
          disabled={disabled || !inputValue.trim()}
          onClick={handleAddChoice}
        />
      </div>

      {choices.length === 0 ? (
        <div className={styles.emptyWarning}>
          Chưa có lựa chọn nào. Nhập tên và bấm <strong>"Thêm"</strong> hoặc nhấn <strong>Enter</strong> để tạo lựa chọn.
        </div>
      ) : (
        <div className={styles.tagList}>
          {choices.map((choice, idx) => (
            <div key={`${choice}-${idx}`} className={styles.tagItem}>
              <span className={styles.tagIndex}>{idx + 1}.</span>
              <span className={styles.tagText}>{choice}</span>
              {!disabled && (
                <button
                  type="button"
                  className={styles.tagDeleteBtn}
                  title={`Xóa '${choice}'`}
                  aria-label={`Xóa ${choice}`}
                  onClick={() => handleRemoveChoice(idx)}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
