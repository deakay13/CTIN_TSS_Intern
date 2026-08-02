import * as React from "react";
import { act, create } from "react-test-renderer";

import { TicketForm } from "@features/tickets/components/TicketForm/TicketForm";

describe("TicketForm", () => {
  it("shows Vietnamese messages for each invalid input instead of browser-native validation", async () => {
    const onSubmit = jest.fn();
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          requesterEmail: "not-an-email",
          source: "Portal",
          severity: "Medium",
          supportProjectId: undefined,
        },
        supportProjects: [{ id: 10, label: "DV-01 · Khách hàng A" }],
        onSubmit,
      }),
    );

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });

    const messages = renderer.root.findAllByType("li").map((item) => item.children.join(""));
    expect(messages).toContain("Vui lòng nhập tóm tắt yêu cầu.");
    expect(messages).toContain("Email người yêu cầu không đúng định dạng.");
    expect(messages).toContain("Vui lòng chọn dự án hỗ trợ.");
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
