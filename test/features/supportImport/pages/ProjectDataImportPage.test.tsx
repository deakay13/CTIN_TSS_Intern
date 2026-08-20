/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import ProjectDataImportPage from "@features/supportImport/pages/ProjectDataImportPage";
import { useProjectDataImportVM } from "@features/supportImport/viewmodels/useProjectDataImportVM";

initializeIcons(undefined, { disableWarnings: true });

let mockCanImport = true;
let mockIsAccessLoading = false;

jest.mock("@features/supportCatalog", () => ({
  useMdmAccess: () => ({
    isLoading: mockIsAccessLoading,
    access: {
      can: (action: string) => mockCanImport && action === "mdm.import.execute",
      hasAnyAccess: true,
    },
    reload: jest.fn(),
  }),
  MDM_PERMISSION_ACTION_CODES: {
    MDM_IMPORT_EXECUTE: "mdm.import.execute",
  },
}));

jest.mock("@features/supportImport/viewmodels/useProjectDataImportVM", () => ({
  useProjectDataImportVM: jest.fn(),
}));

const mockedUseVM = useProjectDataImportVM as jest.MockedFunction<typeof useProjectDataImportVM>;

const createSampleRecord = (index: number) => ({
  sourceRow: index + 1,
  id: `ID-${index}`,
  projectCode: `PRJ-${index}`,
  projectName: `Project ${index}`,
  customer: `Customer ${index}`,
  supplier: `Supplier ${index}`,
  po: `PO-${index}`,
  deviceName: `Device ${index}`,
  partNumber: `PN-${index}`,
  serialNumber: `SN-${index}`,
  startDate: "2026-01-01",
  endDate: "2027-01-01",
  startDateSup: "2026-01-01",
  endDateSup: "2027-01-01",
  customerWarning: "OK",
  vendorWarning: "OK",
  snWarranty: "12M",
});

describe("ProjectDataImportPage", () => {
  const dummySpHttpClient = {} as any;
  const dummySiteUrl = "https://example.sharepoint.com/sites/tss";

  const defaultVmState: ReturnType<typeof useProjectDataImportVM> = {
    file: null,
    records: [],
    columnMapping: [],
    previewErrors: [],
    isWorking: false,
    progress: 0,
    statusMessage: "",
    error: null,
    result: null,
    isCheckingExisting: false,
    existingRowCount: null,
    isCheckingModalOpen: false,
    checkSteps: [
      { id: "parse", title: "Đọc dữ liệu tập tin", status: "pending" },
      { id: "mapping", title: "Kiểm tra cấu trúc và ánh xạ cột", status: "pending" },
      { id: "reconcile", title: "Đối soát dữ liệu với SharePoint", status: "pending" },
    ],
    closeCheckingModal: jest.fn(),
    handleFileChange: jest.fn(),
    startImport: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanImport = true;
    mockIsAccessLoading = false;
    mockedUseVM.mockReturnValue({ ...defaultVmState });
  });

  it("renders upload dropzone by default", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Chọn hoặc kéo thả tập tin vào đây");
    expect(rootText).toContain("Nhập dữ liệu dự án");
  });

  it("renders access denied error when user lacks MDM_IMPORT_EXECUTE permission", () => {
    mockCanImport = false;
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Bạn không có quyền Import dữ liệu danh mục dự án");
  });

  it("renders Progress modal when isCheckingModalOpen is true", () => {
    const mockFile = new File(["sample"], "ProjectData.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      file: mockFile,
      isCheckingModalOpen: true,
      checkSteps: [
        { id: "parse", title: "Đọc dữ liệu tập tin", status: "completed", detail: "Đã đọc 10 dòng dữ liệu" },
        { id: "mapping", title: "Kiểm tra cấu trúc và ánh xạ cột", status: "in_progress" },
        { id: "reconcile", title: "Đối soát dữ liệu với SharePoint", status: "pending" },
      ],
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
        />
      );
    });

    const dialog = renderer.root.findByProps({ role: "dialog" });
    expect(dialog).toBeDefined();
    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Chuẩn bị dữ liệu nhập");
    expect(rootText).toContain("ProjectData.xlsx");
    expect(rootText).toContain("Đã đọc 10 dòng dữ liệu");
  });

  it("locks 'Xác nhận Import' button and shows checking status when isCheckingExisting is true", () => {
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1), createSampleRecord(2)],
      columnMapping: [
        { field: "projectCode", label: "Mã dự án", matchedHeader: "ProjectCode" },
      ],
      previewErrors: [],
      isCheckingExisting: true,
      existingRowCount: null,
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
        />
      );
    });

    // Preview stats checking indicator
    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Đã có trên SharePoint: đang kiểm tra...");

    // ActionButton should be disabled and show "Đang đối soát dữ liệu..."
    const buttons = renderer.root.findAllByType("button");
    const confirmButton = buttons.find((b) =>
      b.props["aria-label"] === "Đang đối soát dữ liệu..."
    );
    expect(confirmButton).toBeDefined();
    expect(confirmButton?.props.disabled).toBe(true);
  });

  it("displays accurate new row count on 'Xác nhận Import' button when existingRowCount is resolved", () => {
    const startImportMock = jest.fn();
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1), createSampleRecord(2), createSampleRecord(3)],
      columnMapping: [
        { field: "projectCode", label: "Mã dự án", matchedHeader: "ProjectCode" },
      ],
      previewErrors: [],
      isCheckingExisting: false,
      existingRowCount: 1, // 3 valid - 1 existing = 2 new rows
      startImport: startImportMock,
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Đã có trên SharePoint: 1");
    expect(rootText).toContain("Xác nhận Import (2 dòng mới)");

    const buttons = renderer.root.findAllByType("button");
    const confirmButton = buttons.find((b) =>
      b.props["aria-label"] === "Xác nhận Import (2 dòng mới)"
    );
    expect(confirmButton).toBeDefined();
    expect(confirmButton?.props.disabled).toBe(false);

    // Clicking button triggers startImport
    act(() => {
      confirmButton?.props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
    });
    expect(startImportMock).toHaveBeenCalledTimes(1);
  });

  it("displays total valid row count when existingRowCount is null and not checking", () => {
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1), createSampleRecord(2)],
      columnMapping: [
        { field: "projectCode", label: "Mã dự án", matchedHeader: "ProjectCode" },
      ],
      previewErrors: [],
      isCheckingExisting: false,
      existingRowCount: null,
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Xác nhận Import (2 dòng)");
  });

  it("disables 'Xác nhận Import' button when validRowCount is 0", () => {
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1)],
      columnMapping: [],
      previewErrors: [{ sourceRow: 2, message: "Mã dự án không được để trống" }],
      isCheckingExisting: false,
      existingRowCount: 0,
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Hợp lệ: 0");
    expect(rootText).toContain("Lỗi: 1");

    const buttons = renderer.root.findAllByType("button");
    const confirmButton = buttons.find((b) =>
      b.props["aria-label"] === "Xác nhận Import (0 dòng mới)"
    );
    expect(confirmButton).toBeDefined();
    expect(confirmButton?.props.disabled).toBe(true);
  });

  it("disables 'Xác nhận Import' button and shows spinner when isWorking is true during import", () => {
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1), createSampleRecord(2)],
      columnMapping: [],
      previewErrors: [],
      isWorking: true,
      progress: 45,
      statusMessage: "Đang nhập 2 dòng dữ liệu...",
      isCheckingExisting: false,
      existingRowCount: 0,
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Đang nhập 2 dòng dữ liệu...");

    const buttons = renderer.root.findAllByType("button");
    const confirmButton = buttons.find((b) =>
      b.props["aria-label"] === "Đang xử lý..."
    );
    expect(confirmButton).toBeDefined();
    expect(confirmButton?.props.disabled).toBe(true);
  });

  it("triggers close modal and file select when onSelectAnotherFile is invoked from modal", () => {
    const closeCheckingModalMock = jest.fn();
    const mockFile = new File(["sample"], "Corrupted.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });

    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      file: mockFile,
      isCheckingModalOpen: true,
      error: "Không thể đọc tập tin.",
      checkSteps: [
        { id: "parse", title: "Đọc dữ liệu tập tin", status: "error", detail: "Tập tin bị lỗi định dạng" },
      ],
      closeCheckingModal: closeCheckingModalMock,
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
        />
      );
    });

    const buttons = renderer.root.findAllByType("button");
    const selectAnotherButton = buttons.find((b) =>
      b.props["aria-label"] === "Chọn tập tin khác"
    );
    expect(selectAnotherButton).toBeDefined();

    act(() => {
      selectAnotherButton?.props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
    });

    expect(closeCheckingModalMock).toHaveBeenCalledTimes(1);
  });
});
