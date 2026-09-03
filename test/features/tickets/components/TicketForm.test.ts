import * as React from "react";
import { act, create } from "react-test-renderer";
import { readFileSync } from "fs";
import { join } from "path";

import { TicketForm } from "@features/tickets/components/TicketForm/TicketForm";
import { TicketConfirmDialog } from "@features/tickets/components/TicketForm/TicketConfirmDialog";

jest.mock("@core/ui/buttons", () => ({
  ActionButton: () => null,
}));

jest.mock("@core/ui/fields", () => ({
  CustomTextField: (props: { label: string; value: string; trailingAction?: React.ReactNode; onChange(value: string): void }) => {
    const { trailingAction, ...controlProps } = props;
    const trailingLabel = React.isValidElement(trailingAction) ? trailingAction.props.label : undefined;
    return React.createElement("custom-text-field", { ...controlProps, "data-trailing-label": trailingLabel });
  },
  DropdownField: (props: { label: string; options: readonly unknown[]; onChange(value: string): void }) =>
    React.createElement("dropdown-field", props),
}));

jest.mock("@core/ui/InlineAlert", () => ({
  InlineAlert: (props: { message?: string }) => React.createElement("inline-alert", props),
}));

jest.mock("@features/tickets/components/TicketForm/TicketSerialPicker", () => ({
  TicketSerialPicker: (props: unknown) => React.createElement("serial-picker", { ...props as object, label: "Số sê-ri" }),
}));

describe("TicketForm", () => {
  it("starts the support scope with an editable serial dropdown before manual catalog fields", () => {
    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "",
        description: "",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        serial: "",
      },
      onSubmit: jest.fn(),
    }));

    const serialField = renderer.root.findByProps({ label: "Số sê-ri" });
    expect(serialField.props.label).toBe("Số sê-ri");
    expect(serialField.props.onCommit).toEqual(expect.any(Function));
    expect(renderer.root.findAllByProps({ "data-trailing-label": "Kiểm tra SN" })).toHaveLength(0);
    const labels = renderer.root.findAll((node) => typeof node.props.label === "string")
      .map((node) => node.props.label as string);
    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain("Nhập ít nhất 3 ký tự để lọc rồi chọn số sê-ri");
    expect(labels.indexOf("Số sê-ri")).toBeLessThan(labels.indexOf("Khách hàng"));
  });

  it("uses one full-width responsive surface at the approved layout checkpoints", () => {
    const stylesheet = readFileSync(
      join(process.cwd(), "src/features/tickets/styles/TicketForm.module.scss"),
      "utf8",
    );

    expect(stylesheet).toMatch(/\.form\s*\{[\s\S]*?width:\s*100%;/);
    expect(stylesheet).not.toMatch(/\.form\s*\{[\s\S]*?max-width:\s*1180px;/);
    expect(stylesheet).toMatch(/\.section\s*\{[\s\S]*?border:\s*0;[\s\S]*?border-bottom:/);
    expect(stylesheet).toContain("@media (max-width: 768px)");
    expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(stylesheet).toContain("@media (min-width: 1025px)");
    expect(stylesheet).toMatch(/\.grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/);
    expect(stylesheet).toMatch(/\.grid\s*\{\s*grid-template-columns:\s*1fr;/);
    expect(stylesheet).toMatch(/\.actions\s*\{\s*flex-direction:\s*column;/);
  });

  it("uses the BA-approved Tiêu đề label for the Subject field", () => {
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          description: "",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: undefined,
          supportProjectId: undefined,
          serial: "",
        },
        onSubmit: jest.fn(),
      }),
    );

    const subjectInput = renderer.root.findByProps({ "aria-label": "Tiêu đề" });
    expect(subjectInput.props.value).toBe("");
    expect(renderer.root.findAllByProps({ "aria-label": "Tóm tắt" })).toHaveLength(0);
  });

  it("uses Tiêu đề consistently in the create confirmation", () => {
    const renderer = create(React.createElement(TicketConfirmDialog, {
      isOpen: true,
      summary: { summary: "Sự cố kết nối" },
      onCancel: jest.fn(),
      onConfirm: jest.fn(),
    }));

    const text = renderer.root.findAllByType("th").map((node) => node.children.join(""));
    expect(text).toContain("Tiêu đề yêu cầu");
    expect(text).not.toContain("Tóm tắt yêu cầu");
  });

  it("shows field-level messages for each invalid input instead of browser-native validation", async () => {
    const onSubmit = jest.fn();
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          description: "",
          requesterEmail: "not-an-email",
          source: "Portal",
          customerId: undefined,
          supportProjectId: undefined,
          severityId: undefined,
          priority: undefined,
          severity: "Medium",
          serial: "",
        },
        supportProjects: [{ id: 10, label: "Project A" }],
        supportCustomers: [{ id: 20, label: "Customer A" }],
        onSubmit,
      }),
    );

    await act(async () => {
      renderer.root.findByType("form").props.onSubmit({ preventDefault: jest.fn() });
    });

    const rendered = JSON.stringify(renderer.toJSON());
    expect(renderer.root.findAllByType("li")).toHaveLength(0);
    expect(rendered).toContain("Vui lòng kiểm tra các trường:");
    expect(rendered).toContain("Vui lòng nhập tiêu đề yêu cầu.");
    expect(rendered).toContain("Vui lòng nhập số sê-ri thiết bị.");
    expect(rendered).toContain("mức độ nghiêm trọng");
    expect(rendered).toContain("mức ưu tiên");
    expect(rendered).toContain("loại phiếu");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("shows the expired Project label and Out of scope SLA warning", () => {
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "Thiết bị lỗi",
          description: "Mô tả",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: 20,
          supportProjectId: 10,
          severityId: 2,
          priority: "P2",
          ticketType: "Incident",
          serial: "",
        },
        supportCustomers: [{ id: 20, label: "VNPT" }],
        supportProjects: [{ id: 10, code: "PRJ-10", label: "Dự án 10", isActive: false }],
        onSubmit: jest.fn(),
      }),
    );

    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain("Dự án 10 (Hết hạn)");
    expect(rendered).toContain("Dự án đã hết hạn. Ticket sẽ áp dụng SLA Ngoài phạm vi.");
  });

  it("renders Out of scope as a display-only severity and keeps the persisted SLA identity", () => {
    const source = readFileSync(
      join(process.cwd(), "src/features/tickets/components/TicketForm/TicketForm.tsx"),
      "utf8",
    );
    const classificationSource = readFileSync(
      join(process.cwd(), "src/features/tickets/components/TicketForm/TicketClassificationFields.tsx"),
      "utf8",
    );

    expect(source).toContain("severityDisplayOverride={isOutOfScope ? OUT_OF_SCOPE_SEVERITY_LABEL : undefined}");
    expect(source).toContain("severityRequired={!isOutOfScope}");
    expect(classificationSource).toContain('role="status" aria-label="Mức độ nghiêm trọng"');
    expect(classificationSource).toContain("severityDisplayOverride");
  });

  it("renders a contextual Customer-Project warning inside the support scope", () => {
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "Thiết bị lỗi",
          description: "Mô tả",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: 20,
          supportProjectId: 10,
          serial: "",
        },
        supportCustomers: [{ id: 20, label: "VNPT" }],
        supportProjects: [{ id: 10, code: "PRJ-10", label: "Dự án 10", customerId: 20 }],
        scopeError: {
          message: "Dự án PRJ-10 không thuộc khách hàng VNPT. Vui lòng chọn lại dự án thuộc đúng khách hàng.",
          context: { scope: "Project", projectCode: "PRJ-10", customerName: "VNPT" },
        },
        onSubmit: jest.fn(),
      }),
    );

    expect(JSON.stringify(renderer.toJSON())).toContain("Dự án PRJ-10 không thuộc khách hàng VNPT");
  });

  it("reloads Project options for the Customer the user just selected", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 20, label: "Customer A" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 10, code: "PRJ-01", label: "PRJ-01 - Project A", customerId: 20, isActive: true }]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadSeverities: jest.fn().mockResolvedValue([{ id: 2, code: "SVRT-02", label: "Medium" }]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        severities: [{ id: 2, code: "SVRT-02", level: "Medium" }],
        issues: [],
      }),
      loadPriorities: jest.fn().mockResolvedValue([]),
      loadTicketTypes: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn().mockResolvedValue({ policyCode: "SLA-01" }),
    };
    const renderer = create(
      React.createElement(TicketForm, {
        initialValues: {
          summary: "",
          description: "",
          requesterEmail: "requester@ctin.vn",
          source: "Portal",
          customerId: undefined,
          supportProjectId: undefined,
          serial: "",
        },
        catalogAdapter: catalogAdapter as any,
        onSubmit: jest.fn(),
      }),
    );

    await act(async () => {
      const customerField = renderer.root.findAll((field) => typeof field.props.label === "string")
        .find((field) => field.props.label === "Khách hàng");
      customerField!.props.onChange("20");
      await Promise.resolve();
    });

    expect(catalogAdapter.loadProjects).toHaveBeenCalledWith(20);
    const projectField = renderer.root.findAll((field) => typeof field.props.label === "string")
      .find((field) => field.props.label === "Dự án");
    expect(projectField!.props.options).toEqual([
      { value: "10", label: "PRJ-01 - Project A" },
    ]);

    await act(async () => {
      projectField!.props.onChange("10");
      await Promise.resolve();
    });

    expect(catalogAdapter.loadProjectSlaCoverage).toHaveBeenCalledWith(10);
    expect(catalogAdapter.loadPriorities).toHaveBeenCalledTimes(1);
    expect(catalogAdapter.loadTicketTypes).toHaveBeenCalledTimes(1);
    expect(catalogAdapter.loadSupportTeams).not.toHaveBeenCalled();
  });

  it("renders classification and loads SLA-covered severities during Create", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 20, label: "Customer A" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 10, label: "Project A", customerId: 20, isActive: true }]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadSeverities: jest.fn().mockResolvedValue([{ id: 2, code: "SVRT-02", label: "Medium" }]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        preferredSeverityId: 2,
        severities: [
          { id: 2, code: "SVRT-02", level: "Medium" },
          { id: 3, code: "SVRT-03", level: "High" },
        ],
        issues: [],
      }),
      loadPriorities: jest.fn().mockResolvedValue([{ value: "P2", label: "P2" }]),
      loadTicketTypes: jest.fn().mockResolvedValue([{ value: "Incident", label: "Incident" }]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn().mockResolvedValue({
        state: "NotConfigured",
      }),
    };

    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Covered severity",
        description: "",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 1,
        priority: "P2",
        ticketType: "Incident",
        serial: "",
      },
      catalogAdapter: catalogAdapter as any,
      onSubmit: jest.fn(),
    }));

    await act(async () => {
      for (let index = 0; index < 12; index += 1) await Promise.resolve();
    });

    const severityField = renderer.root.findAll((field) => typeof field.props.label === "string")
      .find((field) => field.props.label === "Mức độ nghiêm trọng");
    expect(severityField!.props.options).toEqual([
      { value: "2", label: "Trung bình" },
      { value: "3", label: "Cao" },
    ]);
    expect(severityField!.props.value).toBe("2");
    expect(severityField!.props.disabled).toBe(false);
    expect(catalogAdapter.loadProjectSlaCoverage).toHaveBeenCalledWith(10);
    expect(catalogAdapter.loadPriorities).toHaveBeenCalledTimes(1);
    expect(catalogAdapter.loadTicketTypes).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(renderer.toJSON())).toContain("Thông tin dịch vụ và điều phối đề xuất");
  });

  it("shows an explicit loading state while resolving Project SLA severity coverage", () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([]),
      loadProjects: jest.fn().mockResolvedValue([]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadProjectSlaCoverage: jest.fn().mockReturnValue(new Promise(() => undefined)),
      loadPriorities: jest.fn().mockResolvedValue([]),
      loadTicketTypes: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn(),
    };

    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Loading coverage",
        description: "Loading coverage",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 99,
        serial: "",
      },
      catalogAdapter: catalogAdapter as any,
      onSubmit: jest.fn(),
    }));

    const severityField = renderer.root.findAll((field) => typeof field.props.label === "string")
      .find((field) => field.props.label === "Mức độ nghiêm trọng (Đang tải...)");
    expect(severityField).toBeDefined();
    expect(severityField!.props.placeholder).toBe("Đang tải mức độ nghiêm trọng...");
    expect(severityField!.props.value).toBe("");
    expect(severityField!.props.disabled).toBe(true);
    expect(JSON.stringify(renderer.toJSON())).toContain("Đang tải mức độ nghiêm trọng theo liên kết SLA của dự án...");
  });

  it("keeps the SLA preview pending until the mandatory serial is checked", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([]),
      loadProjects: jest.fn().mockResolvedValue([]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        severities: [],
        issues: [{ code: "NoMapping", message: "Project #10 has no valid SLA mapping." }],
      }),
      loadPriorities: jest.fn().mockResolvedValue([]),
      loadTicketTypes: jest.fn().mockResolvedValue([]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn(),
    };

    const renderer = create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Missing coverage",
        description: "Missing coverage",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 99,
        serial: "",
      },
      catalogAdapter: catalogAdapter as any,
      onSubmit: jest.fn(),
    }));

    await act(async () => {
      for (let index = 0; index < 8; index += 1) await Promise.resolve();
    });

    const severityField = renderer.root.findAll((field) => typeof field.props.label === "string")
      .find((field) => field.props.label === "Mức độ nghiêm trọng");
    expect(severityField!.props.options).toEqual([]);
    expect(severityField!.props.value).toBe("");
  });

  it("resolves ADM routing once classification and SLA are available", async () => {
    const catalogAdapter = {
      loadCustomers: jest.fn().mockResolvedValue([{ id: 20, code: "CUST-01", label: "Customer A" }]),
      loadProjects: jest.fn().mockResolvedValue([{ id: 10, code: "PRJ-01", label: "Project A", customerId: 20, isActive: true }]),
      loadDevices: jest.fn().mockResolvedValue([]),
      loadSeverities: jest.fn().mockResolvedValue([{ id: 2, code: "HIGH", label: "High" }]),
      loadProjectSlaCoverage: jest.fn().mockResolvedValue({
        projectId: 10,
        severities: [{ id: 2, code: "HIGH", level: "High" }],
        issues: [],
      }),
      loadPriorities: jest.fn().mockResolvedValue([{ value: "P2", label: "P2" }]),
      loadTicketTypes: jest.fn().mockResolvedValue([{ value: "Incident", label: "Incident" }]),
      loadSupportTeams: jest.fn().mockResolvedValue([]),
      resolveSlaConfiguration: jest.fn().mockResolvedValue({
        policyCode: "SLA-01",
        policyRevisionLabel: "1.0",
        responseMinutes: 30,
        resolutionMinutes: 480,
      }),
    };
    const routingAdapter = {
      suggestTeam: jest.fn().mockResolvedValue({
        suggestedTeam: {
          teamId: 7,
          teamCode: "TEAM-NET",
          teamName: "Network Support",
          totalScore: 90,
          highestPriority: 10,
          matchReasons: ["Khớp Khách hàng: CUST-01"],
        },
        rankedTeams: [],
        isConflict: false,
        requiresManualDispatch: false,
      }),
    };

    create(React.createElement(TicketForm, {
      initialValues: {
        summary: "Routing preview",
        description: "Verify routing settles",
        requesterEmail: "requester@ctin.vn",
        source: "Portal",
        customerId: 20,
        supportProjectId: 10,
        severityId: 2,
        priority: "P2",
        ticketType: "Incident",
        serial: "",
      },
      catalogAdapter: catalogAdapter as any,
      routingAdapter: routingAdapter as any,
      onSubmit: jest.fn(),
    }));

    await act(async () => {
      for (let index = 0; index < 12; index += 1) await Promise.resolve();
    });

    expect(routingAdapter.suggestTeam).toHaveBeenCalledTimes(1);
    expect(routingAdapter.suggestTeam).toHaveBeenCalledWith(expect.objectContaining({
      customerKey: "CUST-01",
      projectKey: "PRJ-01",
      severity: "HIGH",
      slaKey: "SLA-01",
    }));
  });

  describe("TicketAttachmentField", () => {
    it("renders full dropzone when no attachments exist", () => {
      const { TicketAttachmentField } = require("@features/tickets/components/TicketForm/TicketAttachmentField");
      const renderer = create(
        React.createElement(TicketAttachmentField, {
          attachments: [],
          onChangeAttachments: jest.fn(),
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Kéo thả tệp vào đây hoặc");
      expect(json).toContain("Chọn tệp từ máy tính");
      expect(json).toContain("Hỗ trợ tài liệu, hình ảnh và nhật ký hệ thống (tối đa 10 MB)");
      expect(json).not.toContain("Kéo thả thêm tệp hoặc Bấm vào đây để chọn thêm...");
    });

    it("renders chips and compact dropzone when attachments exist", () => {
      const { TicketAttachmentField } = require("@features/tickets/components/TicketForm/TicketAttachmentField");
      const onChangeAttachments = jest.fn();
      const renderer = create(
        React.createElement(TicketAttachmentField, {
          attachments: [
            { id: "intake_att_1", name: "Bang-Thac-Si-Quan-Tri-Kinh-Doanh-MBA.webp", size: 45260, status: "ready", isExisting: true },
            { id: "intake_att_2", name: "PDF 2.0 image with BPC.pdf", size: 9011, status: "ready", isExisting: true },
          ],
          onChangeAttachments,
        }),
      );

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Tệp đính kèm hiện có (2):");
      expect(json).toContain("Bang-Thac-Si-Quan-Tri-Kinh-Doanh-MBA.webp");
      expect(json).toContain("PDF 2.0 image with BPC.pdf");
      expect(json).toContain("Kéo thả thêm tệp hoặc Bấm vào đây để chọn thêm...");
      expect(json).toContain("(Tối đa 10 MB)");

      // Test remove button
      const removeButtons = renderer.root.findAllByProps({ "aria-label": "Xóa Bang-Thac-Si-Quan-Tri-Kinh-Doanh-MBA.webp" });
      expect(removeButtons.length).toBeGreaterThan(0);
      removeButtons[0].props.onClick({ stopPropagation: jest.fn() });
      expect(onChangeAttachments).toHaveBeenCalledWith([
        { id: "intake_att_2", name: "PDF 2.0 image with BPC.pdf", size: 9011, status: "ready", isExisting: true },
      ]);
    });

    it("rejects attachments outside the shared Worklog policy", () => {
      const { TicketAttachmentField } = require("@features/tickets/components/TicketForm/TicketAttachmentField");
      const onChangeAttachments = jest.fn();
      const renderer = create(
        React.createElement(TicketAttachmentField, {
          attachments: [],
          onChangeAttachments,
        }),
      );
      const fileInput = renderer.root.findByProps({ type: "file" });
      const largeFile = {
        name: "large.pdf",
        size: 10 * 1024 * 1024 + 1,
        type: "application/pdf",
      } as File;

      fileInput.props.onChange({ target: { files: [largeFile] } });

      expect(onChangeAttachments).not.toHaveBeenCalled();
      expect(JSON.stringify(renderer.toJSON())).toContain("large.pdf: kích thước vượt quá giới hạn 10 MB");
    });
  });

  describe("TicketSystemResolutionCard", () => {
    it("renders placeholder when data is not enough", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: { hasEnoughData: false },
        }),
      );
      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Thông tin dịch vụ và điều phối đề xuất");
      expect(json).toContain("Chính sách dịch vụ và nhóm hỗ trợ đề xuất sẽ được xác định sau khi chọn");
    });

    it("renders two-panel layout, elevated status pill, SLA badge, and monospace serial tag", () => {
      const { TicketSystemResolutionCard } = require("@features/tickets/components/TicketForm/TicketSystemResolutionCard");
      const renderer = create(
        React.createElement(TicketSystemResolutionCard, {
          resolution: {
            hasEnoughData: true,
            customerName: "Khách hàng kiểm thử CTIN",
            projectName: "Dự án kiểm thử CTIN",
            deviceName: "SFP GE module - ONS Family",
            serialNumber: "AGM1903J0CX",
            slaName: "VNPT-CRITICAL",
            firstResponseTarget: "Hạn 17:29:03 23/8/2026",
            resolutionTarget: "Hạn 18:00:00 7/10/2026",
            recommendedTeam: "Đội hỗ trợ #7",
            isProjectActive: true,
            routingRecommendation: {
              suggestedTeam: {
                teamId: 7,
                totalScore: 0,
                highestPriority: 10,
                matchReasons: ["Quy tắc điều hướng mặc định (dự phòng)"],
              },
            },
          },
        }),
      );

      const statusPill = renderer.root.findByProps({ "data-testid": "service-status-pill" });
      expect(statusPill).toBeDefined();

      const serialSpan = renderer.root.findByProps({ title: "Số Serial" });
      expect(serialSpan.props.children).toBe("AGM1903J0CX");

      const json = JSON.stringify(renderer.toJSON());
      expect(json).toContain("Phạm vi & Thiết bị");
      expect(json).toContain("Cam kết SLA & Điều phối");
      expect(json).toContain("VNPT-CRITICAL");
      expect(json).toContain("Đang hoạt động");
      expect(json).toContain("Chưa khớp tiêu chí tự động cụ thể. Đề xuất Đội mặc định để quản trị viên điều phối thủ công.");
    });
  });
});
