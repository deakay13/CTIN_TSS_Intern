/** @jest-environment jsdom */

import * as React from "react";
import * as ReactDOM from "react-dom";
import { act } from "react-dom/test-utils";
import { VariableChipBar } from "@core/ui/VariableChipBar/VariableChipBar";

describe("VariableChipBar", () => {
  let host: HTMLDivElement;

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

  it("renders chip buttons and handles selection", () => {
    const onSelect = jest.fn();

    act(() => {
      ReactDOM.render(
        <VariableChipBar
          chips={["TicketNumber", "Status"]}
          targetLabel="Tiêu đề email"
          onSelect={onSelect}
        />,
        host,
      );
    });

    const buttons = host.querySelectorAll<HTMLButtonElement>("button");
    expect(buttons).toHaveLength(2);
    expect(buttons[0].getAttribute("aria-label")).toBe("Chèn biến {{TicketNumber}} vào Tiêu đề email");
    expect(buttons[0].textContent).toContain("{{TicketNumber}}");

    act(() => {
      buttons[0].click();
    });

    expect(onSelect).toHaveBeenCalledWith("TicketNumber");
  });

  it("disables all chips when disabled prop is true", () => {
    const onSelect = jest.fn();

    act(() => {
      ReactDOM.render(
        <VariableChipBar
          chips={["TicketNumber"]}
          disabled
          onSelect={onSelect}
        />,
        host,
      );
    });

    const button = host.querySelector<HTMLButtonElement>("button");
    expect(button?.disabled).toBe(true);
    act(() => {
      button?.click();
    });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("returns null when chips list is empty", () => {
    act(() => {
      ReactDOM.render(
        <VariableChipBar
          chips={[]}
          onSelect={jest.fn()}
        />,
        host,
      );
    });

    expect(host.children).toHaveLength(0);
  });
});
