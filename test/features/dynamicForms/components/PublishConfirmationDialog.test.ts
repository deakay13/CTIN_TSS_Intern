import * as React from "react";
import { ConfirmDialog } from "@core/ui/fields";
import { PublishConfirmationDialog } from "@features/dynamicForms/components/PublishConfirmationDialog/PublishConfirmationDialog";

describe("PublishConfirmationDialog", () => {
  it("reuses the core confirmation contract and preserves version history wording", () => {
    const element = PublishConfirmationDialog({
      hidden: false,
      templateLabel: "CLOSE-VNPT v1",
      onCancel: jest.fn(),
      onPublish: jest.fn(),
    }) as React.ReactElement;

    expect(element.type).toBe(ConfirmDialog);
    expect(element.props.title).toBe("Xác nhận phát hành");
    expect(element.props.subText).toContain("CLOSE-VNPT v1");
    expect(element.props.subText).toContain("lịch sử");
    expect(element.props.confirmLabel).toBe("Phát hành");
  });
});
