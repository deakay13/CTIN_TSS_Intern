/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { create } from "react-test-renderer";
import { IntakeEditModal } from "@features/intakeRequest/components/IntakeEditModal/IntakeEditModal";
import { useIntakeEditForm } from "@features/intakeRequest/viewmodels/useIntakeEditForm";

jest.mock("@features/intakeRequest/viewmodels/useIntakeEditForm");

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: (props: any) => <span className={`mock-icon ${props.iconName}`} />
}));

jest.mock("@core/ui/Modal/Modal", () => {
  return {
    __esModule: true,
    default: function MockModal(props: any) {
      return <div data-testid="mock-modal">{props.children}</div>;
    }
  };
});

describe("IntakeEditModal", () => {
  const mockFormState = {
    source: "Hotline",
    senderName: "",
    senderEmail: "",
    senderPhone: "",
    subject: "",
    content: "",
    note: "",
    existingAttachments: [] as any[],
    newAttachments: [] as any[],
    customerOptions: [] as any[],
    projectOptions: [] as any[],
    assetOptions: [] as any[],
    isSubmitting: false,
    errorMsg: undefined as string | undefined,
    setSenderName: jest.fn(),
    setSenderEmail: jest.fn(),
    setSubject: jest.fn(),
    setContent: jest.fn(),
    setNote: jest.fn(),
    setExistingAttachments: jest.fn(),
    setNewAttachments: jest.fn(),
    handleSubmit: jest.fn(),
  };

  const mockItem = {
    id: 1,
    source: "Hotline",
    senderName: "A",
    senderEmail: "a@a.com",
    subject: "Sub",
    content: "Con",
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (useIntakeEditForm as jest.Mock).mockReturnValue(mockFormState);
  });

  it("should render modal when isOpen is true and item exists", () => {
    const root = create(
      <IntakeEditModal
        isOpen={true}
        onClose={jest.fn()}
        onUpdate={jest.fn()}
        item={mockItem as any}
      />
    ).root;

    const modal = root.findByProps({ "data-testid": "mock-modal" });
    expect(modal).toBeTruthy();
  });

  it("should render CSS classes properly for rows", () => {
    const root = create(
      <IntakeEditModal
        isOpen={true}
        onClose={jest.fn()}
        onUpdate={jest.fn()}
        item={mockItem as any}
      />
    ).root;

    const rowDivs = root.findAllByProps({ className: "rowThreeCols" });
    expect(rowDivs.length).toBe(2);
  });

  it("should display existing attachments and new attachments in the UI", () => {
    (useIntakeEditForm as jest.Mock).mockReturnValue({
      ...mockFormState,
      existingAttachments: [
        { fileName: "existing.pdf", fileUrl: "url1" }
      ],
      newAttachments: [
        { fileName: "new.png", fileUrl: "url2", isImage: true },
        { fileName: "new.txt", fileUrl: "url3", isImage: false },
      ]
    });

    const root = create(
      <IntakeEditModal
        isOpen={true}
        onClose={jest.fn()}
        onUpdate={jest.fn()}
        item={mockItem as any}
      />
    ).root;

    // Find links for existing attachments
    const links = root.findAllByType("a");
    const existingLink = links.find(l => l.props.children === "existing.pdf");
    expect(existingLink).toBeTruthy();

    // Check image preview
    const img = root.findByType("img");
    expect(img.props.src).toBe("url2");
    expect(img.props.alt).toBe("new.png");

    // Check new doc
    const spans = root.findAllByType("span");
    const newDocSpan = spans.find((s) => s.props.children === "new.txt");
    expect(newDocSpan).toBeTruthy();
  });

  it("should return null if item is undefined", () => {
    const root = create(
      <IntakeEditModal
        isOpen={true}
        onClose={jest.fn()}
        onUpdate={jest.fn()}
        item={undefined}
      />
    ).toJSON();

    expect(root).toBeNull();
  });
});
