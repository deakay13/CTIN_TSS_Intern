/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";

import type { ITicket } from "@features/tickets/models/ITicket";
import { DetailPage } from "@features/tickets/pages/detailPage/DetailPage";
import { TicketDetailRoutePage } from "@features/tickets/pages/detailPage/TicketDetailRoutePage";
import { TicketDetailSummary } from "@features/tickets/components/TicketDetailSummary/TicketDetailSummary";
import { useTicketDetailVM } from "@features/tickets/viewmodels/useTicketDetailVM";

jest.mock("@features/tickets/viewmodels/useTicketDetailVM");
jest.mock("@features/tickets/components/TicketTimeline/TicketTimeline", () => ({
  TicketTimeline: () => null,
}));

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: ({ iconName }: { iconName?: string }) => <span data-icon={iconName} />,
}));

const mockNavigate = jest.fn();
const mockParams: { ticketId?: string } = { ticketId: "61" };

jest.mock("react-router-dom", () => {
  const actual = jest.requireActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => mockParams,
  };
});

const ticket: ITicket = {
  id: 61,
  ticketNumber: "TSS-202609-0061",
  source: "Email",
  status: "InProgress" as any,
  summary: "RMA-CHECK-20260918-03",
  requesterEmail: "khachhang@example.com",
};

describe("DetailPage & TicketDetailSummary - BackButton in White Card Header", () => {
  const defaultMatchMedia = window.matchMedia;

  beforeEach(() => {
    jest.clearAllMocks();
    (useTicketDetailVM as jest.Mock).mockReturnValue({
      isLoading: false,
      isRunningCommand: false,
      ticket,
      events: [],
      capabilities: {},
      reload: jest.fn(),
      runCommand: jest.fn((command: () => Promise<void>) => command()),
    });
  });

  afterEach(() => {
    window.matchMedia = defaultMatchMedia;
  });

  const setViewportWidth = (width: number): void => {
    window.matchMedia = ((query: string) => {
      const maxWidth = Number(query.match(/max-width:\s*(\d+)px/)?.[1]);
      return {
        matches: Number.isFinite(maxWidth) && width <= maxWidth,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(() => false),
      };
    }) as typeof window.matchMedia;
  };

  it("renders BackButton inside TicketDetailSummary header and fires onBack callback when clicked", () => {
    const handleBack = jest.fn();
    const renderer = create(
      <MemoryRouter>
        <DetailPage
          ticketId={61}
          dataSource={{} as never}
          onBack={handleBack}
        />
      </MemoryRouter>,
    );

    const button = renderer.root.findByProps({ "aria-label": "Quay lại danh sách" });
    expect(button).toBeDefined();

    act(() => {
      button.props.onClick();
    });

    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it("does not render BackButton inside TicketDetailSummary when onBack is not provided", () => {
    const renderer = create(
      <MemoryRouter>
        <DetailPage
          ticketId={61}
          dataSource={{} as never}
        />
      </MemoryRouter>,
    );

    expect(() => renderer.root.findByProps({ "aria-label": "Quay lại danh sách" })).toThrow();
  });

  it("renders standalone TicketDetailSummary with BackButton in navigationRow", () => {
    const handleBack = jest.fn();
    const renderer = create(
      <TicketDetailSummary
        ticket={ticket}
        onBack={handleBack}
      />
    );

    const button = renderer.root.findByProps({ "aria-label": "Quay lại danh sách" });
    expect(button).toBeDefined();

    act(() => {
      button.props.onClick();
    });

    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it("keeps the inline back button as a mobile fallback without workflow actions", () => {
    setViewportWidth(375);
    const handleBack = jest.fn();
    const renderer = create(
      <TicketDetailSummary
        ticket={ticket}
        onBack={handleBack}
      />
    );

    const button = renderer.root.findByProps({ "aria-label": "Quay lại danh sách" });

    act(() => {
      button.props.onClick();
    });

    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it("hides the inline back button on mobile when workflow actions own the floating menu", () => {
    setViewportWidth(375);
    const renderer = create(
      <TicketDetailSummary
        actions={<button data-testid="workflow-actions">Tùy chỉnh thao tác</button>}
        onBack={jest.fn()}
        ticket={ticket}
      />,
    );

    expect(() => renderer.root.findByProps({ "aria-label": "Quay lại danh sách" })).toThrow();
    expect(renderer.root.findByProps({ "data-testid": "workflow-actions" })).toBeDefined();
  });

  it("renders workflow actions in the navigation row beside the back button", () => {
    const renderer = create(
      <TicketDetailSummary
        actions={<button data-testid="workflow-actions">Thêm thao tác</button>}
        onBack={jest.fn()}
        ticket={ticket}
      />,
    );

    const backButton = renderer.root.findByProps({ "aria-label": "Quay lại danh sách" });
    const actionButton = renderer.root.findByProps({ "data-testid": "workflow-actions" });

    expect(actionButton.parent?.parent).toBe(backButton.parent);
  });
});

describe("TicketDetailRoutePage - Navigation fallback logic", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams.ticketId = "61";
    (useTicketDetailVM as jest.Mock).mockReturnValue({
      isLoading: false,
      isRunningCommand: false,
      ticket,
      events: [],
      capabilities: {},
      reload: jest.fn(),
      runCommand: jest.fn((command: () => Promise<void>) => command()),
    });
  });

  it("calls custom onBack if provided to RoutePage", () => {
    const customOnBack = jest.fn();
    const renderer = create(
      <MemoryRouter>
        <TicketDetailRoutePage
          dataSource={{} as never}
          onBack={customOnBack}
        />
      </MemoryRouter>,
    );

    const button = renderer.root.findByProps({ "aria-label": "Quay lại danh sách" });

    act(() => {
      button.props.onClick();
    });

    expect(customOnBack).toHaveBeenCalledTimes(1);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("navigates back (-1) when browser history index is greater than 0", () => {
    Object.defineProperty(window, "history", {
      writable: true,
      value: {
        state: { idx: 2 },
      },
    });

    const renderer = create(
      <MemoryRouter>
        <TicketDetailRoutePage
          dataSource={{} as never}
        />
      </MemoryRouter>,
    );

    const button = renderer.root.findByProps({ "aria-label": "Quay lại danh sách" });

    act(() => {
      button.props.onClick();
    });

    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it("falls back to /tickets when browser history index is 0 or undefined", () => {
    Object.defineProperty(window, "history", {
      writable: true,
      value: {
        state: { idx: 0 },
      },
    });

    const renderer = create(
      <MemoryRouter>
        <TicketDetailRoutePage
          dataSource={{} as never}
        />
      </MemoryRouter>,
    );

    const button = renderer.root.findByProps({ "aria-label": "Quay lại danh sách" });

    act(() => {
      button.props.onClick();
    });

    expect(mockNavigate).toHaveBeenCalledWith("/tickets");
  });
});
