import * as React from "react";
import { useIntakeList } from "../../../../src/features/intakeRequest/viewmodels/useIntakeList";
import type { IIntakeRequest } from "../../../../src/features/intakeRequest/models/IIntakeRequest";

// Mock React hooks
jest.mock("react", () => {
  const actualReact = jest.requireActual("react");
  
  // A simple state implementation for testing
  let states: any[] = [];
  let stateIndex = 0;
  
  return {
    ...actualReact,
    useState: jest.fn((initialValue) => {
      if (states[stateIndex] === undefined) {
        states[stateIndex] = typeof initialValue === 'function' ? initialValue() : initialValue;
      }
      const currentIndex = stateIndex;
      const setState = (newValue: any) => {
        states[currentIndex] = typeof newValue === 'function' ? newValue(states[currentIndex]) : newValue;
      };
      stateIndex++;
      return [states[currentIndex], setState];
    }),
    useCallback: jest.fn((fn) => fn),
    useMemo: jest.fn((fn) => fn()),
    useEffect: jest.fn((fn) => {
      // Don't auto-run effects in this simple mock
    }),
    // Helper to reset our mock state
    resetMockState: () => {
      states = [];
      stateIndex = 0;
    },
    resetMockIndex: () => {
      stateIndex = 0;
    }
  };
});

jest.mock("../../../../src/core/hooks/useDebounce", () => ({
  useDebounce: (val: any) => val,
}));

describe("useIntakeList", () => {
  let mockService: any;
  const reactMock = React as any;

  beforeEach(() => {
    reactMock.resetMockState();
    mockService = {
      fetchIntakeRequests: jest.fn().mockResolvedValue([]),
      getNotificationSummary: jest.fn().mockResolvedValue({}),
      fetchIntegrationLogs: jest.fn().mockResolvedValue([]),
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("logs the visible and raw counts without email contents", async () => {
    const spy = jest.spyOn(console, "info").mockImplementation(() => undefined);
    try {
      mockService.fetchIntakeRequests.mockResolvedValue([
        { id: 1, status: "New", subject: "Private subject", senderEmail: "private@example.com" },
      ]);
      await useIntakeList(mockService).loadData();
      const log = spy.mock.calls.map(([line]) => JSON.parse(String(line).replace(/^\[TSS_INTAKE\] /, "")));
      expect(log).toEqual(expect.arrayContaining([
        expect.objectContaining({ event: "view_load_complete", rawCount: 1, visibleCount: 1 }),
      ]));
      expect(JSON.stringify(log)).not.toMatch(/Private subject|private@example.com/);
    } finally { spy.mockRestore(); }
  });

  it("records a load failure instead of a successful empty view", async () => {
    const spy = jest.spyOn(console, "info").mockImplementation(() => undefined);
    try {
      mockService.fetchIntakeRequests.mockRejectedValue(new Error("Mã lỗi 403"));
      await useIntakeList(mockService).loadData();
      const log = spy.mock.calls.map(([line]) => JSON.parse(String(line).replace(/^\[TSS_INTAKE\] /, "")));
      expect(log).toEqual(expect.arrayContaining([
        expect.objectContaining({ event: "view_load_failure", error: expect.objectContaining({ status: 403 }) }),
      ]));
      expect(log.some((event) => event.event === "view_load_complete")).toBe(false);
    } finally { spy.mockRestore(); }
  });

  it("calculates totalPages based on requests length and pageSize", () => {
    // Generate 20 mock requests
    const mockRequests = Array.from({ length: 20 }).map((_, i) => ({ id: i + 1, status: "New" } as IIntakeRequest));
    
    // We override the state mock to force requests to be our mock array
    // useState calls in useIntakeList:
    // 1: isLoading (true)
    // 2: error (undefined)
    // 3: requests (array) -> We want to mock this
    // 4: allRawRequests (array)
    // 5: integrationLogs (array)
    // 6: summary (object)
    // 7: selectedStatus ("All")
    // 8: selectedSource ("All")
    // 9: selectedLevel ("All")
    // 10: fromDate (undefined)
    // 11: toDate (undefined)
    // 12: searchKeyword ("")
    // 13: currentPage (1)
    // 14: pageSize (6)
    
    (React.useState as jest.Mock).mockImplementation((init) => {
      // Just a simple pass-through for this specific test
      return [init, jest.fn()];
    });
    
    // We can test the logic directly or by observing the hook return value
    // Since our mock is simple, we might just test the logic inside the hook if possible.
    // Let's actually test useIntakeList by providing a custom implementation of useState that returns our values
    
    let callCount = 0;
    (React.useState as jest.Mock).mockImplementation((init) => {
      callCount++;
      if (callCount === 3) return [mockRequests, jest.fn()]; // requests
      if (callCount === 14) return [6, jest.fn()]; // pageSize
      return [init, jest.fn()];
    });

    const list = useIntakeList(mockService);
    
    // 20 items / 6 per page = 4 pages (ceil(3.33))
    expect(list.totalPages).toBe(4);
    // current page is 1, pageSize is 6, so paginatedRequests should have 6 items
    expect(list.paginatedRequests.length).toBe(6);
  });

  it("updates the raw list and notification summary when an intake is updated locally", async () => {
    const missingDevice = {
      id: 1,
      status: "InReview",
      source: "Hotline",
      subject: "TEST0004",
      suggestedCustomerId: 10,
      suggestedProjectId: 20,
    } as IIntakeRequest;
    const completedDevice = {
      ...missingDevice,
      suggestedDeviceId: 30,
      suggestedSerial: "AGM1903J0CX",
    } as IIntakeRequest;
    const stateValues: unknown[] = [];
    const initializedStateIndexes: boolean[] = [];
    let stateIndex = 0;
    (React.useState as jest.Mock).mockImplementation((initialValue) => {
      if (!initializedStateIndexes[stateIndex]) {
        stateValues[stateIndex] = typeof initialValue === "function" ? initialValue() : initialValue;
        initializedStateIndexes[stateIndex] = true;
      }
      const currentIndex = stateIndex;
      stateIndex += 1;
      return [stateValues[currentIndex], (nextValue: unknown) => {
        stateValues[currentIndex] = typeof nextValue === "function"
          ? (nextValue as (previous: unknown) => unknown)(stateValues[currentIndex])
          : nextValue;
      }];
    });
    const renderList = () => {
      stateIndex = 0;
      return useIntakeList(mockService);
    };

    mockService.fetchIntakeRequests.mockResolvedValue([missingDevice]);
    mockService.getNotificationSummary.mockImplementation(async (items: readonly IIntakeRequest[]) => ({
      totalPending: 0,
      criticalCount: 0,
      activeAlerts: [] as string[],
      activeNotifications: items.some((item) => !item.suggestedDeviceId || !item.suggestedSerial)
        ? ['[THIẾU THÔNG TIN] Phiếu "TEST0004" chưa xác định được: Thiết bị, Số Serial.']
        : [],
      unrepliedNotifications: [] as string[],
    }));

    const initial = renderList();
    await initial.loadData();

    const populated = renderList();
    await populated.updateRequestItemLocally(completedDevice);

    const updated = renderList();

    expect(updated.requests).toEqual([completedDevice]);
    expect(updated.allRawRequests).toEqual([completedDevice]);
    expect(updated.summary.activeNotifications).toEqual([]);
    expect(mockService.getNotificationSummary).toHaveBeenLastCalledWith([completedDevice]);
  });
});
