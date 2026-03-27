import {
  useProjectCodeFormVM,
  type IProjectCodeFormState,
} from "../../../../src/features/assignProjectCode/viewmodels/form/useProjectCodeFormVM";
import { OTHER_CUSTOMER_VALUE } from "../../../../src/features/assignProjectCode/config/constants";
import type { IMergedProjectItem } from "../../../../src/features/assignProjectCode/models/IMergedProjectItem";
import { renderHook, flushPromises } from "../../../helpers/renderHook";
import { act } from "react-test-renderer";

jest.mock("../../../../src/features/assignProjectCode/services/AssignProjectCodeService", () => ({
  __esModule: true,
  default: jest.fn(),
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
  safeCall: jest.fn(async (fn: () => Promise<unknown>, fallback: unknown) => {
    try {
      return await fn();
    } catch {
      return fallback;
    }
  }),
  createLogger: jest.fn(() => ({
    table: jest.fn(),
    error: jest.fn(),
    warn: jest.fn(),
  })),
}));

const createContext = () =>
  ({
    pageContext: {
      legacyPageContext: {
        userLoginName: "fallback@ctin.vn",
      },
      web: { absoluteUrl: "https://mock.sharepoint.com" },
    },
  }) as any;

const createServiceMock = () => ({
  getCodeById: jest.fn(),
  getProjectsByYearAndBU: jest.fn(),
  createCode: jest.fn(),
  updateCode: jest.fn(),
  createCodeWithAutoApproval: jest.fn(),
  updateCodeWithAutoApproval: jest.fn(),
  resolveUserId: jest.fn().mockResolvedValue(999),
  createProject: jest.fn().mockResolvedValue({ id: 321 }),
  updateProject: jest.fn().mockResolvedValue({ id: 321 }),
  appendChangeLog: jest.fn().mockResolvedValue(undefined),
});

const createExistingItem = (
  overrides: Partial<IMergedProjectItem> = {},
): IMergedProjectItem => ({
  id: 10,
  title: "Project Legacy",
  code: "1HH26001",
  status: "Approved",
  bu: "BU1",
  projectId: "PRJ-OLD",
  projectDetailId: 456,
  projectName: "Old project",
  investor: "EVN",
  otherCustomer: "",
  typeOfBusiness: "Hàng hóa",
  description: "Old description",
  budget: 10_000_000,
  procurementMethod: "Đấu thầu",
  am: {
    id: 3,
    title: "AM User",
    displayName: "AM User",
    email: "am@ctin.vn",
  },
  ...overrides,
});

const validFormPatch: Partial<IProjectCodeFormState> = {
  bu: "BU1",
  projectName: "Project Phoenix",
  typeOfBusiness: "Hàng hóa",
  budget: 2_000_000,
  procurementMethod: "Đấu thầu",
  investor: "EVN",
};

describe("useProjectCodeFormVM", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  // Kiểm tra save chặn submit khi thiếu loại hình kinh doanh bắt buộc.
  it("save() nên fail khi thiếu typeOfBusiness", async () => {
    const service = createServiceMock();
    const hook = await renderHook(
      () =>
        useProjectCodeFormVM(
          createContext(),
          "create",
          2026,
          undefined,
          undefined,
          undefined,
          service as any,
        ),
      {},
    );

    await actUpdate(hook, { bu: "BU1", projectName: "Project Phoenix", budget: 2_000_000 });

    let saveResult: unknown;
    await withAsyncAct(async () => {
      saveResult = await hook.getResult().save();
    });

    expect(saveResult).toBeNull();
    expect(hook.getResult().error).toBe("Vui lòng chọn loại hình kinh doanh.");
    expect(service.createCode).not.toHaveBeenCalled();
  });

  // Xác minh investor dạng Khác bắt buộc phải nhập tên chủ đầu tư cụ thể.
  it("save() nên bắt buộc otherCustomer khi investor = OTHER_CUSTOMER_VALUE", async () => {
    const service = createServiceMock();
    const hook = await renderHook(
      () =>
        useProjectCodeFormVM(
          createContext(),
          "create",
          2026,
          undefined,
          undefined,
          undefined,
          service as any,
        ),
      {},
    );

    await actUpdate(hook, {
      ...validFormPatch,
      investor: OTHER_CUSTOMER_VALUE,
      otherCustomer: "",
    });

    await withAsyncAct(async () => {
      await hook.getResult().save();
    });

    expect(hook.getResult().error).toBe("Vui lòng nhập tên chủ đầu tư.");
  });

  // Kiểm tra updateForm tự xóa otherCustomer khi không còn chọn investor là Khác.
  it("updateForm() nên tự clear otherCustomer khi đổi investor khỏi OTHER_CUSTOMER_VALUE", async () => {
    const service = createServiceMock();
    const hook = await renderHook(
      () =>
        useProjectCodeFormVM(
          createContext(),
          "create",
          2026,
          undefined,
          undefined,
          undefined,
          service as any,
        ),
      {},
    );

    await actUpdate(hook, {
      investor: OTHER_CUSTOMER_VALUE,
      otherCustomer: "Khách hàng lẻ",
    });
    expect(hook.getResult().form.otherCustomer).toBe("Khách hàng lẻ");

    await actUpdate(hook, { investor: "EVN" });

    expect(hook.getResult().form.investor).toBe("EVN");
    expect(hook.getResult().form.otherCustomer).toBe("");
  });

  // Xác minh edit mode hydrate dữ liệu cũ và giữ projectDetailId để update đúng project.
  it("edit mode với existingItem nên hydrate form và giữ projectDetailId để update project", async () => {
    const service = createServiceMock();
    service.getCodeById.mockResolvedValue(createExistingItem());
    const existingItem = createExistingItem({
      projectName: "Hydrated project",
      investor: "VNPT",
      projectDetailId: 777,
      budget: 123_456,
    });

    const hook = await renderHook(
      () =>
        useProjectCodeFormVM(
          createContext(),
          "edit",
          2026,
          existingItem.id,
          existingItem.bu,
          existingItem,
          service as any,
        ),
      {},
    );

    await flushPromises();

    expect(hook.getResult().loading).toBe(false);
    expect(hook.getResult().form.projectName).toBe("Hydrated project");
    expect(hook.getResult().form.investor).toBe("VNPT");
    expect(hook.getResult().form.budget).toBe(123_456);

    await actUpdate(hook, { projectName: "Hydrated project v2" });

    await withAsyncAct(async () => {
      await hook.getResult().saveDraft();
    });

    expect(service.updateProject).toHaveBeenCalledWith(
      2026,
      existingItem.bu,
      777,
      expect.objectContaining({
        projectName: "Hydrated project v2",
      }),
    );
  });

  // Kiểm tra saveDraft chỉ yêu cầu BU và bỏ qua full validation của form.
  it("saveDraft() chỉ bắt buộc BU, không cần full validation", async () => {
    const service = createServiceMock();
    service.createCode.mockResolvedValue({
      id: 1,
      title: "",
      code: "",
      status: "Draft",
      bu: "BU2",
      projectId: "PRJ-NEW",
    });

    const hook = await renderHook(
      () =>
        useProjectCodeFormVM(
          createContext(),
          "create",
          2026,
          undefined,
          undefined,
          undefined,
          service as any,
        ),
      {},
    );

    await actUpdate(hook, { bu: "BU2" });

    let result: any;
    await withAsyncAct(async () => {
      result = await hook.getResult().saveDraft();
    });

    expect(result).toEqual({
      code: expect.objectContaining({ status: "Draft", bu: "BU2" }),
      projectDetailId: 321,
    });
    expect(service.createCode).toHaveBeenCalledWith(
      2026,
      expect.objectContaining({
        bu: "BU2",
        status: "Draft",
      }),
    );
    expect(service.createProject).toHaveBeenCalled();
  });

  // Xác minh edit item đã approved sẽ append changelog khi dữ liệu thực sự thay đổi.
  it("edit approved item nên append changelog khi dữ liệu thay đổi", async () => {
    const service = createServiceMock();
    const existingItem = createExistingItem();
    service.getCodeById.mockResolvedValue(existingItem);
    service.updateCode.mockResolvedValue({
      id: 10,
      title: "Project Legacy",
      code: "1HH26001",
      status: "Draft",
      bu: "BU1",
      projectId: "PRJ-OLD",
    });
    const currentUser = {
      email: "editor@ctin.vn",
      displayName: "Editor User",
    };

    const hook = await renderHook(
      () =>
        useProjectCodeFormVM(
          createContext(),
          "edit",
          2026,
          existingItem.id,
          existingItem.bu,
          existingItem,
          service as any,
          () => "Draft",
          currentUser,
          "Leader BU",
        ),
      {},
    );

    await actUpdate(hook, {
      ...validFormPatch,
      projectName: "Project Legacy v2",
      description: "Changed description",
    });

    await withAsyncAct(async () => {
      await hook.getResult().save();
      await flushPromises();
    });

    expect(service.appendChangeLog).toHaveBeenCalledWith(
      2026,
      existingItem.id,
      expect.objectContaining({
        editorEmail: "editor@ctin.vn",
        editorRole: "Leader BU",
        changes: expect.arrayContaining([
          expect.objectContaining({
            field: "projectName",
            oldValue: "Old project",
            newValue: "Project Legacy v2",
          }),
          expect.objectContaining({
            field: "description",
            oldValue: "Old description",
            newValue: "Changed description",
          }),
        ]),
      }),
    );
  });
});

async function withAsyncAct(run: () => Promise<void>): Promise<void> {
  await act(async () => {
    await run();
    await flushPromises();
  });
}

async function actUpdate(
  hook: Awaited<ReturnType<typeof renderHook<{}, ReturnType<typeof useProjectCodeFormVM>>>>,
  changes: Partial<IProjectCodeFormState>,
): Promise<void> {
  await act(async () => {
    hook.getResult().updateForm(changes);
    await flushPromises();
  });
}
