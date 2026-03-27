import {
  useAssignProjectCodeListVM,
} from "../../../../src/features/assignProjectCode/viewmodels/list/useAssignProjectCodeListVM";
import { UserRole } from "../../../../src/features/assignProjectCode/config/constants";
import type { IMergedProjectItem } from "../../../../src/features/assignProjectCode/models/IMergedProjectItem";
import { renderHook, flushPromises } from "../../../helpers/renderHook";

let mockServiceInstance: any;
let mockDepartmentRepoInstance: any;
let mockDepartmentServiceInstance: any;
let mockNotificationServiceInstance: any;

jest.mock("../../../../src/features/assignProjectCode/services/AssignProjectCodeService", () => ({
  __esModule: true,
  default: jest.fn(() => mockServiceInstance),
}));

jest.mock("../../../../src/features/assignProjectCode/repositories/DepartmentRepository", () => ({
  __esModule: true,
  default: jest.fn(() => mockDepartmentRepoInstance),
}));

jest.mock("../../../../src/features/assignProjectCode/services/DepartmentService", () => ({
  __esModule: true,
  default: jest.fn(() => mockDepartmentServiceInstance),
}));

jest.mock("../../../../src/features/assignProjectCode/services/AssignProjectCodeNotificationService", () => ({
  __esModule: true,
  default: jest.fn(() => mockNotificationServiceInstance),
}));

jest.mock("../../../../src/features/assignProjectCode/viewmodels/list/useSignalRefresh", () => ({
  useSignalRefresh: jest.fn(),
}));

jest.mock("../../../../src/features/assignProjectCode/services/FirebaseSignalService", () => ({
  sendSignal: jest.fn(),
}));

jest.mock("@core/helper", () => ({
  safeAction: jest.fn(async (fn: () => Promise<unknown>) => {
    try {
      return { success: true, data: await fn() };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }),
  createLogger: jest.fn(() => ({
    table: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  })),
  buildYearOptions: jest.fn((currentYear: number) => [
    { value: currentYear, label: String(currentYear) },
    { value: currentYear - 1, label: String(currentYear - 1) },
  ]),
}));

const createContext = () =>
  ({
    pageContext: {
      web: { absoluteUrl: "https://mock.sharepoint.com" },
    },
  }) as any;

const createItem = (
  overrides: Partial<IMergedProjectItem> = {},
): IMergedProjectItem => ({
  id: 1,
  title: "Project Alpha",
  code: "",
  status: "Draft",
  bu: "BU1",
  projectId: "PRJ-1",
  authorEmail: "am@ctin.vn",
  authorName: "AM Owner",
  budget: 10_000_000_000,
  ...overrides,
});

const createServiceMock = (
  mergedResult: { items: IMergedProjectItem[]; failedBUs: string[] },
) => ({
  getMergedItemsByYear: jest.fn().mockResolvedValue(mergedResult),
  resolveUserId: jest.fn(),
  getCodeById: jest.fn(),
  approve: jest.fn(),
  reject: jest.fn(),
});

const createDepartmentRepoMock = () => ({
  getAllEmployeeNames: jest.fn().mockResolvedValue({
    "viewer@ctin.vn": "Viewer User",
    "am@ctin.vn": "AM Owner",
  }),
  getEmployeeProfile: jest.fn().mockResolvedValue({
    name: "Current User",
    deptLevel2: "BU1",
  }),
  getViewerEmails: jest.fn().mockResolvedValue([]),
});

const createDepartmentServiceMock = (overrides: Record<string, unknown> = {}) => ({
  getUserRole: jest.fn().mockResolvedValue(UserRole.AM),
  getUserDepartmentCodes: jest.fn().mockResolvedValue(["BU1"]),
  isUserAlsoLeaderBU: jest.fn().mockResolvedValue(false),
  isUserInBodGroup: jest.fn().mockResolvedValue(true),
  getBodApprovers: jest.fn().mockResolvedValue([]),
  getLeadershipPeerRecipients: jest.fn().mockResolvedValue([]),
  ...overrides,
});

describe("useAssignProjectCodeListVM", () => {
  beforeEach(() => {
    mockNotificationServiceInstance = {
      sendNotification: jest.fn().mockResolvedValue(undefined),
    };
    jest.clearAllMocks();
  });

  // Kiểm tra email viewer sẽ bị override role và không nhìn thấy item Draft.
  it("nên override role thành Viewer khi email nằm trong viewer list và ẩn Draft", async () => {
    mockServiceInstance = createServiceMock({
      items: [
        createItem({ id: 1, status: "Draft", authorEmail: "viewer@ctin.vn" }),
        createItem({ id: 2, status: "Approved", authorEmail: "other@ctin.vn" }),
      ],
      failedBUs: [],
    });
    mockDepartmentRepoInstance = {
      ...createDepartmentRepoMock(),
      getViewerEmails: jest.fn().mockResolvedValue(["viewer@ctin.vn"]),
    };
    mockDepartmentServiceInstance = createDepartmentServiceMock({
      getUserRole: jest.fn().mockResolvedValue(UserRole.AM),
      getUserDepartmentCodes: jest.fn().mockResolvedValue(["BU9"]),
    });

    const hook = await renderHook(
      ({ email }) => useAssignProjectCodeListVM(createContext(), email),
      { email: "viewer@ctin.vn" },
    );

    await flushPromises();
    await hook.rerender({ email: "viewer@ctin.vn" });

    const result = hook.getResult();
    expect(result.userRole).toBe(UserRole.Viewer);
    expect(result.isViewer).toBe(true);
    expect(result.mergedItems.map((item) => item.id)).toEqual([2]);
  });

  // Xác minh AM chỉ thấy dữ liệu của mình và chỉ xóa được Draft do mình tạo.
  it("AM chỉ thấy item của chính mình và chỉ xóa được Draft của mình", async () => {
    mockServiceInstance = createServiceMock({
      items: [
        createItem({ id: 1, status: "Draft", authorEmail: "am@ctin.vn" }),
        createItem({ id: 2, status: "Approved", authorEmail: "am@ctin.vn" }),
        createItem({ id: 3, status: "Draft", authorEmail: "other@ctin.vn" }),
      ],
      failedBUs: [],
    });
    mockDepartmentRepoInstance = createDepartmentRepoMock();
    mockDepartmentServiceInstance = createDepartmentServiceMock();

    const hook = await renderHook(
      ({ email }) => useAssignProjectCodeListVM(createContext(), email),
      { email: "am@ctin.vn" },
    );

    await flushPromises();
    await hook.rerender({ email: "am@ctin.vn" });

    const result = hook.getResult();
    expect(result.mergedItems.map((item) => item.id)).toEqual([1, 2]);
    expect(result.canDeleteItem(result.mergedItems[0])).toBe(true);
    expect(result.canDeleteItem(result.mergedItems[1])).toBe(false);
    expect(result.canEditItem(result.mergedItems[0])).toBe(true);
    expect(result.canEditItem(result.mergedItems[1])).toBe(true);
  });

  // Kiểm tra Leader BU chỉ thấy item thuộc BU quản lý và được sửa các trạng thái cho phép.
  it("Leader BU thấy item trong BU mình quản lý và được edit Submitted/PendingBUApproval", async () => {
    mockServiceInstance = createServiceMock({
      items: [
        createItem({
          id: 11,
          status: "PendingBUApproval",
          authorEmail: "other@ctin.vn",
          bu: "BU1",
        }),
        createItem({
          id: 12,
          status: "Draft",
          authorEmail: "other@ctin.vn",
          bu: "BU1",
        }),
        createItem({
          id: 13,
          status: "Submitted",
          authorEmail: "leader@ctin.vn",
          bu: "BU1",
        }),
      ],
      failedBUs: ["BU3"],
    });
    mockDepartmentRepoInstance = createDepartmentRepoMock();
    mockDepartmentServiceInstance = createDepartmentServiceMock({
      getUserRole: jest.fn().mockResolvedValue(UserRole.LeaderBU),
    });

    const hook = await renderHook(
      ({ email }) => useAssignProjectCodeListVM(createContext(), email),
      { email: "leader@ctin.vn" },
    );

    await flushPromises();
    await hook.rerender({ email: "leader@ctin.vn" });

    const result = hook.getResult();
    expect(result.warning).toContain("BU3");
    expect(result.mergedItems.map((item) => item.id)).toEqual([11, 13]);
    expect(result.canEditItem(result.mergedItems[0])).toBe(true);
    expect(result.canEditItem(result.mergedItems[1])).toBe(true);
  });

  // Xác minh PTGD kiêm Leader BU gom đúng pendingBodItems và áp dụng ngưỡng ngân sách.
  it("PTGD có pendingBodItems gồm cả BOD pending và BU pending khi đang kiêm Leader BU", async () => {
    mockServiceInstance = createServiceMock({
      items: [
        createItem({
          id: 21,
          status: "PendingBUApproval",
          bu: "BU1",
          budget: 20_000_000_000,
        }),
        createItem({
          id: 22,
          status: "PendingBODApproval",
          bu: "BU2",
          budget: 10_000_000_000,
        }),
        createItem({
          id: 23,
          status: "PendingBODApproval",
          bu: "BU4",
          budget: 80_000_000_000,
        }),
      ],
      failedBUs: [],
    });
    mockDepartmentRepoInstance = createDepartmentRepoMock();
    mockDepartmentServiceInstance = createDepartmentServiceMock({
      getUserRole: jest.fn().mockResolvedValue(UserRole.PTGD),
      getUserDepartmentCodes: jest.fn().mockResolvedValue(["BU1"]),
      isUserAlsoLeaderBU: jest.fn().mockResolvedValue(true),
    });

    const hook = await renderHook(
      ({ email }) => useAssignProjectCodeListVM(createContext(), email),
      { email: "ptgd@ctin.vn" },
    );

    await flushPromises();
    await hook.rerender({ email: "ptgd@ctin.vn" });

    const result = hook.getResult();
    expect(result.pendingBodItems.map((item) => item.id)).toEqual([21, 22]);
    expect(result.statCards[0]).toEqual({
      key: "submitted",
      label: "Chờ TGĐ/PTGĐ",
      count: 2,
    });
    expect(result.getSubmitStatus(10_000_000_000)).toBe("Approved");
    expect(result.getSubmitStatus(80_000_000_000)).toBe("PendingBODApproval");
  });

  // Kiểm tra lỗi xác định role được hiển thị thành thông báo thân thiện cho người dùng.
  it("nên set error khi role detection thất bại", async () => {
    mockServiceInstance = createServiceMock({
      items: [],
      failedBUs: [],
    });
    mockDepartmentRepoInstance = createDepartmentRepoMock();
    mockDepartmentServiceInstance = createDepartmentServiceMock({
      getUserRole: jest.fn().mockRejectedValue(new Error("role failed")),
    });

    const hook = await renderHook(
      ({ email }) => useAssignProjectCodeListVM(createContext(), email),
      { email: "am@ctin.vn" },
    );

    await flushPromises();
    await hook.rerender({ email: "am@ctin.vn" });

    expect(hook.getResult().error).toContain("Không thể xác định quyền người dùng");
  });
});
