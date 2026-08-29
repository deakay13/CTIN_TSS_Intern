import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import { MdmNextStepPrompt } from "../../../../src/features/supportCatalog/ui/MdmNextStepPrompt";
import { MdmLockedRelationField } from "../../../../src/features/supportCatalog/ui/MdmLockedRelationField";

initializeIcons(undefined, { disableWarnings: true });

describe("MDM guided creation UI", () => {
  it("shows a labelled locked relation and explicit continuation choices", async () => {
    const onContinue = jest.fn();
    const onDismiss = jest.fn();
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <div>
          <MdmLockedRelationField label="Khách hàng" value="KH-001 - Khách hàng Một" />
          <MdmNextStepPrompt
            step={1}
            recordLabel="Khách hàng KH-001 đã được tạo."
            actionLabel="Tạo Dự án"
            onContinue={onContinue}
            onDismiss={onDismiss}
          />
        </div>,
      );
    });
    expect(renderer.root.findByProps({ role: "group" }).props["aria-label"]).toBe("Khách hàng");
    expect(JSON.stringify(renderer.toJSON())).toContain("Được chọn từ bước trước");
    const buttons = renderer.root.findAllByType("button");
    expect(buttons.map((button) => button.props["aria-label"])).toEqual([
      "Bỏ qua",
      "Tạo Dự án",
    ]);
    await act(async () => {
      await buttons[0].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
      await buttons[1].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
    });
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
