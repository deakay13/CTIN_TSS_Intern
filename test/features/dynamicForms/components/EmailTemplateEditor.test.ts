import * as React from "react";
import { act, create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { Dropdown, ResponsiveMode, setResponsiveMode, TextField } from "@fluentui/react";
import {
  EMAIL_VARIABLE_WHITELIST,
  type IEmailTemplate,
} from "@features/dynamicForms/models/emailTemplate";
import { EmailTemplateEditor } from "@features/dynamicForms/components/EmailTemplateEditor/EmailTemplateEditor";

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
  setResponsiveMode(ResponsiveMode.large);
  (global as unknown as { window: Window }).window = {
    setTimeout,
    clearTimeout,
  } as unknown as Window;
});

const TEMPLATE: IEmailTemplate = {
  id: 17,
  name: "Thông báo đóng dự án",
  templateType: "Closure",
  status: "Draft",
  scope: { type: "Project", valueKey: "PRJ-001" },
  priority: 10,
  subject: "Đóng {{TicketNumber}}",
  body: "{{Resolution}}",
};

describe("EmailTemplateEditor", () => {
  it("uses only the evidence-backed plain text fields and whitelist", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Tiêu đề email");
    expect(output).toContain("Nội dung email");
    expect(output).toContain("Phạm vi áp dụng");
    expect(output).toContain("Loại mẫu email");
    expect(output).toContain("Độ ưu tiên");
    expect(output).toContain("Trạng thái");
    expect(output).not.toContain("Ticket mẫu TSS-001");
    expect(output).toContain("PRJ-001");
    const templateDropdown = renderer.root.findAllByType(Dropdown)
      .find((dropdown) => dropdown.props.label === "Tìm hoặc chọn mẫu email");
    expect(templateDropdown?.props.options[0].text)
      .toContain("Thông báo đóng dự án");
    expect(templateDropdown?.props.options[0].text)
      .not.toContain("v1");
    expect(renderer.root.findAllByType(Dropdown)
      .find((dropdown) => dropdown.props.label === "Dữ liệu xem trước"))
      .toBeUndefined();

    const toggleButton = renderer.root.findAll((node) =>
      node.props.text === `Hiện biến có thể chèn (${EMAIL_VARIABLE_WHITELIST.length})` &&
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

  it("inserts a whitelisted variable at the selected Subject position", () => {
    const onChange = jest.fn();
    const selected = { ...TEMPLATE, subject: "Hello " };
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [selected],
      selected,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange,
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const button = (text: string) => renderer.root.findAll((node) =>
      node.props.text === text && typeof node.props.onClick === "function")[0];
    act(() => button(`Hiện biến có thể chèn (${EMAIL_VARIABLE_WHITELIST.length})`).props.onClick());

    const subjectField = renderer.root.findAllByType(TextField)
      .find((field) => field.props.label === "Tiêu đề email");
    act(() => {
      subjectField?.props.onFocus({
        currentTarget: { value: "Hello ", selectionStart: 6, selectionEnd: 6 },
      });
    });
    const insertButton = renderer.root.findByProps({
      ariaLabel: "Chèn biến {{Status}} vào Tiêu đề email",
    });
    act(() => insertButton.props.onClick());

    expect(onChange).toHaveBeenCalledWith({ subject: "Hello {{Status}}" });
    renderer.unmount();
  });

  it("presents lifecycle status as a read-only text badge with priority guidance", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [{ ...TEMPLATE, status: "Published" }],
      selected: { ...TEMPLATE, status: "Published" },
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Mẫu email");
    expect(output).toContain("Thông tin kỹ thuật");
    expect(output).toContain("Đã phát hành");
    const fields = renderer.root.findAllByType(TextField);
    expect(fields.find((field) => field.props.label === "Tên mẫu email"))
      .toBeUndefined();
    expect(output).toContain("#17");
    expect(output).toContain(`Xem danh sách biến (${EMAIL_VARIABLE_WHITELIST.length})`);
    expect(output).toContain("chỉ dùng để xem trước và không thể chỉnh sửa");
    renderer.unmount();
  });

  it("starts a selected Email Template type from the Add entry point", () => {
    const onStartDraft = jest.fn(() => true);
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft,
      onArchive: jest.fn(),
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
    const nameField = renderer.root.findAllByType(TextField)
      .find((field) => field.props.label === "Tên mẫu email");
    const scopeField = renderer.root.findAllByType(Dropdown)
      .find((field) => field.props.label === "Phạm vi áp dụng");
    expect(scopeField?.props.required).not.toBe(true);
    expect(JSON.stringify(renderer.toJSON()))
      .not.toContain("Áp dụng khi không có mẫu cụ thể hơn.");
    act(() => {
      nameField?.props.onChange(undefined, "  Xác nhận tiếp nhận mới  ");
    });
    act(() => {
      button("Tiếp tục soạn nội dung").props.onClick();
    });
    expect(onStartDraft).toHaveBeenCalledWith("Xác nhận tiếp nhận mới", "Acknowledgement", {
      type: "Default",
      valueKey: undefined,
    });
    renderer.unmount();
  });

  it("keeps the Add form open when starting the Draft is rejected", () => {
    const onStartDraft = jest.fn(() => false);
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft,
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));
    const buttons = renderer.root.findAll((node) =>
      typeof node.props.onClick === "function");
    act(() => buttons.find((node) => node.props.iconProps?.iconName === "Add")?.props.onClick());
    const nameField = renderer.root.findAllByType(TextField)
      .find((field) => field.props.required === true && field.props.maxLength === 255);
    act(() => nameField?.props.onChange(undefined, "Duplicate identity"));
    const continueButton = renderer.root.findAll((node) =>
      node.props.primary === true &&
      !node.props.iconProps &&
      typeof node.props.onClick === "function")[0];
    act(() => continueButton.props.onClick());

    expect(onStartDraft).toHaveBeenCalled();
    expect(renderer.root.findAll((node) =>
      node.props.id === "frm-email-start-draft")).toHaveLength(1);
    renderer.unmount();
  });

  it("does not present a local unsaved template as a saved Draft", () => {
    const unsaved: IEmailTemplate = { ...TEMPLATE, id: undefined };
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [],
      selected: unsaved,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(() => true),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const templatePicker = renderer.root.findAllByType(Dropdown)
      .find((field) => field.props.label === "Tìm hoặc chọn mẫu email");
    const statusField = renderer.root.findAll((node) =>
      typeof node.props.className === "string" &&
      node.props.className.includes("statusField"))[0];

    expect(templatePicker?.props.options[0].text).not.toContain("Bản nháp");
    expect(statusField.findAll((node) =>
      node.children.includes("Bản nháp"))).toHaveLength(0);
    renderer.unmount();
  });

  it("blocks starting a Draft until a valid name is entered", () => {
    const onStartDraft = jest.fn();
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft,
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));
    const button = (text: string) => renderer.root.findAll((node) =>
      node.props.text === text && typeof node.props.onClick === "function")[0];
    act(() => button("Thêm mẫu email").props.onClick());
    const continueButton = button("Tiếp tục soạn nội dung");
    expect(continueButton.props.disabled).toBe(true);
    expect(onStartDraft).not.toHaveBeenCalled();
    renderer.unmount();
  });

  it("offers Archive only for a Published template with permission", () => {
    const onArchive = jest.fn();
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [{ ...TEMPLATE, status: "Published" }],
      selected: { ...TEMPLATE, status: "Published" },
      canArchive: true,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive,
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const archiveButton = renderer.root.findAll((node) =>
      node.props.text === "Lưu trữ" &&
      typeof node.props.onClick === "function")[0];
    archiveButton.props.onClick();
    expect(onArchive).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(renderer.toJSON())).not.toContain("Lưu bản nháp");
    renderer.unmount();
  });

  it("hides Archive when permission is unavailable", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [{ ...TEMPLATE, status: "Published" }],
      selected: { ...TEMPLATE, status: "Published" },
      canArchive: false,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    expect(JSON.stringify(renderer.toJSON()))
      .not.toContain("Tạo bản nháp phiên bản mới");
    renderer.unmount();
  });

  it("exposes the Add Email Template region state to assistive technology", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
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
      canPublish: false,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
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

  it("offers creating an edit Draft for a Published template", () => {
    const onCreateEditDraft = jest.fn();
    const published = { ...TEMPLATE, status: "Published" as const };
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [published],
      selected: published,
      canCreateEditDraft: true,
      onCreateEditDraft,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const editButton = renderer.root.findAll((node) =>
      node.props.text === "Tạo bản nháp chỉnh sửa" &&
      typeof node.props.onClick === "function")[0];
    act(() => editButton.props.onClick());
    expect(onCreateEditDraft).toHaveBeenCalledTimes(1);
    renderer.unmount();
  });

  it("keeps Published and edit Draft options distinct by SharePoint ID", () => {
    const published = { ...TEMPLATE, status: "Published" as const };
    const editDraft = {
      ...TEMPLATE,
      id: 18,
      name: `${TEMPLATE.name} - chỉnh sửa`,
    };
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [published, editDraft],
      selected: editDraft,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));
    const templatePicker = renderer.root.findAllByType(Dropdown)
      .find((field) => field.props.label === "Tìm hoặc chọn mẫu email");

    expect(templatePicker?.props.options).toHaveLength(2);
    expect(templatePicker?.props.options.map((option: { key: string }) => option.key))
      .toEqual(expect.arrayContaining(["EMAIL-ID::17", "EMAIL-ID::18"]));
    renderer.unmount();
  });

  it("allows publish without preview and disables Save until the Draft changes", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      canPreview: false,
      canPublish: true,
      isDirty: false,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const saveButton = renderer.root.findAll((node) =>
      node.props.text === "Lưu bản nháp")[0];
    const publishButton = renderer.root.findAll((node) =>
      node.props.text === "Phát hành")[0];
    expect(saveButton.props.disabled).toBe(true);
    expect(publishButton.props.disabled).toBe(false);

    renderer.update(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      canPreview: false,
      canPublish: true,
      isDirty: true,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));
    expect(renderer.root.findAll((node) =>
      node.props.text === "Lưu bản nháp")[0].props.disabled).toBe(false);
    renderer.unmount();
  });

  it("shows validation next to the affected Email fields", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: { ...TEMPLATE, subject: "", body: "" },
      findings: [
        { code: "SUBJECT", severity: "blocking", message: "Nhập tiêu đề email.", fieldCode: "Subject" },
        { code: "BODY", severity: "blocking", message: "Nhập nội dung email.", fieldCode: "Body" },
      ],
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));
    const fields = renderer.root.findAllByType(TextField);
    expect(fields.find((field) => field.props.label === "Tiêu đề email")?.props.errorMessage)
      .toBe("Nhập tiêu đề email.");
    expect(fields.find((field) => field.props.label === "Nội dung email")?.props.errorMessage)
      .toBe("Nhập nội dung email.");
    renderer.unmount();
  });

  it("keeps a permitted Draft publish action visible but disabled after blocking validation", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      findings: [{
        code: "EMAIL_SCOPE_VALUE_INACTIVE",
        severity: "blocking",
        fieldCode: "ScopeValueKey",
        message: "Giá trị phạm vi không tồn tại hoặc không còn hoạt động.",
      }],
      canPublish: true,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const publishButton = renderer.root.findAll((node) =>
      node.props.text === "Phát hành" &&
      typeof node.props.onClick === "function")[0];
    expect(publishButton.props.disabled).toBe(true);
    expect(JSON.stringify(renderer.toJSON()))
      .toContain("Thay đổi chưa được lưu");
    renderer.unmount();
  });

  it("keeps a blank priority empty so validation can reject it instead of converting it to zero", () => {
    const onChange = jest.fn();
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange,
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const priorityField = renderer.root.findAllByType(TextField)
      .find((field) => field.props.label === "Độ ưu tiên");
    act(() => {
      priorityField?.props.onChange(undefined, "");
    });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      priority: expect.any(Number),
    }));
    expect(Number.isNaN(onChange.mock.calls[0][0].priority)).toBe(true);
    renderer.unmount();
  });

  it("displays validation summary banner when multiple blocking findings occur", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: { ...TEMPLATE, subject: "", body: "" },
      findings: [
        { code: "ERR_1", severity: "blocking", message: "Tiêu đề không được để trống.", fieldCode: "Subject" },
        { code: "ERR_2", severity: "blocking", message: "Nội dung không được để trống.", fieldCode: "Body" },
      ],
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Vui lòng kiểm tra và sửa 2 lỗi sau:");
    expect(output).toContain("Tiêu đề không được để trống.");
    expect(output).toContain("Nội dung không được để trống.");
    renderer.unmount();
  });

  it("inserts variable from quick chip bar into body", () => {
    const onChange = jest.fn();
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: { ...TEMPLATE, body: "Xin chào " },
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange,
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const bodyField = renderer.root.findAllByType(TextField)
      .find((field) => field.props.label === "Nội dung email");
    act(() => {
      bodyField?.props.onFocus({
        currentTarget: { value: "Xin chào ", selectionStart: 9, selectionEnd: 9 },
      });
    });

    const quickChip = renderer.root.findByProps({
      title: "Chèn biến {{RequesterName}} vào Nội dung email",
    });
    act(() => quickChip.props.onClick());

    expect(onChange).toHaveBeenCalledWith({ body: "Xin chào {{RequesterName}}" });
    renderer.unmount();
  });

  it("renders preview validation success indicator when preview is free of findings", () => {
    const renderer = create(React.createElement(EmailTemplateEditor, {
      templates: [TEMPLATE],
      selected: TEMPLATE,
      preview: {
        subject: "Tiêu đề đã render",
        body: "Nội dung đã render",
        findings: [],
      },
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onStartDraft: jest.fn(),
      onArchive: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Nội dung email hợp lệ, tất cả biến đã khớp dữ liệu thực tế.");
    renderer.unmount();
  });
});

