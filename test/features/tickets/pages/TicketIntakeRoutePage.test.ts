import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import { PageState } from "@core/ui/page/PageState";
import type { ITicket } from "@features/tickets";
import { TicketRequestFields } from "@features/tickets/components/TicketForm/TicketRequestFields";
import type { ITicketFormValues } from "@features/tickets/components/TicketForm/TicketForm";
import { TicketAttachmentField } from "@features/tickets/components/TicketForm/TicketAttachmentField";
import { TicketCreatePage } from "@features/tickets/pages/createPage/TicketCreatePage";
import {
  TicketCreateRoutePage,
  type ITicketIntakeCreateContext,
} from "@features/tickets/pages/createPage/TicketCreateRoutePage";

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn() }),
}));

jest.mock("@core/ui/buttons", () => {
  const ReactRenderer = require("react");
  return { ActionButton: (props: any) => ReactRenderer.createElement("button", props, props.label) };
});
jest.mock("@core/ui/fields", () => ({
  DropdownField: (): any => null,
  ConfirmDialog: (): any => null,
}));
jest.mock("@core/ui/InlineAlert", () => {
  const ReactRenderer = require("react");
  return {
    InlineAlert: ({ message }: { message?: string }) => message
      ? ReactRenderer.createElement("div", { role: "alert" }, ReactRenderer.createElement("span", null, message))
      : null,
  };
});

const navigate = jest.fn();
let locationSearch = "";
const recoveryScope = "https://example.sharepoint.com/sites/tss|tester@ctin.vn";
jest.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useLocation: () => ({ search: locationSearch }),
}));

const formValues: ITicketFormValues = {
  summary: "Cannot access application",
  description: "The requester cannot open the application.",
  requesterName: "Requester",
  requesterEmail: "requester@ctin.vn",
  source: "Portal",
  customerId: 20,
  supportProjectId: 10,
  deviceId: 30,
  serial: "SN-001",
  severityId: 2,
  priority: "P2",
  ticketType: "Incident",
};

const createdTicket: ITicket = {
  id: 8,
  ticketNumber: "TSS-0008",
  source: "Portal",
  status: "New",
  region: "North",
  summary: formValues.summary,
  description: formValues.description,
  requesterEmail: formValues.requesterEmail,
  requesterName: formValues.requesterName,
  customerId: formValues.customerId,
  supportProjectId: formValues.supportProjectId,
  assetId: formValues.deviceId,
  serialNumber: formValues.serial,
  severityId: formValues.severityId,
  priority: formValues.priority,
  ticketType: formValues.ticketType,
};

const intakeContext = (id: number, summary = "Test deep link"): ITicketIntakeCreateContext => ({
  id,
  status: "Processing",
  initialValues: {
    ...formValues,
    summary,
    description: `Content ${id}`,
    requesterName: "User",
    requesterEmail: "user@ctin.vn",
  },
});

const renderRoute = async (props: Record<string, unknown>): Promise<ReactTestRenderer> => {
  let renderer: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(TicketCreateRoutePage, {
      dataSource: { createTicket: jest.fn() },
      initialValues: formValues,
      recoveryScope,
      ...props,
    }));
  });
  return renderer!;
};

describe("TicketIntakeRoutePage", () => {
  beforeEach(() => {
    navigate.mockReset();
    locationSearch = "";
    window.localStorage.clear();
  });

  it("returns to the Ticket list after the in-app cancel flow is confirmed", async () => {
    const renderer = await renderRoute({});

    renderer.root.findByType(TicketCreatePage).props.onCancel();

    expect(navigate).toHaveBeenCalledWith("/tickets");
  });

  it("prefills request fields from the narrow intake loader boundary", async () => {
    locationSearch = "?intakeId=89255";
    const renderer = await renderRoute({
      intakeLoader: jest.fn().mockResolvedValue(intakeContext(89255, "Test tạo Intake 123")),
    });

    expect(renderer.root.findByType(TicketRequestFields).props.values).toEqual({
      summary: "Test tạo Intake 123",
      description: "Content 89255",
      requesterName: "User",
      requesterEmail: "user@ctin.vn",
      source: "Portal",
    });
  });

  it("marks an imported Intake attachment invalid before Ticket creation", async () => {
    locationSearch = "?intakeId=89256";
    const originalFetch = globalThis.fetch;
    const originalFile = globalThis.File;
    class TestFile {
      public readonly name: string;
      public readonly size: number;
      public readonly type: string;

      public constructor(parts: unknown[], name: string, options?: { type?: string }) {
        this.name = name;
        this.size = parts.reduce<number>((total, part) => total + (typeof part === "object" && part && "size" in part ? Number((part as { size: number }).size) : 0), 0);
        this.type = options?.type || "";
      }
    }
    const fetchSpy = jest.fn().mockResolvedValue({
      ok: true,
      blob: async () => ({ size: 1, type: "application/octet-stream" }),
    } as Response);
    globalThis.fetch = fetchSpy as typeof globalThis.fetch;
    globalThis.File = TestFile as typeof globalThis.File;
    const invalidAttachmentValues: ITicketFormValues = {
      ...formValues,
      attachments: [{
        id: "intake_att_1",
        name: "evidence.pdf",
        size: 1,
        linkUrl: "https://example.sharepoint.com/evidence.pdf",
        status: "ready",
        isExisting: true,
      }],
    };

    try {
      const renderer = await renderRoute({
        intakeLoader: jest.fn().mockResolvedValue({
          ...intakeContext(89256),
          initialValues: invalidAttachmentValues,
        }),
      });

      await act(async () => {
        await Promise.resolve();
        await Promise.resolve();
      });

      expect(fetchSpy).toHaveBeenCalledWith("https://example.sharepoint.com/evidence.pdf");
      expect(JSON.stringify(renderer.root.findByType(TicketAttachmentField).props)).toContain("loại nội dung file không được hỗ trợ");
    } finally {
      globalThis.fetch = originalFetch;
      globalThis.File = originalFile;
    }
  });

  it("opens the newly created ticket detail after manual creation succeeds", async () => {
    const renderer = await renderRoute({ dataSource: { createTicket: jest.fn().mockResolvedValue(createdTicket) } });

    await act(async () => {
      await renderer.root.findByType(TicketCreatePage).props.onCreated(createdTicket);
    });

    expect(navigate).toHaveBeenCalledWith("/tickets/8");
  });

  it("reloads the correct intake when the deep-link id changes without remounting", async () => {
    locationSearch = "?intakeId=101";
    const intakeLoader = jest.fn((id: number) => Promise.resolve(intakeContext(id, `Intake ${id}`)));
    const element = React.createElement(TicketCreateRoutePage, {
      dataSource: { createTicket: jest.fn() },
      initialValues: formValues,
      intakeLoader,
    });
    const renderer = await renderRoute({ intakeLoader });

    expect(renderer.root.findByType(TicketRequestFields).props.values.summary).toBe("Intake 101");

    locationSearch = "?intakeId=102";
    await act(async () => { renderer.update(element); });

    expect(intakeLoader).toHaveBeenLastCalledWith(102);
    expect(renderer.root.findByType(TicketRequestFields).props.values.summary).toBe("Intake 102");
  });

  it("renders a retryable PageState when intake loading fails", async () => {
    locationSearch = "?intakeId=999";
    const intakeLoader = jest.fn().mockRejectedValue(new Error("Lỗi kết nối"));
    const renderer = await renderRoute({ intakeLoader });

    const pageState = renderer.root.findByType(PageState);
    expect(pageState.props.kind).toBe("error");
    expect(pageState.props.message).toBe("Lỗi kết nối");
    expect(pageState.props.action.label).toBe("Thử lại");
  });

  it("rejects an invalid intakeId instead of remaining in loading state", async () => {
    locationSearch = "?intakeId=abc";
    const renderer = await renderRoute({ intakeLoader: jest.fn() });

    const pageState = renderer.root.findByType(PageState);
    expect(pageState.props.kind).toBe("error");
    expect(pageState.props.message).toContain("không hợp lệ");
  });

  it("does not create a duplicate ticket when intake linking is retried", async () => {
    locationSearch = "?intakeId=123";
    const createTicket = jest.fn().mockResolvedValue(createdTicket);
    const onIntakeConverted = jest.fn()
      .mockRejectedValueOnce(new Error("SharePoint Error"))
      .mockResolvedValueOnce(undefined);
    const renderer = await renderRoute({
      dataSource: { createTicket },
      intakeLoader: jest.fn().mockResolvedValue({ ...intakeContext(123), initialValues: formValues }),
      createdTicketLoader: jest.fn().mockResolvedValue(createdTicket),
      onIntakeConverted,
    });
    const page = renderer.root.findByType(TicketCreatePage);

    await act(async () => {
      const ticket = await page.props.dataSource.createTicket(formValues);
      await expect(page.props.onCreated(ticket)).rejects.toThrow("đã được tạo");
    });
    await act(async () => {
      const ticket = await page.props.dataSource.createTicket(formValues);
      await page.props.onCreated(ticket);
    });

    expect(createTicket).toHaveBeenCalledTimes(1);
    expect(onIntakeConverted).toHaveBeenCalledTimes(2);
    expect(navigate).toHaveBeenCalledWith("/tickets/8?autoReplyFromIntake=123");
    expect(window.localStorage.length).toBe(0);
  });

  it("recovers and verifies the created ticket after a route remount", async () => {
    locationSearch = "?intakeId=123";
    const firstCreate = jest.fn().mockResolvedValue(createdTicket);
    const firstLink = jest.fn().mockRejectedValue(new Error("SharePoint Error"));
    const sharedProps = {
      intakeLoader: jest.fn().mockResolvedValue({ ...intakeContext(123), initialValues: formValues }),
      createdTicketLoader: jest.fn().mockResolvedValue(createdTicket),
    };
    const firstRenderer = await renderRoute({
      ...sharedProps,
      dataSource: { createTicket: firstCreate },
      onIntakeConverted: firstLink,
    });
    const firstPage = firstRenderer.root.findByType(TicketCreatePage);

    await act(async () => {
      const ticket = await firstPage.props.dataSource.createTicket(formValues);
      await expect(firstPage.props.onCreated(ticket)).rejects.toThrow("đã được tạo");
    });
    firstRenderer.unmount();

    const secondCreate = jest.fn().mockResolvedValue({ ...createdTicket, id: 9 });
    const secondLink = jest.fn().mockResolvedValue(undefined);
    const secondRenderer = await renderRoute({
      ...sharedProps,
      dataSource: { createTicket: secondCreate },
      onIntakeConverted: secondLink,
    });
    const secondPage = secondRenderer.root.findByType(TicketCreatePage);

    await act(async () => {
      const recovered = await secondPage.props.dataSource.createTicket(formValues);
      await secondPage.props.onCreated(recovered);
    });

    expect(sharedProps.createdTicketLoader).toHaveBeenCalledWith(8);
    expect(secondCreate).not.toHaveBeenCalled();
    expect(secondLink).toHaveBeenCalledWith(123, 8);
  });

  it("blocks creation when the pending-ticket recovery record is invalid", async () => {
    locationSearch = "?intakeId=123";
    const hashScope = (value: string): string => {
      let hash = 2166136261;
      for (let index = 0; index < value.length; index += 1) {
        hash ^= value.charCodeAt(index);
        hash = Math.imul(hash, 16777619);
      }
      return (hash >>> 0).toString(16);
    };
    window.localStorage.setItem(`tss:tkt:intake:${hashScope(recoveryScope)}:123:created-ticket`, "{invalid-json");
    const createTicket = jest.fn();
    const renderer = await renderRoute({
      dataSource: { createTicket },
      intakeLoader: jest.fn().mockResolvedValue({ ...intakeContext(123), initialValues: formValues }),
      createdTicketLoader: jest.fn(),
    });

    const pageState = renderer.root.findByType(PageState);
    expect(pageState.props.kind).toBe("error");
    expect(pageState.props.message).toContain("không hợp lệ");
    expect(renderer.root.findAllByType(TicketCreatePage)).toHaveLength(0);
    expect(createTicket).not.toHaveBeenCalled();
  });
});
