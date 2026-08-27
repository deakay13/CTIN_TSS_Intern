import * as React from "react";
import { DefaultButton, Icon, PrimaryButton, Stack } from "@fluentui/react";
import { Modal } from "@core/ui";

export interface IAdmTaxonomyNextStepPromptProps {
  readonly step: 1 | 2;
  readonly createdKindLabel: string;
  readonly createdRecordTitle: string;
  readonly nextKindLabel: string;
  onContinue(): void;
  onDismiss(): void;
}

export const AdmTaxonomyNextStepPrompt: React.FC<IAdmTaxonomyNextStepPromptProps> = ({
  step,
  createdKindLabel,
  createdRecordTitle,
  nextKindLabel,
  onContinue,
  onDismiss,
}) => {
  const nextKindLabelLower = nextKindLabel.toLocaleLowerCase();

  return (
    <Modal
      isOpen
      onClose={onDismiss}
      title={`Bước ${step}/3 hoàn tất`}
      headerIcon="CompletedSolid"
      size="small"
      closeOnOverlayClick
      closeOnEscape
      showCloseButton
      footer={(
        <Stack horizontal horizontalAlign="end" tokens={{ childrenGap: 8 }} style={{ width: "100%" }}>
          <DefaultButton
            text="Bỏ qua"
            ariaLabel={`Bỏ qua bước thêm ${nextKindLabelLower} cho ${createdRecordTitle}`}
            styles={{ root: { minHeight: 44 } }}
            onClick={onDismiss}
          />
          <PrimaryButton
            text={`Thêm ${nextKindLabel}`}
            iconProps={{ iconName: "Forward" }}
            ariaLabel={`Tiếp tục thêm ${nextKindLabelLower} cho ${createdRecordTitle}`}
            styles={{ root: { minHeight: 44 } }}
            onClick={onContinue}
          />
        </Stack>
      )}
    >
      <Stack horizontalAlign="center" tokens={{ childrenGap: 16 }} style={{ padding: "16px 8px", textAlign: "center" }}>
        <span
          aria-hidden="true"
          style={{
            width: 56,
            height: 56,
            borderRadius: "50%",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#f0fdf4",
            border: "1px solid #bbf7d0",
          }}
        >
          <Icon iconName="CompletedSolid" styles={{ root: { color: "#16a34a", fontSize: 32 } }} />
        </span>
        <Stack tokens={{ childrenGap: 8 }}>
          <p style={{ margin: 0, color: "#1f2937", fontSize: 16, fontWeight: 600 }}>
            Đã tạo {createdKindLabel.toLocaleLowerCase()} “{createdRecordTitle}”.
          </p>
          <p style={{ margin: 0, color: "#6b7280", fontSize: 14, lineHeight: 1.5 }}>
            Bạn có muốn tiếp tục thêm {nextKindLabelLower} cho bản ghi này không?
          </p>
        </Stack>
      </Stack>
    </Modal>
  );
};
