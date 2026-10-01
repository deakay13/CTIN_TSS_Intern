import * as React from "react";
import { act, create } from "react-test-renderer";

jest.mock("@core/ui/Modal/Modal", () => ({
  __esModule: true,
  default: ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) => (
    React.createElement("div", undefined, children, footer)
  ),
}));

import {
  AssetFormModal,
  getAssetPrimaryGridColumns,
} from "../../../../src/features/supportCatalog/components/AssetManager/AssetFormModal";
import { EMPTY_DRAFT } from "../../../../src/features/supportCatalog/viewmodels/useAssetForm";

describe("AssetFormModal responsive layout", () => {
  it.each([
    ["mobile", true, false, "1fr"],
    ["tablet", false, true, "repeat(2, 1fr)"],
    ["desktop", false, false, "repeat(3, 1fr)"],
  ])("uses the expected %s grid", (_viewport, isMobile, isTablet, columns) => {
    expect(getAssetPrimaryGridColumns(isMobile, isTablet)).toBe(columns);
  });

  it.each([
    ["mobile", true, false],
    ["tablet", false, true],
    ["desktop", false, false],
  ])("shows and runs Skip device for guided %s creation", async (_viewport, isMobile, isTablet) => {
    const onSkipDevice = jest.fn();
    const setDraft = jest.fn();
    const renderer = create(React.createElement(AssetFormModal, {
      isOpen: true,
      onClose: jest.fn(),
      draft: EMPTY_DRAFT,
      setDraft: setDraft as any,
      isSaving: false,
      onSubmit: jest.fn(),
      isMobile,
      isTablet,
      projectFormOptions: [],
      vendorFormOptions: [],
      statusFormOptions: [],
      creationContext: { customerCode: "KH-010" },
      onSkipDevice,
    }));

    const skipButton = renderer.root.findAllByType("button").find(
      (button) => button.props["aria-label"] === "Bỏ qua thiết bị",
    );
    expect(skipButton).toBeDefined();
    const inputs = renderer.root.findAllByType("input");
    expect(inputs.some(input => input.props.type === "date")).toBe(false);

    await act(async () => {
      await skipButton!.props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
    });

    expect(setDraft).toHaveBeenCalledWith(EMPTY_DRAFT);
    expect(onSkipDevice).toHaveBeenCalledTimes(1);
    renderer.unmount();
  });

  it("hides Skip device outside the guided Customer flow", () => {
    const renderer = create(React.createElement(AssetFormModal, {
      isOpen: true,
      onClose: jest.fn(),
      draft: EMPTY_DRAFT,
      setDraft: jest.fn() as any,
      isSaving: false,
      onSubmit: jest.fn(),
      isMobile: false,
      isTablet: false,
      projectFormOptions: [],
      vendorFormOptions: [],
      statusFormOptions: [],
      onSkipDevice: jest.fn(),
    }));

    expect(renderer.root.findAllByType("button").some(
      (button) => button.props["aria-label"] === "Bỏ qua thiết bị",
    )).toBe(false);
    renderer.unmount();
  });
});
