/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";
import { Dropdown, MessageBar, TextField } from "@fluentui/react";

import { VendorCommunicationProfileDrawer } from "@features/ticketCommunication/components/VendorCommunicationProfileDrawer";

describe("VendorCommunicationProfileDrawer", () => {
  it("allows selecting only an approved sender mailbox", () => {
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(<VendorCommunicationProfileDrawer
        open
        approvedMailboxes={[{ address: "noc@ctin.vn", label: "NOC mailbox" }]}
        saving={false}
        onDismiss={jest.fn()}
        onSave={jest.fn()}
      />);
    });

    const mailbox = renderer.root.findAllByType(Dropdown).find((item) => item.props.label === "Mailbox gửi CTIN");
    expect(mailbox?.props.options).toEqual([{ key: "noc@ctin.vn", text: "NOC mailbox" }]);
    expect(renderer.root.findAllByType(TextField).some((item) => item.props.label === "Mailbox gửi CTIN")).toBe(false);
  });

  it("translates scope choices to pure Vietnamese labels while preserving stored keys", () => {
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(<VendorCommunicationProfileDrawer
        open
        approvedMailboxes={[{ address: "noc@ctin.vn", label: "NOC mailbox" }]}
        saving={false}
        onDismiss={jest.fn()}
        onSave={jest.fn()}
      />);
    });

    const scopeDropdown = renderer.root.findAllByType(Dropdown).find((item) => item.props.label === "Loại phạm vi");
    expect(scopeDropdown?.props.options).toEqual([
      { key: "Global", text: "Toàn cục" },
      { key: "Region", text: "Khu vực" },
      { key: "Project", text: "Dự án" },
      { key: "Service", text: "Dịch vụ" },
    ]);
  });

  it("renders pure Vietnamese field label Mã hãng instead of Vendor ID", () => {
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(<VendorCommunicationProfileDrawer
        open
        approvedMailboxes={[{ address: "noc@ctin.vn", label: "NOC mailbox" }]}
        saving={false}
        onDismiss={jest.fn()}
        onSave={jest.fn()}
      />);
    });

    const vendorIdField = renderer.root.findAllByType(TextField).find((item) => item.props.label === "Mã hãng");
    expect(vendorIdField).toBeDefined();
    expect(renderer.root.findAllByType(TextField).some((item) => item.props.label === "Vendor ID")).toBe(false);
  });

  it("displays honest readiness reasons and warning when no mailboxes are approved", () => {
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(<VendorCommunicationProfileDrawer
        open
        approvedMailboxes={[]}
        saving={false}
        readiness={{ ready: false, reasons: ["Mailbox listener chưa kích hoạt."] }}
        onDismiss={jest.fn()}
        onSave={jest.fn()}
      />);
    });

    const messages = renderer.root.findAllByType(MessageBar).map((bar) =>
      React.Children.toArray(bar.props.children).join("")
    );
    expect(messages).toContain("Chưa có mailbox được phê duyệt và xác minh.");
    expect(messages).toContain("Cấu hình chưa sẵn sàng kích hoạt: Mailbox listener chưa kích hoạt.");
  });
});
