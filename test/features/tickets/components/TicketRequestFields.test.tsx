/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create } from "react-test-renderer";

import { TicketRequestFields } from "@features/tickets/components/TicketForm/TicketRequestFields";

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: (props: any) => require("react").createElement("span", props),
}));

jest.mock("@fluentui/react", () => {
  const ReactRenderer = require("react");
  return {
    Callout: (props: any) => ReactRenderer.createElement("fluent-callout", props, props.children),
    DirectionalHint: {
      bottomLeftEdge: 0,
    },
  };
});

describe("TicketRequestFields - Auto-fill requesterName from email suggestion", () => {
  const emailSuggestions = [
    { email: "user1@customer.com", displayName: "Nguyễn Văn A", customerCode: "KH1" },
    { email: "user2@customer.com", displayName: "Trần Thị B", customerCode: "KH2" },
    { email: "same@customer.com", displayName: "same@customer.com", customerCode: "KH3" },
  ];

  const defaultValues = {
    summary: "Test Summary",
    description: "Test Description",
    requesterName: "",
    requesterEmail: "",
    source: "Email",
  };

  it("auto-fills requesterName when an option is selected from suggestions", () => {
    const onChange = jest.fn();
    const renderer = create(
      <TicketRequestFields
        values={defaultValues}
        errors={{}}
        emailSuggestions={emailSuggestions}
        onChange={onChange}
      />,
      {
        createNodeMock: (element) => {
          if (element.type === "div") return { clientWidth: 320 };
          return null;
        },
      }
    );

    // Focus input to open Callout
    const emailInput = renderer.root.findByProps({ type: "email" });
    act(() => {
      emailInput.props.onFocus();
    });

    const optionButtons = renderer.root.findAllByType("button").filter((b) => b.props.role === "option");
    expect(optionButtons.length).toBe(3);

    // Click option 0: user1@customer.com -> Nguyễn Văn A
    act(() => {
      optionButtons[0].props.onClick();
    });

    expect(onChange).toHaveBeenCalledWith("requesterEmail", "user1@customer.com");
    expect(onChange).toHaveBeenCalledWith("requesterName", "Nguyễn Văn A");
  });

  it("does not overwrite requesterName with email if suggestion label equals email", () => {
    const onChange = jest.fn();
    const renderer = create(
      <TicketRequestFields
        values={defaultValues}
        errors={{}}
        emailSuggestions={emailSuggestions}
        onChange={onChange}
      />,
      {
        createNodeMock: (element) => {
          if (element.type === "div") return { clientWidth: 320 };
          return null;
        },
      }
    );

    const emailInput = renderer.root.findByProps({ type: "email" });
    act(() => {
      emailInput.props.onFocus();
    });

    const optionButtons = renderer.root.findAllByType("button").filter((b) => b.props.role === "option");

    // Click option 2: same@customer.com -> displayName is same@customer.com
    act(() => {
      optionButtons[2].props.onClick();
    });

    expect(onChange).toHaveBeenCalledWith("requesterEmail", "same@customer.com");
    expect(onChange).not.toHaveBeenCalledWith("requesterName", expect.anything());
  });

  it("auto-fills requesterName when user types an exact matching email and requesterName is empty", () => {
    const onChange = jest.fn();
    const renderer = create(
      <TicketRequestFields
        values={defaultValues}
        errors={{}}
        emailSuggestions={emailSuggestions}
        onChange={onChange}
      />
    );

    const emailInput = renderer.root.findByProps({ type: "email" });
    act(() => {
      emailInput.props.onChange({ target: { value: "user2@customer.com" } });
    });

    expect(onChange).toHaveBeenCalledWith("requesterEmail", "user2@customer.com");
    expect(onChange).toHaveBeenCalledWith("requesterName", "Trần Thị B");
  });

  it("does not overwrite requesterName when user types matching email if requesterName is already filled", () => {
    const onChange = jest.fn();
    const renderer = create(
      <TicketRequestFields
        values={{ ...defaultValues, requesterName: "Custom User Name" }}
        errors={{}}
        emailSuggestions={emailSuggestions}
        onChange={onChange}
      />
    );

    const emailInput = renderer.root.findByProps({ type: "email" });
    act(() => {
      emailInput.props.onChange({ target: { value: "user2@customer.com" } });
    });

    expect(onChange).toHaveBeenCalledWith("requesterEmail", "user2@customer.com");
    expect(onChange).not.toHaveBeenCalledWith("requesterName", expect.anything());
  });

  it("clears requesterName when requesterEmail is cleared if requesterName matched previous email suggestion", () => {
    const onChange = jest.fn();
    const renderer = create(
      <TicketRequestFields
        values={{
          ...defaultValues,
          requesterEmail: "user1@customer.com",
          requesterName: "Nguyễn Văn A",
        }}
        errors={{}}
        emailSuggestions={emailSuggestions}
        onChange={onChange}
      />
    );

    const clearButton = renderer.root.findAllByType("button").find(
      (b) => b.props["aria-label"] === "Xóa email người yêu cầu",
    );
    expect(clearButton).toBeDefined();

    act(() => {
      clearButton?.props.onClick({ stopPropagation: jest.fn() });
    });

    expect(onChange).toHaveBeenCalledWith("requesterEmail", "");
    expect(onChange).toHaveBeenCalledWith("requesterName", "");
  });

  it("keeps custom requesterName when requesterEmail is cleared if requesterName was custom", () => {
    const onChange = jest.fn();
    const renderer = create(
      <TicketRequestFields
        values={{
          ...defaultValues,
          requesterEmail: "user1@customer.com",
          requesterName: "Custom Self-typed Name",
        }}
        errors={{}}
        emailSuggestions={emailSuggestions}
        onChange={onChange}
      />
    );

    const clearButton = renderer.root.findAllByType("button").find(
      (b) => b.props["aria-label"] === "Xóa email người yêu cầu",
    );
    expect(clearButton).toBeDefined();

    act(() => {
      clearButton?.props.onClick({ stopPropagation: jest.fn() });
    });

    expect(onChange).toHaveBeenCalledWith("requesterEmail", "");
    expect(onChange).not.toHaveBeenCalledWith("requesterName", expect.anything());
  });
});
