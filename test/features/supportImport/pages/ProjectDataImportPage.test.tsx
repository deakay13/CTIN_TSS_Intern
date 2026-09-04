/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { initializeIcons } from "@fluentui/react";
import { act, create, ReactTestRenderer } from "react-test-renderer";
import ProjectDataImportPage from "@features/supportImport/pages/ProjectDataImportPage";
import { useProjectDataImportVM } from "@features/supportImport/viewmodels/useProjectDataImportVM";
import { saveAs } from "file-saver";
import { ProjectDeviceAuditService } from "@features/supportImport/services/ProjectDeviceAuditService";

initializeIcons(undefined, { disableWarnings: true });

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
});

describe("ProjectDataImportPage", () => {
  const dummySpHttpClient = {} as any;
  const dummySiteUrl = "https://example.sharepoint.com/sites/tss";
  const dummyDeviceAuditService = {} as ProjectDeviceAuditService;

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
    deviceAuditResult: null,
    deviceAuditArtifact: null,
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
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
          deviceAuditService={dummyDeviceAuditService}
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
          deviceAuditService={dummyDeviceAuditService}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Bạn không có quyền nhập dữ liệu danh mục dự án");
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
          deviceAuditService={dummyDeviceAuditService}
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
          deviceAuditService={dummyDeviceAuditService}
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
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
          deviceAuditService={dummyDeviceAuditService}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Đã có trên SharePoint: 1");
    expect(rootText).toContain("Xác nhận nhập (3 dòng)");

    const buttons = renderer.root.findAllByType("button");
    const confirmButton = buttons.find((b) =>
      b.props["aria-label"] === "Xác nhận nhập (3 dòng)"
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
          deviceAuditService={dummyDeviceAuditService}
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
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
          deviceAuditService={dummyDeviceAuditService}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Hợp lệ: 0");
    expect(rootText).toContain("Lỗi: 1");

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
          spHttpClient={dummySpHttpClient}
          siteUrl={dummySiteUrl}
          deviceAuditService={dummyDeviceAuditService}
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
          deviceAuditService={dummyDeviceAuditService}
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
      deviceAuditArtifact: {
        fileName: "doi-soat-thiet-bi.csv",
        mimeType: "text/csv;charset=utf-8",
        content: "\uFEFFMã lỗi",
      },
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage spHttpClient={dummySpHttpClient} siteUrl={dummySiteUrl} deviceAuditService={dummyDeviceAuditService} />);
    });

    const auditSection = renderer.root.findByProps({ "aria-label": "Kết quả đối soát thiết bị" });
    expect(auditSection.props["data-audit-layout"]).toBe(layout);
    expect(JSON.stringify(renderer.toJSON())).toContain("Phát hiện 1 thiết bị cần kiểm tra");

    if (layout === "desktop") {
      const downloadButton = renderer.root.findByProps({ "aria-label": "Tải báo cáo đối soát CSV" });
      await act(async () => {
        await downloadButton.props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
      });
      expect(saveAs).toHaveBeenCalledWith(expect.any(Blob), "doi-soat-thiet-bi.csv");
    }
  });

  it("blocks importing when the audit finds a serious Excel device issue", () => {
    mockedUseVM.mockReturnValue({
      ...defaultVmState,
      records: [createSampleRecord(1), createSampleRecord(2)],
      columnMapping: [{ field: "serialNumber", label: "Số serial", matchedHeader: "SerialNumber" }],
      existingRowCount: 0,
      blockingDeviceIssueCount: 1,
      deviceAuditResult: {
        excelRowCount: 2,
        excelSerialCount: 1,
        sharePointDeviceCount: 0,
        existingSourceRowCount: 0,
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
      deviceAuditArtifact: {
        fileName: "doi-soat-thiet-bi.csv",
        mimeType: "text/csv;charset=utf-8",
        content: "\uFEFFMã lỗi",
      },
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage spHttpClient={dummySpHttpClient} siteUrl={dummySiteUrl} deviceAuditService={dummyDeviceAuditService} />);
    });

    const blockingAlert = renderer.root.findByProps({ role: "alert" });
    expect(blockingAlert.children.join("")).toBe("Cần sửa 1 lỗi dữ liệu trong tập tin Excel trước khi nhập.");
    const confirmButton = renderer.root.findByProps({ "aria-label": "Không thể nhập (1 lỗi dữ liệu)" });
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
      deviceAuditArtifact: {
        fileName: "doi-soat-thiet-bi.csv",
        mimeType: "text/csv;charset=utf-8",
        content: "\uFEFFMã lỗi",
      },
    });

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(<ProjectDataImportPage spHttpClient={dummySpHttpClient} siteUrl={dummySiteUrl} deviceAuditService={dummyDeviceAuditService} />);
    });

    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain("Đã kiểm tra 1 thiết bị, không phát hiện sai lệch.");
    expect(rendered).toContain("1 thiết bị mới sẽ được tạo.");
    expect(rendered).toContain("10.536 thiết bị đã có trên SharePoint không xuất hiện trong file này.");
    expect(rendered).not.toContain("cần kiểm tra, gồm");
    const auditSection = renderer.root.findByProps({ "aria-label": "Kết quả đối soát thiết bị" });
    expect(auditSection.props.style.border).toBe("1px solid #9fd7aa");
  });
});
