import * as React from "react";
import { act, create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { ResponsiveMode, setResponsiveMode, TextField, Dropdown, MessageBar, PrimaryButton } from "@fluentui/react";
import { readFileSync, existsSync } from "fs";
import { join } from "path";
import { PaginationControls } from "@core/ui/pagination";
import {
  FORM_FIELD_TYPES,
  type IFormFieldDefinition,
} from "@features/dynamicForms";
import { DynamicFieldRenderer } from "@features/dynamicForms/components/DynamicFieldRenderer/DynamicFieldRenderer";
import { FormTemplateCatalog } from "@features/dynamicForms/components/FormTemplateCatalog/FormTemplateCatalog";
import { FormTemplateDraftPanel } from "@features/dynamicForms/components/FormTemplateCatalog/FormTemplateDraftPanel";
import { FormTemplateHistoryPanel } from "@features/dynamicForms/components/FormTemplateHistoryPanel/FormTemplateHistoryPanel";
import { FrmManagementLayout } from "@features/dynamicForms/components/FrmManagementLayout/FrmManagementLayout";
import { RuntimeForm } from "@features/dynamicForms/components/DynamicFieldRenderer/RuntimeForm";
import { TemplatePreview } from "@features/dynamicForms/components/TemplatePreview/TemplatePreview";
import { TicketSamplePicker } from "@features/dynamicForms/components/TicketSamplePicker";
import {
  FRM_COMPACT_CONTAINER_MAX_WIDTH,
  FRM_RESPONSIVE_CHECKPOINTS,
  FRM_RESPONSIVE_QUERIES,
} from "@features/dynamicForms/components/responsiveContract";
import type { IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";
import type { IFrmTicketSample, ITicketSampleQueryPort } from "@features/dynamicForms/contracts/ITicketSampleQueryPort";

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
  setResponsiveMode(ResponsiveMode.large);
});

describe("DynamicForms - Components Suite", () => {
  describe("DynamicFieldRenderer", () => {
    it("renders each of the ten supported field types without constructing data dependencies", () => {
      FORM_FIELD_TYPES.forEach((type, index) => {
        const field: IFormFieldDefinition = {
          fieldCode: `Field${index}`,
          label: type,
          type,
          required: index % 2 === 0,
          displayOrder: index + 1,
          choices: type === "Choice" || type === "MultiChoice" ? ["A", "B"] : undefined,
        };
        const renderer = create(React.createElement(DynamicFieldRenderer, {
          field,
          value: undefined,
          onChange: jest.fn(),
        }));
        expect(renderer.root.findAllByProps({ label: type }).length).toBeGreaterThan(0);
        renderer.unmount();
      });
    });

    it("renders configured help text below Choice and MultiChoice controls", () => {
      (["Choice", "MultiChoice"] as const).forEach((type) => {
        const renderer = create(React.createElement(DynamicFieldRenderer, {
          field: {
            fieldCode: `${type}Help`,
            label: type,
            type,
            required: false,
            displayOrder: 1,
            choices: ["A", "B"],
            helpText: `Hướng dẫn ${type}`,
          },
          value: undefined,
          onChange: jest.fn(),
        }));
        expect(JSON.stringify(renderer.toJSON())).toContain(`Hướng dẫn ${type}`);
        renderer.unmount();
      });
    });

    it("applies the configured maximum length to text inputs", () => {
      const renderer = create(React.createElement(DynamicFieldRenderer, {
        field: {
          fieldCode: "ShortText",
          label: "Trường một ký tự",
          type: "SingleLine",
          required: false,
          displayOrder: 1,
          validation: { maxLength: 1 },
        },
        value: "",
        onChange: jest.fn(),
      }));
      expect(renderer.root.findByType(TextField).props.maxLength).toBe(1);
      renderer.unmount();
    });
  });

  describe("FormTemplateCatalogPagination", () => {
    const template: IFormTemplateVersion = {
      templateCode: "CLOSE-DEFAULT",
      name: "Đóng yêu cầu mặc định",
      action: "Close",
      scope: { type: "Default" },
      priority: 100,
      version: 1,
      status: "Published",
    };

    it("uses the shared core controls with the FRM page sizes", () => {
      const onPageSizeChange = jest.fn();
      const renderer = create(React.createElement(FormTemplateCatalog, {
        templates: [template],
        search: "",
        pageIndex: 1,
        pageSize: 10,
        totalPages: 1,
        totalItems: 1,
        onPageChange: jest.fn(),
        onPageSizeChange,
        onSearch: jest.fn(),
        onOpen: jest.fn(),
        onAdd: jest.fn(),
        onEmailTemplates: jest.fn(),
      }));

      const pagination = renderer.root.findByType(PaginationControls);
      expect(pagination.props.currentPage).toBe(1);
      expect(pagination.props.totalItems).toBe(1);
      expect(pagination.props.pageSizeOptions).toEqual([10, 20, 50]);
      expect(pagination.props.unit).toBe("biểu mẫu");
      renderer.unmount();
    });

    it("lets the core footer consume remaining card height when fewer than ten rows exist", () => {
      const stylesheet = readFileSync(join(
        process.cwd(),
        "src/features/dynamicForms/styles/FormTemplateCatalog.module.scss",
      ), "utf8");

      expect(stylesheet).toMatch(/\.catalogPage\s*\{[\s\S]*?min-height:\s*calc\(100vh - 220px\);/);
      expect(stylesheet).toMatch(/\.catalogCard\s*\{[\s\S]*?flex:\s*1 1 auto;/);
      expect(stylesheet).not.toMatch(/position:\s*(?:sticky|fixed);/);
    });

    it("configures responsive mobile toolbar filter items without excessive height or icon overlap", () => {
      const stylesheet = readFileSync(join(
        process.cwd(),
        "src/features/dynamicForms/styles/FormTemplateCatalog.module.scss",
      ), "utf8");

      expect(stylesheet).toMatch(/@include frm-mobile\s*\{[\s\S]*?padding-left:\s*38px\s*!important/);
      expect(stylesheet).toMatch(/@include frm-mobile\s*\{[\s\S]*?\.filterItem\s*\{[\s\S]*?flex:\s*0 0 auto;/);
      expect(stylesheet).toMatch(/@include frm-mobile\s*\{[\s\S]*?\.quickFilterControls\s*\{[\s\S]*?flex-direction:\s*column;/);
    });
  });

  describe("FormTemplateHistoryPanel", () => {
    const template = {
      id: 6,
      templateCode: "TMP01",
      name: "Biểu mẫu TMP01",
      action: "Close" as const,
      scope: { type: "Default" as const },
      priority: 100,
      version: 6,
      revisionLabel: "6.0",
      status: "Published" as const,
    };

    it("renders revision, status, author, time, and current marker", () => {
      const renderer = create(React.createElement(FormTemplateHistoryPanel, {
        template,
        revisions: [{
          versionId: 3072,
          revisionLabel: "6.0",
          created: "2026-08-10T02:00:00.000Z",
          createdBy: "Nguyễn Văn A",
          isCurrentVersion: true,
          template,
        }],
        isLoading: false,
        onDismiss: jest.fn(),
        onRetry: jest.fn(),
      }));
      const output = JSON.stringify(renderer.toJSON());
      expect(output).toContain("6.0");
      expect(output).toContain("Nguyễn Văn A");
      expect(output).toContain("Hiện tại");
      renderer.unmount();
    });

    it.each([
      { isLoading: true, error: undefined, text: "Đang tải" },
      { isLoading: false, error: "Không có quyền đọc lịch sử", text: "Không có quyền" },
    ])("renders loading and error states", ({ isLoading, error, text }) => {
      const renderer = create(React.createElement(FormTemplateHistoryPanel, {
        template,
        revisions: [],
        isLoading,
        error,
        onDismiss: jest.fn(),
        onRetry: jest.fn(),
      }));
      expect(JSON.stringify(renderer.toJSON())).toContain(text);
      renderer.unmount();
    });
  });

  describe("RuntimeForm", () => {
    it("supports native form submit and associates a finding with its field", () => {
      const onSubmit = jest.fn();
      const renderer = create(React.createElement(RuntimeForm, {
        form: {
          template: {
            templateCode: "CLOSE-DEFAULT",
            name: "Biểu mẫu đóng yêu cầu",
            action: "Close",
            scope: { type: "Default" },
            priority: 100,
            version: 1,
            status: "Published",
          },
          fields: [{
            fieldCode: "CustomerConfirmed",
            label: "Khách hàng xác nhận",
            type: "YesNo",
            required: true,
            displayOrder: 1,
            helpText: "Xác nhận trước khi gửi.",
          }],
        },
        answers: {},
        findings: [{
          fieldCode: "CustomerConfirmed",
          code: "REQUIRED",
          message: "Khách hàng xác nhận là bắt buộc.",
        }],
        onChange: jest.fn(),
        onSubmit,
      }));

      const form = renderer.root.findByType("form");
      const preventDefault = jest.fn();
      form.props.onSubmit({ preventDefault });

      expect(preventDefault).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledTimes(1);
      expect(form.props["aria-labelledby"]).toBe("frm-runtime-form-title");
      expect(renderer.root.findAllByProps({ role: "alert" }).length).toBeGreaterThanOrEqual(2);
      expect(JSON.stringify(renderer.toJSON())).toContain("bắt buộc");
      expect(renderer.root.findByProps({ id: "frm-field-CustomerConfirmed-details" })).toBeDefined();
      renderer.unmount();
    });
  });

  describe("TemplatePreview", () => {
    it("separates blocking findings from preview warnings", () => {
      const renderer = create(React.createElement(TemplatePreview, {
        title: "Xem trước email",
        preview: {
          subject: "Tiêu đề",
          body: "Nội dung",
          findings: [
            { code: "EMAIL_VARIABLE_NOT_ALLOWED", severity: "blocking", message: "Biến không được phép." },
            { code: "EMAIL_SAMPLE_VALUE_MISSING", severity: "warning", message: "Dữ liệu xem trước còn thiếu." },
          ],
        },
      }));

      const blocking = renderer.root.findByProps({ role: "alert" });
      const warning = renderer.root.findByProps({ role: "status" });
      expect(blocking.findByType("h3").children.join("")).toBe("Cần xử lý trước khi phát hành");
      expect(blocking.findByType("li").children.join("")).toBe("Biến không được phép.");
      expect(warning.findByType("h3").children.join("")).toBe("Cảnh báo xem trước");
      expect(warning.findByType("li").children.join("")).toBe("Dữ liệu xem trước còn thiếu.");
      renderer.unmount();
    });

    it("moves focus to blocking findings when publish validation requests it", () => {
      const focus = jest.fn();
      let renderer: ReturnType<typeof create>;
      act(() => {
        renderer = create(React.createElement(TemplatePreview, {
          title: "Xem trước email",
          focusOnBlockingFindings: true,
          preview: {
            subject: "",
            body: "",
            findings: [{ code: "EMAIL_SUBJECT_REQUIRED", severity: "blocking", message: "Nhập tiêu đề email." }],
          },
        }), {
          createNodeMock: (element) => element.type === "section" ? { focus } : null,
        });
      });

      expect(focus).toHaveBeenCalledTimes(1);
      expect(renderer.root.findByType("section").props.tabIndex).toBe(-1);
      renderer.unmount();
    });
  });

  describe("TicketSamplePicker", () => {
    it("loads Ticket detail before returning preview variables", async () => {
      const queueItem: IFrmTicketSample = {
        id: 12,
        ticketCode: "TSS-12",
        subject: "Queue item",
        statusKey: "Resolved",
      };
      const detail: IFrmTicketSample = {
        ...queueItem,
        description: "Mô tả lỗi",
        rootCause: "Nguyên nhân",
        resolution: "Giải pháp",
        assigneeName: "Nguyễn Văn Kỹ Sư",
      };
      const query: ITicketSampleQueryPort = {
        listSamples: jest.fn(async () => [queueItem]),
        getSample: jest.fn(async () => detail),
      };
      const onChange = jest.fn();
      let renderer: ReturnType<typeof create>;
      await act(async () => {
        renderer = create(React.createElement(TicketSamplePicker, {
          query,
          onChange,
          autoSelectFirst: false,
        }));
      });
      const picker = renderer!.root.findAllByType(Dropdown)
        .find((field) => field.props.label === "Phiếu yêu cầu thực tế dùng để xem trước")!;

      await act(async () => {
        picker.props.onChange(undefined, { key: "12" });
      });

      expect(query.getSample).toHaveBeenCalledWith(12);
      expect(onChange).toHaveBeenCalledWith(detail);
      renderer!.unmount();
    });
  });

  describe("FRM Responsive Contract", () => {
    it("defines the approved mobile, tablet, and desktop boundaries", () => {
      expect(FRM_RESPONSIVE_QUERIES).toEqual({
        mobile: "(max-width: 768px)",
        tablet: "(min-width: 769px) and (max-width: 1024px)",
        desktop: "(min-width: 1025px)",
      });
    });

    it("includes the required verification widths", () => {
      expect(FRM_RESPONSIVE_CHECKPOINTS.mobile).toEqual([320, 768]);
      expect(FRM_RESPONSIVE_CHECKPOINTS.tablet).toEqual([769, 1024]);
      expect(FRM_RESPONSIVE_CHECKPOINTS.desktop).toEqual([1025, 1440]);
      expect(FRM_COMPACT_CONTAINER_MAX_WIDTH).toBe(640);
    });

    it("implements all three ranges and container-aware rules in FRM stylesheets", () => {
      const styleDir = join(process.cwd(), "src/features/dynamicForms/styles");
     const paths = [
        join(styleDir, "DynamicForms.module.scss"),
        join(styleDir, "FrmManagementLayout.module.scss"),
        join(styleDir, "FormTemplateDesigner.module.scss"),
        join(styleDir, "EmailTemplateEditor.module.scss"),
        join(styleDir, "FormTemplateCatalog.module.scss"),
        join(styleDir, "TemplatePreview.module.scss"),
        join(styleDir, "PublishConfirmationDialog.module.scss"),
     ];

      const stylesheet = paths
        .filter((p) => existsSync(p))
        .map((p) => readFileSync(p, "utf8"))
        .join("\n");

      expect(stylesheet).toContain("@media (max-width: 768px)");
      expect(stylesheet).toContain("@media (min-width: 769px) and (max-width: 1024px)");
      expect(stylesheet).toContain("@media (min-width: 1025px)");
      expect(stylesheet).toContain(".compactShell");
    });
  });
});
