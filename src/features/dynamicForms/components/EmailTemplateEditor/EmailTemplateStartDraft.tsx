import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IDropdownOption,
  PrimaryButton,
} from "@fluentui/react";
import {
  EMAIL_TEMPLATE_TYPES,
  type EmailTemplateType,
} from "../../models/emailTemplate";
import styles from "./EmailTemplateEditor.module.scss";
import mainStyles from "../DynamicForms.module.scss";
import { getEmailTemplateTypeLabel } from "../frmUiLabels";

const EMAIL_TYPE_OPTIONS: IDropdownOption[] = EMAIL_TEMPLATE_TYPES.map((type) => ({
  key: type,
  text: getEmailTemplateTypeLabel(type),
}));

export interface IEmailTemplateStartDraftProps {
  onCancel(): void;
  onStart(templateType: EmailTemplateType): void;
}

export const EmailTemplateStartDraft: React.FC<IEmailTemplateStartDraftProps> = ({
  onCancel,
  onStart,
}) => {
  const [templateType, setTemplateType] =
    React.useState<EmailTemplateType>("Acknowledgement");

  return (
    <div
      id="frm-email-start-draft"
      className={styles.editorCard}
      role="region"
      aria-label="Tạo mẫu email"
    >
      <Dropdown
        label="Loại mẫu email"
        required
        options={EMAIL_TYPE_OPTIONS}
        selectedKey={templateType}
        onChange={(_event, option) =>
          option && setTemplateType(option.key as EmailTemplateType)}
      />
      <div className={mainStyles.actions}>
        <PrimaryButton
          text="Tiếp tục"
          onClick={() => onStart(templateType)}
        />
        <DefaultButton text="Hủy" onClick={onCancel} />
      </div>
    </div>
  );
};
