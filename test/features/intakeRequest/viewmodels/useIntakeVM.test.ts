import * as React from "react";
import { useIntakeVM } from "../../../../src/features/intakeRequest/viewmodels/useIntakeVM";

// Mocks
jest.mock("react", () => {
  const actualReact = jest.requireActual("react");
  return {
    ...actualReact,
    useState: jest.fn(),
    useCallback: jest.fn((fn) => fn),
    useMemo: jest.fn((fn) => fn()),
    useEffect: jest.fn(),
  };
});

jest.mock("../../../../src/features/intakeRequest/viewmodels/useIntakeList", () => ({
  useIntakeList: () => ({
    loadData: jest.fn(),
    updateRequestItemLocally: jest.fn(),
  }),
}));

jest.mock("../../../../src/features/intakeRequest/viewmodels/useIntakeModals", () => ({
  useIntakeModals: () => ({
    closeAllModals: jest.fn(),
  }),
}));

describe("useIntakeVM", () => {
  let mockService: any;
  let mockSetState: jest.Mock;

  beforeEach(() => {
    mockSetState = jest.fn();
    (React.useState as jest.Mock).mockReturnValue(["", mockSetState]);
    
    mockService = {
      submitQuickIntake: jest.fn(),
      updateIntakeRequest: jest.fn(),
      convertIntakeToTicket: jest.fn(),
      rejectIntakeRequest: jest.fn(),
      acknowledgeIntake: jest.fn(),
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  // Note: testing React hooks directly by mocking React.useState can be fragile,
  // but we can test if the service is called and if errors are thrown.
  it("submitQuickIntake calls service and throws error on failure", async () => {
    mockService.submitQuickIntake.mockRejectedValueOnce(new Error("Service Error"));
    const vm = useIntakeVM({ service: mockService });
    
    const payload = {
      source: "Hotline" as const,
      senderName: "A",
      subject: "B",
      content: "C",
    };

    await expect(vm.submitQuickIntake(payload)).rejects.toThrow("Service Error");
  });

  it("updateIntakeRequest calls service and throws error on failure", async () => {
    mockService.updateIntakeRequest.mockRejectedValueOnce(new Error("Update Error"));
    const vm = useIntakeVM({ service: mockService });
    
    await expect(vm.updateIntake(1, { intakeId: 1, subject: "sub", content: "con", source: "Zalo", severity: "High", senderName: "N" })).rejects.toThrow("Update Error");
  });
});
