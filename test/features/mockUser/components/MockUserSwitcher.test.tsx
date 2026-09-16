import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { MockUserSwitcher } from "../../../../src/features/mockUser/components/MockUserSwitcher";
import { MockUserCandidateService } from "../../../../src/features/mockUser/services/MockUserCandidateService";

jest.mock("@core/ui", () => ({
  Modal: ({ children, isOpen }: { children: React.ReactNode; isOpen: boolean }) =>
    isOpen ? React.createElement("mock-user-modal", null, children) : null,
  Spinner: ({ label }: { label: string }) => React.createElement("mock-spinner", { label }),
}));

jest.mock("@fluentui/react", () => ({
  TextField: (props: Record<string, unknown>) => React.createElement("input", props),
  PrimaryButton: ({ text, ...props }: { text: string }) => React.createElement("button", props, text),
  DefaultButton: ({ text, ...props }: { text: string }) => React.createElement("button", props, text),
}));

const flushPromises = async (): Promise<void> => {
  await Promise.resolve();
  await Promise.resolve();
};

describe("MockUserSwitcher", () => {
  let renderer: ReactTestRenderer | undefined;

  afterEach(() => {
    if (renderer) {
      act(() => renderer?.unmount());
      renderer = undefined;
    }
    jest.restoreAllMocks();
  });

  it.each([375, 900, 1280])("shows an accessible recoverable error at %ipx", async (width) => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    jest.spyOn(MockUserCandidateService.prototype, "listCandidates").mockRejectedValue(new Error("boom"));

    await act(async () => {
      renderer = create(
        <MockUserSwitcher
          context={{} as never}
          isSharePointLive={false}
          currentMockEmail={null}
          onDismiss={jest.fn()}
        />,
      );
      await flushPromises();
    });

    expect(renderer!.root.findAllByProps({ role: "alert" })).toHaveLength(1);
    expect(renderer!.root.findAllByType("button").some((button) => button.children.includes("Thử lại"))).toBe(true);
  });

  it("retries after a failed load and renders the recovered candidates", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const listCandidates = jest
      .spyOn(MockUserCandidateService.prototype, "listCandidates")
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce([
        {
          email: "leader@ctin.vn",
          displayName: "Nguyễn Văn A (HTKT-MB)",
          description: "Trưởng nhóm: Nhóm HTKT miền Bắc",
          role: "TeamLeader",
        },
      ]);

    await act(async () => {
      renderer = create(
        <MockUserSwitcher
          context={{} as never}
          isSharePointLive={false}
          currentMockEmail={null}
          onDismiss={jest.fn()}
        />,
      );
      await flushPromises();
    });

    const retryButton = renderer!.root
      .findAllByType("button")
      .find((button) => button.children.includes("Thử lại"));
    expect(retryButton).toBeDefined();

    await act(async () => {
      retryButton!.props.onClick();
      await flushPromises();
    });

    expect(listCandidates).toHaveBeenCalledTimes(2);
    expect(renderer!.root.findAllByProps({ role: "alert" })).toHaveLength(0);
    expect(renderer!.root.findAll((node) => node.children.includes("Nguyễn Văn A (HTKT-MB)"))).not.toHaveLength(0);
  });
});
