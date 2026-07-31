import * as React from "react";
import { act, create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { Dropdown, ResponsiveMode, setResponsiveMode } from "@fluentui/react";
import {
  EMAIL_VARIABLE_WHITELIST,
  type IEmailTemplateVersion,
} from "@features/dynamicForms/models/emailTemplate";
import { EmailTemplateEditor } from "@features/dynamicForms/components/EmailTemplateEditor/EmailTemplateEditor";

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
  setResponsiveMode(ResponsiveMode.large);
});

const TEMPLATE: IEmailTemplateVersion = {
  templateType: "Closure",
  version: 1,
  status: "Draft",
  scope: { type: "Project", valueKey: "PRJ-001" },
  priority: 10,
  subject: "Đóng {{TicketNumber}}",
  body: "{{ClosureEvidence}}",
};

describe("EmailTemplateEditor", () => {
  it("uses only the evidence-backed plain text fields and whitelist", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      previewSamples: [{ key: "standard", text: "Ticket mẫu TSS-001" }],
      selectedPreviewSampleKey: "standard",
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onCreateNextDraft: jest.fn(),
      onPreviewSampleChange: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Tiêu đề email");
    expect(output).toContain("Nội dung email");
    expect(output).toContain("Phạm vi áp dụng");
    expect(output).toContain("Giá trị phạm vi");
    expect(output).toContain("Độ ưu tiên");
    expect(output).toContain("Trạng thái");
    expect(output).toContain("Dữ liệu xem trước");
    expect(output).toContain("PRJ-001");
    const templateDropdown = renderer.root.findAllByType(Dropdown)
      .find((dropdown) => dropdown.props.label === "Loại mẫu email");
    expect(templateDropdown?.props.options[0].text)
      .toContain("v1");
    const previewSampleDropdown = renderer.root.findAllByType(Dropdown)
      .find((dropdown) => dropdown.props.label === "Dữ liệu xem trước");
    expect(previewSampleDropdown?.props.options).toContainEqual({
      key: "standard",
      text: "Ticket mẫu TSS-001",
    });

    const toggleButton = renderer.root.findAll((node) =>
      node.props.text === "Hiện danh sách biến có thể chèn" &&
      typeof node.props.onClick === "function")[0];
    act(() => {
      toggleButton.props.onClick();
    });

    const expandedOutput = JSON.stringify(renderer.toJSON());
    EMAIL_VARIABLE_WHITELIST.forEach((variable) => {
      expect(expandedOutput).toContain(`{{${variable}}}`);
    });
    expect(output).not.toContain("Tạo bản nháp phiên bản mới");
    expect(output).not.toContain("Gửi thử");
    expect(output).not.toContain("Rich text");
    renderer.unmount();
  });

  it("starts a selected Email Template type from the Add entry point", () => {
    const onStartDraft = jest.fn();
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      previewSamples: [{ key: "standard", text: "Ticket mẫu" }],
      selectedPreviewSampleKey: "standard",
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft,
      onCreateNextDraft: jest.fn(),
      onPreviewSampleChange: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const button = (text: string) => renderer.root.findAll((node) =>
      node.props.text === text && typeof node.props.onClick === "function")[0];
    act(() => {
      button("Thêm mẫu email").props.onClick();
    });
    act(() => {
      button("Tiếp tục").props.onClick();
    });
    expect(onStartDraft).toHaveBeenCalledWith("Acknowledgement");
    renderer.unmount();
  });

  it("offers a next Draft action for a Published Email Template", () => {
    const onCreateNextDraft = jest.fn();
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [{ ...TEMPLATE, status: "Published" }],
      selected: { ...TEMPLATE, status: "Published" },
      previewSamples: [{ key: "standard", text: "Ticket mẫu" }],
      selectedPreviewSampleKey: "standard",
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onCreateNextDraft,
      onPreviewSampleChange: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const nextDraftButton = renderer.root.findAll((node) =>
      node.props.text === "Tạo bản nháp phiên bản mới" &&
      typeof node.props.onClick === "function")[0];
    nextDraftButton.props.onClick();
    expect(onCreateNextDraft).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(renderer.toJSON())).not.toContain("Lưu bản nháp");
    renderer.unmount();
  });

  it("exposes the Add Email Template region state to assistive technology", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      previewSamples: [{ key: "standard", text: "Ticket mẫu" }],
      selectedPreviewSampleKey: "standard",
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onCreateNextDraft: jest.fn(),
      onPreviewSampleChange: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const addButton = renderer.root.findAll((node) =>
      node.props.text === "Thêm mẫu email")[0];
    expect(addButton.props["aria-expanded"]).toBe(false);
    act(() => addButton.props.onClick());
    expect(renderer.root.findAll((node) =>
      node.props.text === "Thêm mẫu email")[0].props["aria-expanded"]).toBe(true);
    expect(renderer.root.findByProps({
      id: "frm-email-start-draft",
    }).props.role).toBe("region");
    renderer.unmount();
  });

  it("hides the Publish button when canPublish is false even for Draft status", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      previewSamples: [{ key: "standard", text: "Ticket mẫu" }],
      selectedPreviewSampleKey: "standard",
      canPublish: false,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onCreateNextDraft: jest.fn(),
      onPreviewSampleChange: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Lưu bản nháp");
    expect(output).not.toContain("Phát hành");
    renderer.unmount();
  });
});
