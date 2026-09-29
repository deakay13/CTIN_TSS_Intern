/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";

import { RmaAccessProvider } from "@features/rma/access/RmaAccessContext";
import { TicketRmaExtension } from "@features/rma/components/TicketRmaExtension";

jest.mock("@core/ui/buttons", () => {
  const ReactRuntime = require("react");
  return {
    ActionButton: (props: any) => ReactRuntime.createElement("button", {
      ...props,
      "data-control": "ActionButton",
    }, props.label),
  };
});

const createPanelSpy = jest.fn(() => null);
jest.mock("@features/rma/components/RmaCreatePanel", () => ({
  RmaCreatePanel: (props: any) => createPanelSpy(props),
}));

const createRuntime = (resolve: jest.Mock) => ({
  actor: { email: "tester02@ctin.vn", displayName: "Tester 02" },
  accessService: { resolve },
  caseService: { prepareCreate: jest.fn(), create: jest.fn() },
  workflowService: {},
  bulkCreateService: { createMany: jest.fn() },
});

const renderExtension = (runtime: ReturnType<typeof createRuntime>, ticketStatus = "InProgress") => create(
  <RmaAccessProvider service={runtime.accessService as any} userEmail={runtime.actor.email}>
    <TicketRmaExtension ticketId={25} ticketStatus={ticketStatus} runtime={runtime as any} />
  </RmaAccessProvider>,
);

describe("TicketRmaExtension", () => {
  beforeEach(() => {
    createPanelSpy.mockClear();
  });

  test.each([375, 900, 1280])(
    "renders a disabled RMA action immediately while access is loading at %ipx",
    (viewportWidth) => {
      Object.defineProperty(window, "innerWidth", { configurable: true, value: viewportWidth });
      const runtime = createRuntime(jest.fn(() => new Promise(() => undefined)));

      const renderer = renderExtension(runtime);

      const button = renderer.root.findByProps({ "data-control": "ActionButton" });
      expect(button.props.disabled).toBe(true);
      expect(button.props.label).toBe("Đang kiểm tra RMA...");
      expect(runtime.caseService.prepareCreate).not.toHaveBeenCalled();
    },
  );

  test("enables the RMA action after access resolves without preparing create data", async () => {
    const runtime = createRuntime(jest.fn().mockResolvedValue({
      can: (action: string) => action === "rma.create" || action === "rma.correct",
    }));
    let renderer: any;

    await act(async () => {
      renderer = renderExtension(runtime);
      await Promise.resolve();
    });

    const button = renderer.root.findByProps({ "data-control": "ActionButton" });
    expect(button.props.disabled).toBe(false);
    expect(button.props.label).toBe("Tạo RMA");
    expect(runtime.accessService.resolve).toHaveBeenCalledTimes(1);
    expect(runtime.caseService.prepareCreate).not.toHaveBeenCalled();
  });

  test("opens the create panel and passes the composed services on click", async () => {
    const runtime = createRuntime(jest.fn().mockResolvedValue({
      can: (action: string) => action === "rma.create" || action === "rma.correct",
    }));
    let renderer: any;
    await act(async () => {
      renderer = renderExtension(runtime);
      await Promise.resolve();
    });

    await act(async () => {
      renderer.root.findByProps({ "data-control": "ActionButton" }).props.onClick();
    });

    expect(createPanelSpy).toHaveBeenLastCalledWith(expect.objectContaining({
      isOpen: true,
      canCorrect: true,
      service: runtime.caseService,
      bulkService: runtime.bulkCreateService,
    }));
    expect(runtime.caseService.prepareCreate).not.toHaveBeenCalled();
  });

  test("hides the RMA action when create access is denied", async () => {
    const runtime = createRuntime(jest.fn().mockResolvedValue({ can: () => false }));
    let renderer: any;

    await act(async () => {
      renderer = renderExtension(runtime);
      await Promise.resolve();
    });

    expect(renderer.root.findAllByProps({ "data-control": "ActionButton" })).toHaveLength(0);
    expect(runtime.caseService.prepareCreate).not.toHaveBeenCalled();
  });

  test.each(["Closed", "Cancelled"])("hides RMA creation for %s tickets", async (status) => {
    const runtime = createRuntime(jest.fn().mockResolvedValue({ can: () => true }));
    let renderer: any;
    await act(async () => {
      renderer = renderExtension(runtime, status);
      await Promise.resolve();
    });
    expect(renderer.root.findAllByProps({ "data-control": "ActionButton" })).toHaveLength(0);
    expect(createPanelSpy).not.toHaveBeenCalled();
  });
});
