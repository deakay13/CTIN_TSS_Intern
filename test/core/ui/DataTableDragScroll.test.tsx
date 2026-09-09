/** @jest-environment jsdom */

import * as React from "react";
import * as ReactDOM from "react-dom";
import { act } from "react-dom/test-utils";

import DataTable, { Column } from "@core/ui/table/DataTable";

jest.mock("@fluentui/react", () => ({
  Icon: ({ iconName, className, onClick }: any) => (
    <span
      data-testid={`icon-${iconName}`}
      data-icon-name={iconName}
      className={className}
      onClick={onClick}
    />
  ),
}));

jest.mock("@core", () => ({
  ListEmptyState: ({ title, description }: any) => (
    <div data-testid="empty-state">
      <span>{title}</span>
      <span>{description}</span>
    </div>
  ),
}));

jest.mock("@core/ui/pagination", () => ({
  PaginationControls: () => <div data-testid="pagination-controls" />,
}));

interface TestRow {
  id: string;
  name: string;
  department: string;
}

interface PointerEventOptions {
  clientX?: number;
  clientY?: number;
  button?: number;
  buttons?: number;
  pointerType?: string;
  pointerId?: number;
}

function createPointerEvent(type: string, options: PointerEventOptions = {}): PointerEvent {
  const defaultButtons =
    options.buttons !== undefined
      ? options.buttons
      : type === "pointerup" || type === "pointercancel" || type === "pointerleave"
      ? 0
      : 1;

  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: options.clientX ?? 0,
    clientY: options.clientY ?? 0,
    button: options.button ?? 0,
    buttons: defaultButtons,
  });

  Object.defineProperties(event, {
    pointerId: { value: options.pointerId ?? 1, configurable: true },
    pointerType: { value: options.pointerType ?? "mouse", configurable: true },
  });

  return event as unknown as PointerEvent;
}

function createClickEvent(options: { detail?: number; clientX?: number; clientY?: number } = {}): MouseEvent {
  return new MouseEvent("click", {
    bubbles: true,
    cancelable: true,
    detail: options.detail ?? 1,
    clientX: options.clientX ?? 0,
    clientY: options.clientY ?? 0,
    button: 0,
    buttons: 0,
  });
}

function stubWrapperGeometry(
  wrapper: HTMLDivElement,
  options: {
    scrollWidth?: number;
    clientWidth?: number;
    initialScrollLeft?: number;
  } = {},
) {
  const scrollWidth = options.scrollWidth ?? 1800;
  const clientWidth = options.clientWidth ?? 1000;
  let currentScrollLeft = options.initialScrollLeft ?? 0;

  Object.defineProperty(wrapper, "scrollWidth", {
    configurable: true,
    get: () => scrollWidth,
  });

  Object.defineProperty(wrapper, "clientWidth", {
    configurable: true,
    get: () => clientWidth,
  });

  Object.defineProperty(wrapper, "scrollLeft", {
    configurable: true,
    get: () => currentScrollLeft,
    set: (val: number) => {
      currentScrollLeft = val;
    },
  });

  wrapper.setPointerCapture = jest.fn();
  wrapper.releasePointerCapture = jest.fn();
  wrapper.hasPointerCapture = jest.fn().mockReturnValue(true);
}

describe("DataTable horizontal drag-to-scroll regression", () => {
  let host: HTMLDivElement;

  const testItems: TestRow[] = [
    { id: "1", name: "Nguyễn Văn A", department: "Kỹ thuật" },
    { id: "2", name: "Trần Thị B", department: "Quản trị" },
  ];

  const testColumns: Column<TestRow>[] = [
    {
      id: "name",
      title: "Họ và tên",
      width: "250px",
      render: (item) => <span data-testid={`name-${item.id}`}>{item.name}</span>,
    },
    {
      id: "department",
      title: "Phòng ban",
      width: "250px",
      render: (item) => <span>{item.department}</span>,
    },
  ];

  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
  });

  afterEach(() => {
    act(() => {
      ReactDOM.unmountComponentAtNode(host);
    });
    host.remove();
    document.body.innerHTML = "";
  });

  it("moves table horizontally after exceeding threshold and restores inline styles on pointerup", () => {
    act(() => {
      ReactDOM.render(<DataTable items={testItems} columns={testColumns} />, host);
    });

    const wrapper = host.querySelector("div") as HTMLDivElement;
    stubWrapperGeometry(wrapper, { scrollWidth: 1800, clientWidth: 1000, initialScrollLeft: 0 });

    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 300, clientY: 150, button: 0, buttons: 1 }),
      );
    });

    // Below threshold: drag not started
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 298, clientY: 150, buttons: 1 }),
      );
    });
    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);

    // Threshold exceeded: drag active
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 250, clientY: 150, buttons: 1 }),
      );
    });
    expect(wrapper.setPointerCapture).toHaveBeenCalledWith(1);
    expect(wrapper.scrollLeft).toBe(50);
    expect(wrapper.style.cursor).toBe("grabbing");
    expect(wrapper.style.userSelect).toBe("none");

    // Drag further left
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 200, clientY: 150, buttons: 1 }),
      );
    });
    expect(wrapper.scrollLeft).toBe(100);

    // Drag right
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 240, clientY: 150, buttons: 1 }),
      );
    });
    expect(wrapper.scrollLeft).toBe(60);

    // Pointer up restores styles and releases capture
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerup", { clientX: 240, clientY: 150, buttons: 0 }),
      );
    });
    expect(wrapper.releasePointerCapture).toHaveBeenCalledWith(1);
    expect(wrapper.style.cursor).toBe("");
    expect(wrapper.style.userSelect).toBe("");
  });

  it("preserves normal clicks and triggers onRowClick when movement stays below threshold", () => {
    const onRowClick = jest.fn();

    act(() => {
      ReactDOM.render(
        <DataTable items={testItems} columns={testColumns} onRowClick={onRowClick} />,
        host,
      );
    });

    const wrapper = host.querySelector("div") as HTMLDivElement;
    stubWrapperGeometry(wrapper, { scrollWidth: 1800, clientWidth: 1000 });

    const firstCell = host.querySelector("tbody td") as HTMLElement;

    act(() => {
      firstCell.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 100, clientY: 100, button: 0, buttons: 1 }),
      );
      firstCell.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 102, clientY: 101, buttons: 1 }),
      );
      firstCell.dispatchEvent(
        createPointerEvent("pointerup", { clientX: 102, clientY: 101, buttons: 0 }),
      );
      firstCell.dispatchEvent(createClickEvent({ detail: 1, clientX: 102, clientY: 101 }));
    });

    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(onRowClick).toHaveBeenCalledTimes(1);
    expect(onRowClick).toHaveBeenCalledWith(testItems[0]);
  });

  it("suppresses the subsequent post-drag mouse click so onRowClick does not run", () => {
    const onRowClick = jest.fn();

    act(() => {
      ReactDOM.render(
        <DataTable items={testItems} columns={testColumns} onRowClick={onRowClick} />,
        host,
      );
    });

    const wrapper = host.querySelector("div") as HTMLDivElement;
    stubWrapperGeometry(wrapper, { scrollWidth: 1800, clientWidth: 1000 });

    const firstCell = host.querySelector("tbody td") as HTMLElement;

    act(() => {
      firstCell.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 300, clientY: 100, button: 0, buttons: 1 }),
      );
      firstCell.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 200, clientY: 100, buttons: 1 }),
      );
    });
    expect(wrapper.scrollLeft).toBe(100);

    act(() => {
      firstCell.dispatchEvent(
        createPointerEvent("pointerup", { clientX: 200, clientY: 100, buttons: 0 }),
      );
      firstCell.dispatchEvent(createClickEvent({ detail: 1, clientX: 200, clientY: 100 }));
    });

    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("does not suppress keyboard activation (detail=0) immediately after drag, and does not block a fresh click if old click was absent", () => {
    const onRowClick = jest.fn();

    act(() => {
      ReactDOM.render(
        <DataTable items={testItems} columns={testColumns} onRowClick={onRowClick} />,
        host,
      );
    });

    const wrapper = host.querySelector("div") as HTMLDivElement;
    stubWrapperGeometry(wrapper, { scrollWidth: 1800, clientWidth: 1000 });

    const firstCell = host.querySelector("tbody td") as HTMLElement;

    // 1. Drag and finish
    act(() => {
      firstCell.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 300, clientY: 100, button: 0, buttons: 1 }),
      );
      firstCell.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 200, clientY: 100, buttons: 1 }),
      );
      firstCell.dispatchEvent(
        createPointerEvent("pointerup", { clientX: 200, clientY: 100, buttons: 0 }),
      );
    });

    // Keyboard activation (detail = 0) right after drag must NOT be suppressed
    act(() => {
      firstCell.dispatchEvent(createClickEvent({ detail: 0 }));
    });
    expect(onRowClick).toHaveBeenCalledTimes(1);
    expect(onRowClick).toHaveBeenCalledWith(testItems[0]);

    // 2. Drag again, finish, with no click emitted by browser
    act(() => {
      firstCell.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 300, clientY: 100, button: 0, buttons: 1 }),
      );
      firstCell.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 200, clientY: 100, buttons: 1 }),
      );
      firstCell.dispatchEvent(
        createPointerEvent("pointerup", { clientX: 200, clientY: 100, buttons: 0 }),
      );
    });

    // Fresh pointerdown + click later must work normally (not blocked by stale suppression)
    act(() => {
      firstCell.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 150, clientY: 100, button: 0, buttons: 1 }),
      );
      firstCell.dispatchEvent(
        createPointerEvent("pointerup", { clientX: 150, clientY: 100, buttons: 0 }),
      );
      firstCell.dispatchEvent(createClickEvent({ detail: 1, clientX: 150, clientY: 100 }));
    });
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });

  it("cancels pending gesture on pointerleave before capture, and unpressed return does not scroll", () => {
    act(() => {
      ReactDOM.render(<DataTable items={testItems} columns={testColumns} />, host);
    });

    const wrapper = host.querySelector("div") as HTMLDivElement;
    stubWrapperGeometry(wrapper, { scrollWidth: 1800, clientWidth: 1000 });

    // Press down below threshold
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 200, clientY: 100, button: 0, buttons: 1 }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 202, clientY: 100, buttons: 1 }),
      );
    });

    // Pointer leaves wrapper before capture
    act(() => {
      wrapper.dispatchEvent(createPointerEvent("pointerleave", { clientX: 203, clientY: 100, buttons: 0 }));
    });

    // Returns into wrapper with no button held (buttons = 0)
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 100, clientY: 100, buttons: 0 }),
      );
    });

    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);
  });

  it("does not hijack nested buttons or links, and preserves their click handling", () => {
    const onRowClick = jest.fn();
    const onButtonClick = jest.fn();
    const onLinkClick = jest.fn();

    const interactiveColumns: Column<TestRow>[] = [
      ...testColumns,
      {
        id: "actions",
        title: "Thao tác",
        width: "250px",
        render: (item) => (
          <div>
            <button
              type="button"
              data-testid={`btn-${item.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onButtonClick(item);
              }}
            >
              Chỉnh sửa
            </button>
            <a
              href={`/details/${item.id}`}
              data-testid={`link-${item.id}`}
              onClick={(e) => {
                e.stopPropagation();
                onLinkClick(item);
              }}
            >
              Xem link
            </a>
          </div>
        ),
      },
    ];

    act(() => {
      ReactDOM.render(
        <DataTable items={testItems} columns={interactiveColumns} onRowClick={onRowClick} />,
        host,
      );
    });

    const wrapper = host.querySelector("div") as HTMLDivElement;
    stubWrapperGeometry(wrapper, { scrollWidth: 1800, clientWidth: 1000 });

    const button = host.querySelector('[data-testid="btn-1"]') as HTMLButtonElement;
    const link = host.querySelector('[data-testid="link-1"]') as HTMLAnchorElement;

    // 1. Button interaction does not start drag
    act(() => {
      button.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 200, clientY: 100, button: 0, buttons: 1 }),
      );
      button.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 150, clientY: 100, buttons: 1 }),
      );
    });
    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);

    act(() => {
      button.click();
    });
    expect(onButtonClick).toHaveBeenCalledTimes(1);
    expect(onButtonClick).toHaveBeenCalledWith(testItems[0]);
    expect(onRowClick).not.toHaveBeenCalled();

    // 2. Link interaction does not start drag
    act(() => {
      link.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 220, clientY: 100, button: 0, buttons: 1 }),
      );
      link.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 170, clientY: 100, buttons: 1 }),
      );
    });
    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);

    act(() => {
      link.click();
    });
    expect(onLinkClick).toHaveBeenCalledTimes(1);
    expect(onLinkClick).toHaveBeenCalledWith(testItems[0]);
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("ignores touch, pen, right click, middle click, vertical gestures, and non-overflow tables", () => {
    act(() => {
      ReactDOM.render(<DataTable items={testItems} columns={testColumns} />, host);
    });

    const wrapper = host.querySelector("div") as HTMLDivElement;

    // 1. Non-overflow
    stubWrapperGeometry(wrapper, { scrollWidth: 1000, clientWidth: 1000 });
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 200, clientY: 100, button: 0, buttons: 1 }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 100, clientY: 100, buttons: 1 }),
      );
    });
    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);

    // Overflow for remaining checks
    stubWrapperGeometry(wrapper, { scrollWidth: 1800, clientWidth: 1000 });

    // 2. Touch pointer
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", {
          clientX: 200,
          clientY: 100,
          button: 0,
          buttons: 1,
          pointerType: "touch",
        }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", {
          clientX: 100,
          clientY: 100,
          buttons: 1,
          pointerType: "touch",
        }),
      );
    });
    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);

    // 3. Pen pointer
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", {
          clientX: 200,
          clientY: 100,
          button: 0,
          buttons: 1,
          pointerType: "pen",
        }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", {
          clientX: 100,
          clientY: 100,
          buttons: 1,
          pointerType: "pen",
        }),
      );
    });
    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);

    // 4. Right click (button = 2)
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 200, clientY: 100, button: 2, buttons: 2 }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 100, clientY: 100, buttons: 2 }),
      );
    });
    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);

    // 5. Middle click (button = 1)
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 200, clientY: 100, button: 1, buttons: 4 }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 100, clientY: 100, buttons: 4 }),
      );
    });
    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);

    // 6. Primarily vertical gesture (dy = 40 > dx = 6)
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 200, clientY: 100, button: 0, buttons: 1 }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 206, clientY: 140, buttons: 1 }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 150, clientY: 140, buttons: 1 }),
      );
    });
    expect(wrapper.setPointerCapture).not.toHaveBeenCalled();
    expect(wrapper.scrollLeft).toBe(0);
  });

  it("restores original nonempty inline styles on pointercancel and lostpointercapture", () => {
    act(() => {
      ReactDOM.render(<DataTable items={testItems} columns={testColumns} />, host);
    });

    const wrapper = host.querySelector("div") as HTMLDivElement;
    stubWrapperGeometry(wrapper, { scrollWidth: 1800, clientWidth: 1000 });

    // Set initial non-empty styles to verify exact restoration
    wrapper.style.cursor = "crosshair";
    wrapper.style.userSelect = "text";

    // 1. Drag then pointercancel
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 300, clientY: 100, button: 0, buttons: 1 }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 200, clientY: 100, buttons: 1 }),
      );
    });
    expect(wrapper.style.cursor).toBe("grabbing");
    expect(wrapper.style.userSelect).toBe("none");

    act(() => {
      wrapper.dispatchEvent(createPointerEvent("pointercancel"));
    });
    expect(wrapper.style.cursor).toBe("crosshair");
    expect(wrapper.style.userSelect).toBe("text");

    // 2. Drag then lostpointercapture
    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 300, clientY: 100, button: 0, buttons: 1 }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 200, clientY: 100, buttons: 1 }),
      );
    });
    expect(wrapper.style.cursor).toBe("grabbing");
    expect(wrapper.style.userSelect).toBe("none");

    act(() => {
      wrapper.dispatchEvent(createPointerEvent("lostpointercapture", { pointerId: 1 }));
    });
    expect(wrapper.style.cursor).toBe("crosshair");
    expect(wrapper.style.userSelect).toBe("text");
  });

  it("supports horizontal drag-to-scroll on grouped tables", () => {
    act(() => {
      ReactDOM.render(
        <DataTable
          items={testItems}
          columns={testColumns}
          groupBy={(item) => item.department}
        />,
        host,
      );
    });

    const wrapper = host.querySelector("div") as HTMLDivElement;
    stubWrapperGeometry(wrapper, { scrollWidth: 1800, clientWidth: 1000 });

    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerdown", { clientX: 400, clientY: 100, button: 0, buttons: 1 }),
      );
      wrapper.dispatchEvent(
        createPointerEvent("pointermove", { clientX: 300, clientY: 100, buttons: 1 }),
      );
    });

    expect(wrapper.scrollLeft).toBe(100);
    expect(wrapper.style.cursor).toBe("grabbing");

    act(() => {
      wrapper.dispatchEvent(
        createPointerEvent("pointerup", { clientX: 300, clientY: 100, buttons: 0 }),
      );
    });

    expect(wrapper.style.cursor).toBe("");
  });
});
