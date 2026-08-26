/** @jest-environment jsdom */

import * as React from "react";
import * as ReactDOM from "react-dom";
import { act } from "react-dom/test-utils";

import SidePanel from "@core/ui/SidePanel/SidePanel";

describe("SidePanel", () => {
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

  it("routes the header close button through onCloseAttempt while blocking", () => {
    const onClose = jest.fn();
    const onCloseAttempt = jest.fn();

    act(() => {
      ReactDOM.render(
        <SidePanel
          isOpen
          isBlocking
          onClose={onClose}
          onCloseAttempt={onCloseAttempt}
          title="Kiểm tra panel"
        >
          Nội dung
        </SidePanel>,
        host,
      );
    });

    const closeButton = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Đóng"]',
    );
    expect(closeButton).not.toBeNull();

    act(() => closeButton!.click());

    expect(onCloseAttempt).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
  });
});
