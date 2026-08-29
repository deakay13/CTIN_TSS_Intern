import * as React from "react";
import { Icon } from "@fluentui/react";
import Modal from "@core/ui/Modal/Modal";
import ActionButton from "@core/ui/buttons/ActionButton";

export interface IMdmNextStepPromptProps {
  readonly step: 1 | 2;
  readonly recordLabel: string;
  readonly actionLabel: string;
  onContinue(): void;
  onDismiss(): void;
}

export const MdmNextStepPrompt: React.FC<IMdmNextStepPromptProps> = ({
  step,
  recordLabel,
  actionLabel,
  onContinue,
  onDismiss,
}) => (
  <Modal
    isOpen={true}
    onClose={onDismiss}
    title={`Bước ${step}/3 hoàn tất`}
    headerIcon="CompletedSolid"
    size="small"
    closeOnOverlayClick={true}
    closeOnEscape={true}
    showCloseButton={false}
    footer={
      <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
        <ActionButton
          variant="ghost"
          iconName="Cancel"
          label="Bỏ qua"
          onClick={onDismiss}
        />
        <ActionButton
          variant="full"
          iconName="Forward"
          label={actionLabel}
          onClick={onContinue}
        />
      </div>
    }
  >
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "16px", padding: "16px 8px", textAlign: "center" }}>
      <div
        style={{
          width: "56px",
          height: "56px",
          borderRadius: "50%",
          backgroundColor: "#f0fdf4",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          border: "1px solid #bbf7d0",
        }}
      >
        <Icon iconName="CompletedSolid" style={{ fontSize: "32px", color: "#16a34a" }} />
      </div>
      <div>
        <p style={{ margin: "0 0 8px 0", color: "#1f2937", fontSize: "16px", fontWeight: 600 }}>
          {recordLabel}
        </p>
        <p style={{ margin: 0, color: "#6b7280", fontSize: "14px" }}>
          Bạn có muốn tiếp tục {actionLabel.toLowerCase()} cho khách hàng này không?
        </p>
      </div>
    </div>
  </Modal>
);
