/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create } from "react-test-renderer";

import { TicketRequesterEmailField } from "@features/tickets/components/TicketForm/TicketRequesterEmailField";

jest.mock("@fluentui/react", () => {
  const ReactRenderer = require("react");
  return {
    Callout: (props: any) => ReactRenderer.createElement("fluent-callout", props, props.children),
    DirectionalHint: {
      bottomLeftEdge: 0,
    },
  };
});

describe("TicketRequesterEmailField", () => {
  const options = [
    { email: "user1@customer.com", label: "Customer User 1" },
    { email: "user2@customer.com", label: "Customer User 2" },
  ];

  it("renders with box-sizing border-box to prevent container overflow", () => {
    const onChange = jest.fn();
    const renderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "",
        options,
        onChange,
      })
    );

    // Find the dropdown control container div
    const divs = renderer.root.findAllByType("div");
    const dropdownControl = divs.find(
      (d) => typeof d.props.className === "string" && d.props.className.includes("dropdownControl")
    );

    expect(dropdownControl).toBeDefined();
    expect(dropdownControl?.props.style).toEqual(
      expect.objectContaining({
        boxSizing: "border-box",
        minWidth: 0,
      })
    );

    // Also verify the outer dropdownField container
    const dropdownField = divs.find(
      (d) => typeof d.props.className === "string" && d.props.className.includes("dropdownField")
    );
    expect(dropdownField).toBeDefined();
    expect(dropdownField?.props.style).toEqual(
      expect.objectContaining({
        boxSizing: "border-box",
        width: "100%",
        minWidth: 0,
      })
    );
  });

  it("handles text input change and calls onChange", () => {
    const onChange = jest.fn();
    const renderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "test",
        options,
        onChange,
      })
    );

    const input = renderer.root.findByType("input");
    expect(input.props.value).toBe("test");

    act(() => {
      input.props.onChange({ target: { value: "new@example.com" } });
    });

    expect(onChange).toHaveBeenCalledWith("new@example.com");
  });

  it("renders empty state with centered icon and message when options are empty", () => {
    const onChange = jest.fn();
    const renderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "",
        options: [],
        onChange,
      }),
      {
        createNodeMock: (element) => {
          if (element.type === "div") {
            return { clientWidth: 320 };
          }
          return null;
        },
      }
    );

    const input = renderer.root.findByType("input");
    act(() => {
      input.props.onFocus();
    });

    const callout = renderer.root.findByType("fluent-callout");
    expect(callout).toBeDefined();

    // Verify listbox has overflowX: hidden, display: flex, and boxSizing: border-box
    const listbox = renderer.root.findByProps({ role: "listbox" });
    expect(listbox.props.style).toEqual(
      expect.objectContaining({
        overflowX: "hidden",
        display: "flex",
        flexDirection: "column",
        boxSizing: "border-box",
      })
    );

    // Verify empty state container has status role and centered layout
    const statusContainer = renderer.root.findByProps({ role: "status" });
    expect(statusContainer.props.style).toEqual(
      expect.objectContaining({
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
      })
    );

    // Verify empty icon and message
    const icon = statusContainer.findByProps({ "aria-hidden": "true" });
    expect(icon.props.iconName).toBe("MailAlert");

    const message = statusContainer.findByType("span");
    expect(message.props.children).toBe("Chưa có gợi ý Email nào");
  });

  it("renders search empty state with SearchData icon when filter matches nothing", () => {
    const onChange = jest.fn();
    const renderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "notfound@example.com",
        options,
        onChange,
      }),
      {
        createNodeMock: (element) => {
          if (element.type === "div") {
            return { clientWidth: 320 };
          }
          return null;
        },
      }
    );

    const input = renderer.root.findByType("input");
    act(() => {
      input.props.onFocus();
    });

    const statusContainer = renderer.root.findByProps({ role: "status" });
    const icon = statusContainer.findByProps({ "aria-hidden": "true" });
    expect(icon.props.iconName).toBe("SearchData");

    const message = statusContainer.findByType("span");
    expect(message.props.children).toBe("Không tìm thấy gợi ý phù hợp");
  });

  it("renders Thêm gợi ý Email mới button in top header when options are empty and onAddEmailSuggestion is provided", () => {
    const onChange = jest.fn();
    const onAddEmailSuggestion = jest.fn();
    const renderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "",
        options: [],
        onChange,
        onAddEmailSuggestion,
      }),
      {
        createNodeMock: (element) => {
          if (element.type === "div") return { clientWidth: 320 };
          return null;
        },
      }
    );

    const input = renderer.root.findByType("input");
    act(() => {
      input.props.onFocus();
    });

    const buttons = renderer.root.findAllByType("button");
    const addBtn = buttons.find((btn) => {
      const children = Array.isArray(btn.props.children) ? btn.props.children : [btn.props.children];
      return children.some((c: any) => typeof c === "string" && c.includes("Thêm gợi ý Email mới"));
    });
    expect(addBtn).toBeDefined();

    act(() => {
      addBtn?.props.onClick();
    });
    expect(onAddEmailSuggestion).toHaveBeenCalled();
  });

  it("renders Thêm gợi ý Email mới button in top header when options exist and onAddEmailSuggestion is provided", () => {
    const onChange = jest.fn();
    const onAddEmailSuggestion = jest.fn();
    const renderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "",
        options,
        onChange,
        onAddEmailSuggestion,
      }),
      {
        createNodeMock: (element) => {
          if (element.type === "div") return { clientWidth: 320 };
          return null;
        },
      }
    );

    const input = renderer.root.findByType("input");
    act(() => {
      input.props.onFocus();
    });

    const buttons = renderer.root.findAllByType("button");
    const topAddBtn = buttons.find((btn) => {
      const children = Array.isArray(btn.props.children) ? btn.props.children : [btn.props.children];
      return children.some((c: any) => typeof c === "string" && c.includes("Thêm gợi ý Email mới"));
    });
    expect(topAddBtn).toBeDefined();

    act(() => {
      topAddBtn?.props.onClick();
    });
    expect(onAddEmailSuggestion).toHaveBeenCalled();
  });

  it("passes option.email and selectedOption object when an option is clicked", () => {
    const onChange = jest.fn();
    const renderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "",
        options,
        onChange,
      }),
      {
        createNodeMock: (element) => {
          if (element.type === "div") return { clientWidth: 320 };
          return null;
        },
      }
    );

    const input = renderer.root.findByType("input");
    act(() => {
      input.props.onFocus();
    });

    const optionButtons = renderer.root.findAllByType("button").filter((b) => b.props.role === "option");
    expect(optionButtons.length).toBe(2);

    act(() => {
      optionButtons[0].props.onClick();
    });

    expect(onChange).toHaveBeenCalledWith(
      "user1@customer.com",
      { email: "user1@customer.com", label: "Customer User 1" },
    );
  });

  it("renders clear button when value is non-empty, and clicking it clears value", () => {
    const onChange = jest.fn();
    const renderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "someone@example.com",
        options,
        onChange,
      })
    );

    const clearButton = renderer.root.findAllByType("button").find(
      (b) => b.props["aria-label"] === "Xóa email người yêu cầu",
    );
    expect(clearButton).toBeDefined();

    act(() => {
      clearButton?.props.onClick({ stopPropagation: jest.fn() });
    });

    expect(onChange).toHaveBeenCalledWith("");
  });

  it("does not render clear button when value is empty or field is disabled", () => {
    const onChange = jest.fn();
    const emptyRenderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "",
        options,
        onChange,
      })
    );
    expect(
      emptyRenderer.root.findAllByType("button").find(
        (b) => b.props["aria-label"] === "Xóa email người yêu cầu",
      ),
    ).toBeUndefined();

    const disabledRenderer = create(
      React.createElement(TicketRequesterEmailField, {
        value: "someone@example.com",
        options,
        disabled: true,
        onChange,
      })
    );
    expect(
      disabledRenderer.root.findAllByType("button").find(
        (b) => b.props["aria-label"] === "Xóa email người yêu cầu",
      ),
    ).toBeUndefined();
  });
});

