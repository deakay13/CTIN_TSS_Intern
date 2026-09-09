import * as React from "react";
import { act, create as createRenderer } from "react-test-renderer";
import { TicketMemberWorkloadCard, type ITeamMemberWorkload } from "@features/tickets/components/TicketActionPanel/TicketMemberWorkloadCard";

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: (props: { iconName?: string; className?: string }) => <span data-icon={props.iconName} className={props.className} />,
}));

const mountedRenderers: ReturnType<typeof createRenderer>[] = [];
const create = (...args: Parameters<typeof createRenderer>): ReturnType<typeof createRenderer> => {
  const renderer = createRenderer(...args);
  mountedRenderers.push(renderer);
  return renderer;
};

afterEach(() => {
  act(() => mountedRenderers.splice(0).forEach((renderer) => renderer.unmount()));
});

describe("TicketMemberWorkloadCard", () => {
  const mockMembers: ITeamMemberWorkload[] = [
    {
      userId: "user-1",
      userName: "Nguyễn Văn A",
      userEmail: "anv@ctin.vn",
      roleInTeam: "Leader",
      activeTicketCount: 3,
      waitingTicketCount: 2,
      slaRiskCount: 1,
    },
    {
      userId: "user-2",
      userName: "Trần Thị B",
      userEmail: "btt@ctin.vn",
      roleInTeam: "Member",
      activeTicketCount: 1,
      waitingTicketCount: 0,
      slaRiskCount: 0,
    },
  ];

  it("renders workload cards for team members with keyboard accessibility", () => {
    const onSelectMember = jest.fn();
    let renderer!: ReturnType<typeof createRenderer>;

    act(() => {
      renderer = create(
        <TicketMemberWorkloadCard
          members={mockMembers}
          selectedPrimaryAssigneeId="user-1"
          onSelectMember={onSelectMember}
        />,
      );
    });

    const cards = renderer.root.findAll((node) => node.props.role === "button");
    expect(cards).toHaveLength(2);

    // Card 1 is selected
    const selectedCard = cards[0];
    expect(selectedCard.props["aria-pressed"]).toBe(true);
    expect(selectedCard.props.tabIndex).toBe(0);

    // Card 2 is not selected
    const unselectedCard = cards[1];
    expect(unselectedCard.props["aria-pressed"]).toBe(false);
    expect(unselectedCard.props.tabIndex).toBe(0);

    // Keyboard Enter trigger
    act(() => {
      unselectedCard.props.onKeyDown({ key: "Enter", preventDefault: jest.fn() });
    });
    expect(onSelectMember).toHaveBeenCalledWith("user-2");

    // Keyboard Space trigger
    const preventDefault = jest.fn();
    act(() => {
      unselectedCard.props.onKeyDown({ key: " ", preventDefault });
    });
    expect(preventDefault).toHaveBeenCalled();
    expect(onSelectMember).toHaveBeenCalledWith("user-2");
  });

  it("renders merged metrics on card and does NOT render a duplicate selectedWorkloadSummary container", () => {
    let renderer!: ReturnType<typeof createRenderer>;

    act(() => {
      renderer = create(
        <TicketMemberWorkloadCard
          members={mockMembers}
          selectedPrimaryAssigneeId="user-1"
          onSelectMember={jest.fn()}
        />,
      );
    });

    // Verify there is NO separate selectedWorkloadSummary element
    const duplicateSummaries = renderer.root.findAll((node) => node.props.className === "selectedWorkloadSummary");
    expect(duplicateSummaries).toHaveLength(0);

    // Check merged metrics on selected card: Đang xử lý, Đang chờ, Rủi ro SLA, Tổng
    const jsonStr = JSON.stringify(renderer.toJSON());
    expect(jsonStr).toContain("Đang xử lý");
    expect(jsonStr).toContain("3");
    expect(jsonStr).toContain("Đang chờ");
    expect(jsonStr).toContain("2");
    expect(jsonStr).toContain("Rủi ro SLA");
    expect(jsonStr).toContain("1");
    expect(jsonStr).toContain("Tổng");
    expect(jsonStr).toContain("5");
  });

  it("returns null when members list is empty", () => {
    let renderer!: ReturnType<typeof createRenderer>;

    act(() => {
      renderer = create(
        <TicketMemberWorkloadCard
          members={[]}
          selectedPrimaryAssigneeId={undefined}
          onSelectMember={jest.fn()}
        />,
      );
    });

    expect(renderer.toJSON()).toBeNull();
  });
});
