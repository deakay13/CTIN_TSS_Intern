import * as React from "react";
import { act, create } from "react-test-renderer";
import { Dropdown, ResponsiveMode, setResponsiveMode } from "@fluentui/react";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { TicketSamplePicker } from "@features/dynamicForms/components/TicketSamplePicker";
import type {
  IFrmTicketSample,
  ITicketSampleQueryPort,
} from "@features/dynamicForms/contracts/ITicketSampleQueryPort";

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
  setResponsiveMode(ResponsiveMode.large);
  (global as unknown as { window: Window }).window = {
    setTimeout,
    clearTimeout,
  } as unknown as Window;
});

describe("TicketSamplePicker", () => {
  it("loads Ticket detail before returning preview variables", async () => {
    const queueItem: IFrmTicketSample = {
      id: 12,
      ticketCode: "TSS-12",
      subject: "Queue item",
      statusKey: "Resolved",
    };
    const detail: IFrmTicketSample = {
      ...queueItem,
      description: "Mô tả lỗi",
      rootCause: "Nguyên nhân",
      resolution: "Giải pháp",
      assigneeName: "Nguyễn Văn Kỹ Sư",
    };
    const query: ITicketSampleQueryPort = {
      listSamples: jest.fn(async () => [queueItem]),
      getSample: jest.fn(async () => detail),
    };
    const onChange = jest.fn();
    let renderer: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(React.createElement(TicketSamplePicker, {
        query,
        onChange,
        autoSelectFirst: false,
      }));
    });
    const picker = renderer!.root.findAllByType(Dropdown)
      .find((field) => field.props.label === "Phiếu yêu cầu thực tế dùng để xem trước")!;

    await act(async () => {
      picker.props.onChange(undefined, { key: "12" });
    });

    expect(query.getSample).toHaveBeenCalledWith(12);
    expect(onChange).toHaveBeenCalledWith(detail);
    renderer!.unmount();
  });
});
