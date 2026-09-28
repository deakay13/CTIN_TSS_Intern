/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { initializeIcons, Pivot, PivotItem } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import ProjectDataImportPage from "@features/supportImport/pages/ProjectDataImportPage";
import { useProjectDataImportVM } from "@features/supportImport/viewmodels/useProjectDataImportVM";
import { saveAs } from "file-saver";
import type { IProjectDataImportDependencies } from "@features/supportImport/models/IProjectDataImportDependencies";

initializeIcons(undefined, { disableWarnings: true });

jest.mock("@core/ui/Modal", () => ({
  Modal: ({ isOpen, title, children, footer }: any) => isOpen ? <div role="dialog" aria-label={title}>{children}{footer}</div> : null,
}));

let mockCanImport = true;
let mockIsAccessLoading = false;
let mockViewportWidth = 1280;

jest.mock("@core/hooks", () => ({
  ...jest.requireActual("@core/hooks"),
  useIsMobile: (breakpoint = 768) => mockViewportWidth <= breakpoint,
}));

jest.mock("file-saver", () => ({ saveAs: jest.fn() }));

jest.mock("@features/supportImport/services/ProjectDataTemplateService", () => ({
  ProjectDataTemplateService: {
    create: jest.fn().mockResolvedValue({ blob: new Blob(), fileName: "CTIN_TSS_MauNhapDuLieuDuAn.xlsx" }),
  },
}));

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

const mockRegisterMobileActions = jest.fn();
jest.mock("@features/layout/dynamicActions", () => ({
  useRegisterMobileActions: (...args: any[]) => mockRegisterMobileActions(...args),
}));

jest.mock("@features/supportImport/viewmodels/useProjectDataImportVM", () => ({
  useProjectDataImportVM: jest.fn(),
}));

const mockedUseVM = useProjectDataImportVM as jest.MockedFunction<typeof useProjectDataImportVM>;

const createSampleRecord = (index: number) => ({
  sourceRow: index + 1,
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
  updatedDate: "",
});

describe("ProjectDataImportPage", () => {
  const dummyDependencies: IProjectDataImportDependencies = {
    importService: { importData: jest.fn() }, deviceAuditService: { audit: jest.fn(), createCsv: jest.fn() },
    previewService: { preview: jest.fn() },
    historyService: { list: jest.fn().mockResolvedValue({ items: [] }), read: jest.fn(), save: jest.fn() },
  };

  const defaultVmState: ReturnType<typeof useProjectDataImportVM> = {
    file: null,
    records: [],
    columnMapping: [],
    previewErrors: [],
    isWorking: false,
    isReady: false,
    canStartImport: true,
    comparisonRows: [],
    historyWarning: null,
    blockingComparisonIssueCount: 0,
    reviewRowCount: 0,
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
    deviceAuditResult: null,
    canExportAudit: true,
    isExportingAudit: false,
    auditExportError: null,
    exportDeviceAudit: jest.fn(),
    importPlan: null,
    isExportingHeld: false,
    exportError: null,
    exportHeldRows: jest.fn(),
    blockingDeviceIssueCount: 0,
    closeCheckingModal: jest.fn(),
    handleFileChange: jest.fn(),
    startImport: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCanImport = true;
    mockIsAccessLoading = false;
    mockViewportWidth = 1280;
    mockedUseVM.mockReturnValue({ ...defaultVmState });
  });

  it("renders upload dropzone by default", () => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          dependencies={dummyDependencies}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Chọn hoặc kéo thả tập tin vào đây");
    expect(rootText).toContain("Nhập dữ liệu");
  });

  it("hides header template action on mobile and registers mobile FAB actions", () => {
    mockViewportWidth = 375;
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage dependencies={dummyDependencies} />);
    });
    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).not.toContain("Tải file mẫu");
    expect(mockRegisterMobileActions).toHaveBeenCalledWith(
      "project-data-import",
      expect.arrayContaining([
        expect.objectContaining({ id: "project-import:select-file" }),
        expect.objectContaining({ id: "project-import:download-template" }),
      ]),
    );
  });

  it("loads history only after opening its tab and shows snapshot-save warnings", async () => {
    mockedUseVM.mockReturnValue({ ...defaultVmState, historyWarning: "Chưa lưu đầy đủ lịch sử." });
    let renderer!: ReactTestRenderer;
    await act(async () => { renderer = create(<ProjectDataImportPage dependencies={dummyDependencies} />); });
    expect(dummyDependencies.historyService.list).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer.toJSON())).toContain("Chưa lưu đầy đủ lịch sử.");
    const pivot = renderer.root.findByType(Pivot);
    await act(async () => { pivot.props.onLinkClick!(<PivotItem itemKey="history" />); });
    expect(dummyDependencies.historyService.list).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(renderer.toJSON())).toContain("Chưa có lịch sử nhập dữ liệu dự án.");
    renderer.unmount();
  });

  it("renders access denied error when user lacks MDM_IMPORT_EXECUTE permission", () => {
    mockCanImport = false;
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          dependencies={dummyDependencies}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Bạn không có quyền truy cập vào Nhập dữ liệu của hệ thống TSS.");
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
          dependencies={dummyDependencies}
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
          dependencies={dummyDependencies}
        />
      );
    });

    // Preview stats checking indicator
    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Dòng có thiết bị trên SharePoint: đang kiểm tra...");

    // ActionButton should be disabled and show "Đang đối soát dữ liệu..."
    const buttons = renderer.root.findAllByType("button");
    const confirmButton = buttons.find((b) =>
      b.props["aria-label"] === "Đang đối soát dữ liệu..."
    );
    expect(confirmButton).toBeDefined();
    expect(confirmButton?.props.disabled).toBe(true);
  });

  it("uses the total valid row count because existing devices still need their project associations processed", () => {
    const startImportMock = jest.fn();
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1), createSampleRecord(2), createSampleRecord(3)],
      columnMapping: [
        { field: "projectCode", label: "Mã dự án", matchedHeader: "ProjectCode" },
      ],
      previewErrors: [],
      isCheckingExisting: false,
      existingRowCount: 1,
      startImport: startImportMock,
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        <ProjectDataImportPage
          dependencies={dummyDependencies}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Dòng có thiết bị trên SharePoint: 1");
    expect(rootText).toContain("Xác nhận nhập (3 dòng)");

    const buttons = renderer.root.findAllByType("button");
    const confirmButton = buttons.find((b) =>
      b.props["aria-label"] === "Xác nhận nhập (3 dòng)"
    );
    expect(confirmButton).toBeDefined();
    expect(confirmButton?.props.disabled).toBe(false);

    // Preview confirmation must precede the consequential write.
    act(() => {
      confirmButton?.props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
    });
    expect(startImportMock).not.toHaveBeenCalled();
    expect(renderer.root.findByProps({ role: "dialog" })).toBeDefined();
    const finalConfirm = renderer.root.findByProps({ "aria-label": "Đồng ý nhập dữ liệu" });
    act(() => { finalConfirm.props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() }); });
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
          dependencies={dummyDependencies}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Xác nhận nhập (2 dòng)");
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
          dependencies={dummyDependencies}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Đạt kiểm tra cơ bản: 0");
    expect(rootText).toContain("Lỗi kiểm tra cơ bản: 1");

    const buttons = renderer.root.findAllByType("button");
    const confirmButton = buttons.find((b) =>
      b.props["aria-label"] === "Xác nhận nhập (0 dòng)"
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
          dependencies={dummyDependencies}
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
          dependencies={dummyDependencies}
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

  it.each([
    [600, "mobile"],
    [900, "tablet"],
    [1280, "desktop"],
  ])("renders the device audit result at the %s px layout checkpoint", async (width, layout) => {
    mockViewportWidth = width;
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1)],
      columnMapping: [{ field: "serialNumber", label: "Số serial", matchedHeader: "SerialNumber" }],
      existingRowCount: 1,
      deviceAuditResult: {
        excelRowCount: 1,
        excelSerialCount: 1,
        sharePointDeviceCount: 1,
        existingSourceRowCount: 1,
        devices: [],
        matchedDeviceCount: 0,
        affectedDeviceCount: 1,
        newDeviceCount: 0,
        sharePointOnlyDeviceCount: 0,
        attentionDeviceCount: 1,
        attentionIssueCount: 1,
        issues: [{
          code: "SHAREPOINT_MISSING_VALUE",
          serialNumber: "SN-1",
          sharePointId: 1,
          sourceRows: [2],
          field: "PartNumber",
          fieldLabel: "Mã linh kiện",
          excelValue: "PN-1",
          sharePointValue: "",
          suggestedValue: "PN-1",
          message: "Mã linh kiện đang trống trên SharePoint.",
        }],
      },
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage dependencies={dummyDependencies} />);
    });

    const auditSection = renderer.root.findByProps({ "aria-label": "Kết quả đối soát thiết bị" });
    expect(auditSection.props["data-audit-layout"]).toBe(layout);
    expect(auditSection.props.style.flexDirection).toBe(layout === "desktop" ? "row" : "column");
    expect(JSON.stringify(renderer.toJSON())).toContain("Phát hiện 1 thiết bị cần kiểm tra");

    const downloadButton = renderer.root.findByProps({ "aria-label": "Tải báo cáo đối soát Excel" });
    expect(downloadButton.props.className.includes("tss-import-full-action")).toBe(layout !== "desktop");

    if (layout === "desktop") {
      await act(async () => {
        await downloadButton.props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
      });
      expect(defaultVmState.exportDeviceAudit).toHaveBeenCalledTimes(1);
    }
  });

  it("blocks importing when the audit finds a serious Excel device issue", () => {
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1), createSampleRecord(2)],
      columnMapping: [{ field: "serialNumber", label: "Số serial", matchedHeader: "SerialNumber" }],
      existingRowCount: 0,
      blockingDeviceIssueCount: 1,
      reviewRowCount: 2,
      deviceAuditResult: {
        excelRowCount: 2,
        excelSerialCount: 1,
        sharePointDeviceCount: 0,
        existingSourceRowCount: 0,
        devices: [],
        matchedDeviceCount: 0,
        affectedDeviceCount: 1,
        newDeviceCount: 0,
        sharePointOnlyDeviceCount: 0,
        attentionDeviceCount: 1,
        attentionIssueCount: 1,
        issues: [{
          code: "EXCEL_CONFLICT",
          serialNumber: "SN-1",
          sourceRows: [2, 3],
          field: "DeviceName",
          fieldLabel: "Tên thiết bị",
          excelValue: "Thiết bị A | Thiết bị B",
          sharePointValue: "",
          suggestedValue: "",
          message: "Tên thiết bị có nhiều giá trị khác nhau trong Excel.",
        }],
      },
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage dependencies={dummyDependencies} />);
    });

    const blockingAlert = renderer.root.findByProps({ role: "alert" });
    expect(blockingAlert.children.join("")).toContain("Có 2 dòng cần xử lý; các dự án liên quan được tạm giữ.");
    const confirmButton = renderer.root.findByProps({ "aria-label": "Chưa thể nhập (2 dòng cần xử lý)" });
    expect(confirmButton.props.disabled).toBe(true);
  });

  it("does not show the warning banner for new devices and SharePoint-only devices — those are expected, not data problems", () => {
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1)],
      columnMapping: [{ field: "serialNumber", label: "Số serial", matchedHeader: "SerialNumber" }],
      existingRowCount: 0,
      deviceAuditResult: {
        excelRowCount: 1,
        excelSerialCount: 1,
        sharePointDeviceCount: 10536,
        existingSourceRowCount: 0,
        devices: [],
        matchedDeviceCount: 0,
        affectedDeviceCount: 10537,
        newDeviceCount: 1,
        sharePointOnlyDeviceCount: 10536,
        attentionDeviceCount: 0,
        attentionIssueCount: 0,
        issues: [
          {
            code: "SHAREPOINT_DEVICE_MISSING",
            serialNumber: "SN-1",
            sourceRows: [2],
            field: "SerialNumberNormalized",
            fieldLabel: "Số serial",
            excelValue: "SN-1",
            sharePointValue: "",
            suggestedValue: "SN-1",
            message: "Không tìm thấy thiết bị tương ứng trên SharePoint.",
          },
        ],
      },
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage dependencies={dummyDependencies} />);
    });

    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain("Đã kiểm tra 1 thiết bị, không phát hiện sai lệch.");
    expect(rendered).toContain("1 thiết bị chưa có trên SharePoint; dự kiến tạo sau khi xử lý lỗi và xác nhận nhập.");
    expect(rendered).toContain("10.536 thiết bị đã có trên SharePoint không xuất hiện trong file này.");
    expect(rendered).not.toContain("cần kiểm tra, gồm");
    const auditSection = renderer.root.findByProps({ "aria-label": "Kết quả đối soát thiết bị" });
    expect(auditSection.props.style.border).toBe("1px solid #9fd7aa");
  });

  it("automatically collapses column mapping when all columns match and allows toggle", () => {
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1) as any],
      columnMapping: [
        { field: "projectCode", label: "Mã dự án", matchedHeader: "Project Code" },
        { field: "serialNumber", label: "Số serial", matchedHeader: "Serial Number" },
      ],
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage dependencies={dummyDependencies} />);
    });

    const toggleButton = renderer.root.findByProps({ "aria-label": "Mở rộng ánh xạ cột" });
    expect(toggleButton).toBeTruthy();
    expect(JSON.stringify(renderer.toJSON())).toContain("Xem chi tiết");

    act(() => {
      toggleButton.props.onClick();
    });

    const expandedButton = renderer.root.findByProps({ "aria-label": "Thu gọn ánh xạ cột" });
    expect(expandedButton).toBeTruthy();
    expect(JSON.stringify(renderer.toJSON())).toContain("Thu gọn");
  });

  it("keeps column mapping expanded when any column is missing", () => {
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1) as any],
      columnMapping: [
        { field: "projectCode", label: "Mã dự án", matchedHeader: "Project Code" },
        { field: "serialNumber", label: "Số serial" },
      ],
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage dependencies={dummyDependencies} />);
    });

    const toggleButton = renderer.root.findByProps({ "aria-label": "Thu gọn ánh xạ cột" });
    expect(toggleButton).toBeTruthy();
    expect(JSON.stringify(renderer.toJSON())).toContain("Thu gọn");
  });

  it.each([
    [600, true],
    [900, false],
    [1280, false],
  ])("renders the sticky footer across responsive breakpoints at %s px", (width, isMobileLayout) => {
    mockViewportWidth = width;
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1), createSampleRecord(2)],
      importPlan: {
        eligibleRecords: [createSampleRecord(1) as any],
        eligibleProjectCount: 1,
        heldRows: [{ projectCode: "PRJ-2", projectName: "Project 2", sourceRows: [2], reasons: ["Thiếu serial"] }],
        heldProjectCount: 1,
      },
      canStartImport: true,
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage dependencies={dummyDependencies} />);
    });

    const stickyFooter = renderer.root.findByProps({ "aria-label": "Thao tác nhập dữ liệu" });
    expect(stickyFooter).toBeTruthy();
    expect(stickyFooter.props.className).toContain("tss-import-sticky-footer");

    const content = JSON.stringify(renderer.toJSON());
    expect(content).toContain("Đủ điều kiện:");
    expect(content).toContain("1 dòng");
    expect(content).toContain("Tạm giữ: 1 dòng");

    const actionButton = renderer.root.findByProps({ "aria-label": "Nhập 1 dòng đủ điều kiện" });
    expect(actionButton).toBeTruthy();
    if (isMobileLayout) {
      expect(actionButton.props.className).toContain("tss-import-full-action");
    } else {
      expect(actionButton.props.className).not.toContain("tss-import-full-action");
    }
  });
});
