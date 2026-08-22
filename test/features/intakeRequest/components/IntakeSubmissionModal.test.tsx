/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { create, act } from "react-test-renderer";
import { IntakeSubmissionModal } from "@features/intakeRequest/components/IntakeSubmissionModal/IntakeSubmissionModal";
import { useIntakeSubmissionForm } from "@features/intakeRequest/viewmodels/useIntakeSubmissionForm";

jest.mock("@features/intakeRequest/viewmodels/useIntakeSubmissionForm");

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

describe("IntakeSubmissionModal", () => {
  const mockFormState = {
    source: "Hotline",
    senderName: "",
    senderEmail: "",
    senderPhone: "",
    subject: "",
    content: "",
    note: "",
    attachments: [] as any[],
    customerOptions: [] as any[],
    projectOptions: [] as any[],
    assetOptions: [] as any[],
    selectedCustomerKey: "",
    selectedProjectKey: "",
    selectedDeviceKey: "",
    isSubmitting: false,
    errorMsg: undefined as string | undefined,
    isDuplicateConfirmOpen: false,
    setSenderName: jest.fn(),
    setSenderEmail: jest.fn(),
    setSubject: jest.fn(),
    setContent: jest.fn(),
    setNote: jest.fn(),
    setAttachments: jest.fn(),
    setSelectedCustomerKey: jest.fn(),
    setSelectedProjectKey: jest.fn(),
    setSelectedDeviceKey: jest.fn(),
    setSerial: jest.fn(),
    loadProjectDeviceOptions: jest.fn().mockResolvedValue({ options: [] }),
    handleDeviceChange: jest.fn(),
    handleSubmit: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (useIntakeSubmissionForm as jest.Mock).mockReturnValue(mockFormState);
  });

  it("should render modal when isOpen is true", () => {
    const root = create(
      <IntakeSubmissionModal
        isOpen={true}
        onClose={jest.fn()}
        onSubmit={jest.fn()}
      />
    ).root;

    const modal = root.findByProps({ "data-testid": "mock-modal" });
    expect(modal).toBeTruthy();
  });

  it("should render CSS classes properly for rows", () => {
    const root = create(
      <IntakeSubmissionModal
        isOpen={true}
        onClose={jest.fn()}
        onSubmit={jest.fn()}
      />
    ).root;

    // Ensure the rowThreeCols class is applied to the two blocks (Customer/Project/Asset/Serial and Name/Email/Phone)
    // We can query the div that contains it. Since styles are mocked as proxy, it will output "rowThreeCols" or similar.
    const rowDivs = root.findAllByProps({ className: "rowThreeCols" });
    // IntakeSubmissionModal has two divs with rowThreeCols
    expect(rowDivs.length).toBe(2);
  });

  it("should display attached files in the UI", () => {
    (useIntakeSubmissionForm as jest.Mock).mockReturnValue({
      ...mockFormState,
      attachments: [
        { fileName: "image.png", fileUrl: "blob:...", isImage: true },
        { fileName: "doc.pdf", fileUrl: "blob:...", isImage: false },
      ]
    });

    const root = create(
      <IntakeSubmissionModal
        isOpen={true}
        onClose={jest.fn()}
        onSubmit={jest.fn()}
      />
    ).root;

    // Check if the image and doc are rendered
    const img = root.findByType("img");
    expect(img.props.src).toBe("blob:...");
    expect(img.props.alt).toBe("image.png");

    const spans = root.findAllByType("span");
    const docSpan = spans.find((s) => s.props.children === "doc.pdf");
    expect(docSpan).toBeTruthy();
  });
});
