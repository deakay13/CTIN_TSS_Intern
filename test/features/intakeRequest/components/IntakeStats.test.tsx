/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import { IntakeStats } from "../../../../src/features/intakeRequest/components/IntakeStats/IntakeStats";

jest.mock("@fluentui/react", () => ({
  Icon: (props: any) => React.createElement("i", { "data-icon-name": props.iconName }),
}));

describe("IntakeStats", () => {
  it("renders all 4 stat cards with clean hero metrics and adaptive labels, without visual clutter badges", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <IntakeStats
          totalRequests={26}
          pendingRequests={10}
          needsInfoRequests={7}
          unrepliedRequests={2}
        />
      );
    });

    const root = renderer.root;

    // Verify all 4 full labels exist for large screens
    const fullLabels = root.findAll((node) => typeof node.props?.className === "string" && node.props.className.includes("labelFull"));
    expect(fullLabels.length).toBe(4);
    expect(fullLabels[0].props.children).toBe("Tổng yêu cầu tiếp nhận");
    expect(fullLabels[1].props.children).toBe("Đã xác nhận chờ xử lý");
    expect(fullLabels[2].props.children).toBe("Thiếu thông tin");
    expect(fullLabels[3].props.children).toBe("Chưa phản hồi Email");

    // Verify all 4 short labels exist for small screens
    const shortLabels = root.findAll((node) => typeof node.props?.className === "string" && node.props.className.includes("labelShort"));
    expect(shortLabels.length).toBe(4);
    expect(shortLabels[0].props.children).toBe("Tổng yêu cầu");
    expect(shortLabels[1].props.children).toBe("Đã xác nhận");
    expect(shortLabels[2].props.children).toBe("Thiếu thông tin");
    expect(shortLabels[3].props.children).toBe("Chưa phản hồi");

    // Verify all 4 hero metric values exist
    const values = root.findAll((node) => typeof node.props?.className === "string" && node.props.className.includes("cardValue"));
    expect(values.length).toBe(4);
    expect(values[0].props.children).toBe(26);
    expect(values[1].props.children).toBe(10);
    expect(values[2].props.children).toBe(7);
    expect(values[3].props.children).toBe(2);

    // Verify NO redundant badges are rendered, keeping the cards perfectly clean and symmetrical
    const badges = root.findAll((node) => typeof node.props?.className === "string" && node.props.className.includes("badge") && !node.props.className.includes("badge_"));
    expect(badges.length).toBe(0);

    // Verify all 4 icons exist
    const icons = root.findAll((node) => typeof node.props?.["data-icon-name"] === "string");
    expect(icons.length).toBe(4);
    expect(icons[0].props["data-icon-name"]).toBe("Message");
    expect(icons[1].props["data-icon-name"]).toBe("Clock");
    expect(icons[2].props["data-icon-name"]).toBe("InfoSolid");
    expect(icons[3].props["data-icon-name"]).toBe("Mail");
  });
});
