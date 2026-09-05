/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";
import { Dropdown, TextField } from "@fluentui/react";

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
});
