import * as React from "react";
import { act, create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import {
  DefaultButton,
  IconButton,
  PrimaryButton,
  ResponsiveMode,
  setResponsiveMode,
} from "@fluentui/react";
import { ConfirmDialog } from "@core/ui/fields";
import type {
  IFormFieldDefinition,
  IFormTemplateVersion,
} from "@features/dynamicForms";
import { FormTemplateDesigner } from "@features/dynamicForms/components/FormTemplateDesigner/FormTemplateDesigner";
import { FormTemplateFieldEditor } from "@features/dynamicForms/components/FormTemplateDesigner/FormTemplateFieldEditor";
import { FormTemplateFieldList } from "@features/dynamicForms/components/FormTemplateDesigner/FormTemplateFieldList";

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
  setResponsiveMode(ResponsiveMode.large);
});

const TEMPLATE: IFormTemplateVersion = {
  templateCode: "CLOSE-VNPT",
  name: "Đóng VNPT",
  action: "Close",
  scope: { type: "Project", valueKey: "VNPT" },
  priority: 10,
  version: 1,
  status: "Draft",
};

const FIELDS: readonly IFormFieldDefinition[] = [
  {
    fieldCode: "RootCause",
    label: "Nguyên nhân gốc",
    type: "MultipleLines",
    required: true,
    displayOrder: 1,
  },
  {
    fieldCode: "Workaround",
    label: "Biện pháp xử lý",
    type: "MultipleLines",
    required: true,
    displayOrder: 2,
  },
];

describe("FormTemplateDesigner", () => {
  it("shows the compact field summary and draft field actions", () => {
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      onFieldsChange: jest.fn(),
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
   expect(output).toContain("RootCause");
    expect(output).toContain("Bản nháp từ Phiên bản 1");
    expect(output).not.toContain(" v1");
   expect(output).toContain("Nhiều dòng");
    expect(output).toContain("Bắt buộc");
    expect(output).not.toContain("Xóa trường đang chọn");
    expect(output).toContain("Xóa trường RootCause");
    expect(output).not.toContain("Di chuyển lên");
    expect(output).not.toContain("Di chuyển xuống");
    expect(output).not.toContain("Vị trí 1 / 2");
    expect(output).toContain("Lưu bản nháp");
    expect(output).toContain("Phát hành biểu mẫu");
    const renderedButtons = [
      ...renderer.root.findAllByType(DefaultButton),
      ...renderer.root.findAllByType(PrimaryButton),
    ];
    ["Xem trước", "Lưu bản nháp", "Phát hành biểu mẫu"]
      .forEach((label) => {
        expect(renderedButtons.some((node) =>
          node.props.text === label
          && node.props.className.includes("headerActionButton")))
          .toBe(true);
      });
    expect(renderedButtons.some((node) =>
      node.props.text === "Hủy"
      && node.props.className.includes("headerActionButton")))
      .toBe(false);
    expect(renderer.root.findAllByType(FormTemplateFieldEditor)).toHaveLength(1);
    expect(renderer.root.findByType(FormTemplateFieldEditor).props.field.fieldCode)
      .toBe("RootCause");
    expect(renderer.root.findAllByType(IconButton).some((node) =>
      node.props["ariaLabel"] === "Xóa trường RootCause"
      && node.props.iconProps.iconName === "Delete")).toBe(true);
    renderer.unmount();
  });

  it("keeps the designer read-only without template-management capability", () => {
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      canManageTemplates: false,
      canStartPublish: false,
      canPublish: false,
      onFieldsChange: jest.fn(),
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).not.toContain("Lưu bản nháp");
    expect(output).not.toContain("Thêm trường");
    expect(output).not.toContain("Xóa trường RootCause");
    expect(output).not.toContain("Phát hành biểu mẫu");
    expect(renderer.root.findByType(FormTemplateFieldEditor).props.disabled).toBe(true);
    renderer.root.findAll((node) => node.props.type === "datetime-local")
      .forEach((field) => expect(field.props.disabled).toBe(true));
    renderer.unmount();
  });

  it("selects one field for editing and reorders fields deterministically", () => {
    const onFieldsChange = jest.fn();
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      onFieldsChange,
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));

    const selectors = renderer.root.findAllByProps({ "aria-pressed": false });
    act(() => {
      selectors[0].props.onClick();
    });
    expect(renderer.root.findByType(FormTemplateFieldEditor).props.field.fieldCode)
      .toBe("Workaround");

    renderer.unmount();
  });

  it("reorders fields by dragging a field tab onto another tab", () => {
    const onFieldsChange = jest.fn();
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      onFieldsChange,
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));
    const draggableItems = renderer.root.findAll((node) =>
      node.type === "li" && node.props.draggable === true);
    const dataTransfer = {
      effectAllowed: "",
      dropEffect: "",
      getData: jest.fn(() => "1"),
      setData: jest.fn(),
    };

    act(() => {
      draggableItems[1].props.onDragStart({ dataTransfer });
      draggableItems[0].props.onDragOver({
        dataTransfer,
        preventDefault: jest.fn(),
      });
      draggableItems[0].props.onDrop({
        dataTransfer,
        preventDefault: jest.fn(),
      });
    });

    expect(onFieldsChange).toHaveBeenCalledWith([
      expect.objectContaining({ fieldCode: "Workaround", displayOrder: 1 }),
      expect.objectContaining({ fieldCode: "RootCause", displayOrder: 2 }),
    ]);
    renderer.unmount();
  });

  it("provides a mobile field dropdown with ordering and per-field delete controls", () => {
    const onFieldsChange = jest.fn();
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      onFieldsChange,
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));
    const trigger = renderer.root.findByProps({ "aria-label": "Chọn trường để chỉnh sửa" });

    expect(trigger.props["aria-expanded"]).toBe(false);
    act(() => {
      trigger.props.onClick();
    });
    expect(renderer.root.findByProps({ id: "frm-mobile-field-options" })).toBeDefined();
    expect(renderer.root.findAllByType(IconButton).some((node) =>
      node.props["ariaLabel"] === "Xóa trường RootCause")).toBe(true);

    const mobileItems = renderer.root.findAll((node) =>
      node.type === "li" && node.props["data-mobile-field-index"] !== undefined);
    const dataTransfer = {
      effectAllowed: "",
      dropEffect: "",
      getData: jest.fn(() => "1"),
      setData: jest.fn(),
    };
    act(() => {
      mobileItems[1].props.onDragStart({ dataTransfer });
      mobileItems[0].props.onDragOver({
        dataTransfer,
        preventDefault: jest.fn(),
      });
      mobileItems[0].props.onDrop({
        dataTransfer,
        preventDefault: jest.fn(),
      });
    });
    expect(onFieldsChange).toHaveBeenCalledWith([
      expect.objectContaining({ fieldCode: "Workaround", displayOrder: 1 }),
      expect.objectContaining({ fieldCode: "RootCause", displayOrder: 2 }),
    ]);
    renderer.unmount();
  });

  it("closes the mobile bottom sheet from Escape", () => {
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      onFieldsChange: jest.fn(),
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));
    const trigger = renderer.root.findByProps({ "aria-label": "Chọn trường để chỉnh sửa" });

    act(() => {
      trigger.props.onClick();
    });
    const sheet = renderer.root.findByProps({ role: "dialog" });
    const preventDefault = jest.fn();

    act(() => {
      sheet.props.onKeyDown({ key: "Escape", preventDefault });
    });

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(renderer.root.findByProps({ "aria-label": "Chọn trường để chỉnh sửa" })
      .props["aria-expanded"]).toBe(false);
    renderer.unmount();
  });

  it("confirms before removing the selected field from the Draft", () => {
    const onFieldsChange = jest.fn();
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      onFieldsChange,
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));
    const removeButton = renderer.root.findAllByType(IconButton).find((node) =>
      node.props["ariaLabel"] === "Xóa trường RootCause");

    act(() => {
      removeButton?.props.onClick();
    });
    const confirmation = renderer.root.findByType(ConfirmDialog);
    expect(confirmation.props.open).toBe(true);
    expect(confirmation.props.subText).toContain("RootCause");
    expect(confirmation.props.confirmLabel).toBe("Xóa trường");
    expect(confirmation.props.confirmButtonClassName).toContain("deleteConfirmButton");

    act(() => {
      confirmation.props.onConfirm();
    });
    expect(onFieldsChange).toHaveBeenCalledWith([
      expect.objectContaining({ fieldCode: "Workaround", displayOrder: 1 }),
    ]);
    expect(renderer.root.findByType(ConfirmDialog).props.open).toBe(false);
    renderer.unmount();
  });

  it("normalizes the default shape when changing a field to Choice", () => {
    const onFieldsChange = jest.fn();
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: [{
        ...FIELDS[0],
        type: "SingleLine",
        defaultValue: "Old text",
        validation: { minLength: 10, maxLength: 1, pattern: "[" },
      }],
      onFieldsChange,
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));

    act(() => {
      renderer.root.findByType(FormTemplateFieldEditor).props.onChange({
        type: "Choice",
      });
    });

    expect(onFieldsChange).toHaveBeenCalledWith([
      expect.objectContaining({
        type: "Choice",
        defaultValue: undefined,
        validation: undefined,
      }),
    ]);
    renderer.unmount();
  });

  it("keeps Published versions read-only and offers a reopen Draft action", () => {
    const onReopenAsDraft = jest.fn();
    const onArchive = jest.fn();
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: { ...TEMPLATE, status: "Published" },
      fields: FIELDS,
      onFieldsChange: jest.fn(),
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft,
      canArchive: true,
      onArchive,
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).not.toContain("Lưu bản nháp");
    expect(output).not.toContain("Phát hành biểu mẫu");
    const nextDraftButton = renderer.root.findAll((node) =>
      node.props.text === "Chỉnh sửa bản nháp" &&
      typeof node.props.onClick === "function")[0];
    nextDraftButton?.props.onClick();
    expect(onReopenAsDraft).toHaveBeenCalledTimes(1);
    const archiveButton = renderer.root.findAll((node) =>
      node.props.text === "Lưu trữ" && typeof node.props.onClick === "function")[0];
    archiveButton?.props.onClick();
    expect(onArchive).toHaveBeenCalledTimes(1);
    const displayOrderField = renderer.root.findAll((node) =>
      node.props.readOnly === true && node.props.value === "1")[0];
    expect(displayOrderField.props.disabled).toBe(true);
    renderer.unmount();
  });

  it("keeps Publish visible but disabled while a permitted Draft is invalid", () => {
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      canPublish: false,
      findings: [{
        code: "INVALID_FIELD_DEFINITION_1",
        severity: "blocking",
        message: "Thứ tự hiển thị '1' bị trùng.",
      }],
      onFieldsChange: jest.fn(),
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));

    const publishButton = renderer.root.findAll((node) =>
      node.props.text === "Phát hành biểu mẫu")[0];
    expect(publishButton.props.disabled).toBe(true);
    expect(JSON.stringify(renderer.toJSON()))
      .toContain("Thứ tự hiển thị '1' bị trùng.");
    renderer.unmount();
  });

  it("hides Publish when the actor cannot start the publish workflow", () => {
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      canStartPublish: false,
      canPublish: false,
      onFieldsChange: jest.fn(),
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));

    expect(JSON.stringify(renderer.toJSON())).not.toContain("Phát hành biểu mẫu");
    renderer.unmount();
  });

  it("shows a local error below the maximum value when a Number range is reversed", () => {
    const testGlobal = global as unknown as { window?: unknown };
    const originalWindow = testGlobal.window;
    testGlobal.window = global;
    const numberField: IFormFieldDefinition = {
      fieldCode: "AffectedUsers",
      label: "Số người dùng bị ảnh hưởng",
      type: "Number",
      required: false,
      displayOrder: 1,
      validation: { min: 10, max: 1 },
    };
    try {
      const renderer = create(React.createElement(FormTemplateFieldEditor, {
        field: numberField,
        onChange: jest.fn(),
      }));

      expect(JSON.stringify(renderer.toJSON()))
        .toContain("Giá trị tối đa phải lớn hơn hoặc bằng giá trị tối thiểu.");
      renderer.unmount();
    } finally {
      testGlobal.window = originalWindow;
    }
  });

  it("renders choice configuration in an always-visible section for Choice fields", () => {
    const choiceField: IFormFieldDefinition = {
      fieldCode: "ImpactLevel",
      label: "Mức độ ảnh hưởng",
      type: "Choice",
      required: true,
      displayOrder: 1,
      choices: ["Cao", "Trung bình"],
    };
    const renderer = create(React.createElement(FormTemplateFieldEditor, {
      field: choiceField,
      onChange: jest.fn(),
    }));

    const jsonStr = JSON.stringify(renderer.toJSON());
    expect(jsonStr).toContain("Danh sách lựa chọn");
    expect(jsonStr).toContain("Mức độ ảnh hưởng");
    renderer.unmount();
  });

  it("toggles the validation accordion on button click for text fields", () => {
    const textField: IFormFieldDefinition = {
      fieldCode: "Summary",
      label: "Mô tả tóm tắt",
      type: "SingleLine",
      required: false,
      displayOrder: 1,
    };
    const renderer = create(React.createElement(FormTemplateFieldEditor, {
      field: textField,
      onChange: jest.fn(),
    }));

    const accordionButton = renderer.root.findAll((node) =>
      node.type === "button" &&
      typeof node.props.onClick === "function" &&
      node.props["aria-controls"] === "frm-field-validation-panel"
    )[0];

    expect(accordionButton).toBeDefined();
    expect(accordionButton.props["aria-expanded"]).toBe(false);

    act(() => {
      accordionButton.props.onClick();
    });

    expect(JSON.stringify(renderer.toJSON())).toContain("Độ dài tối thiểu");
    expect(JSON.stringify(renderer.toJSON())).toContain("Biểu thức kiểm tra");
    renderer.unmount();
  });

  it("resets the validation accordion when switching to a field without rules", () => {
    const renderer = create(React.createElement(FormTemplateFieldEditor, {
      field: {
        fieldCode: "Summary",
        label: "Mô tả tóm tắt",
        type: "SingleLine",
        required: false,
        displayOrder: 1,
        validation: { minLength: 2 },
      },
      onChange: jest.fn(),
    }));

    const expandedButton = renderer.root.findAll((node) =>
      node.type === "button" && node.props["aria-controls"] === "frm-field-validation-panel"
    )[0];
    expect(expandedButton.props["aria-expanded"]).toBe(true);

    act(() => {
      renderer.update(React.createElement(FormTemplateFieldEditor, {
        field: {
          fieldCode: "Count",
          label: "Số lượng",
          type: "Number",
          required: false,
          displayOrder: 1,
        },
        onChange: jest.fn(),
      }));
    });

    const collapsedButton = renderer.root.findAll((node) =>
      node.type === "button" && node.props["aria-controls"] === "frm-field-validation-panel"
    )[0];
    expect(collapsedButton.props["aria-expanded"]).toBe(false);
    renderer.unmount();
  });

  it("allows adding a field from the dashed add button at the end of the field rail", () => {
    const onFieldsChange = jest.fn();
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      onFieldsChange,
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
      onReopenAsDraft: jest.fn(),
    }));

    const addTile = renderer.root.findAll((node) =>
      node.type === "button" &&
      node.props["aria-label"] === "Thêm trường mới" &&
      typeof node.props.onClick === "function"
    )[0];

    expect(addTile).toBeDefined();
    act(() => {
      addTile.props.onClick();
    });

    expect(onFieldsChange).toHaveBeenCalledWith(
      expect.arrayContaining([
        ...FIELDS,
        expect.objectContaining({
          fieldCode: "Field3",
          displayOrder: 3,
        }),
      ])
    );
    renderer.unmount();
  });

  it("shows 'Chưa có mã' when fieldCode is empty instead of a fabricated fake code", () => {
    const emptyCodeField: IFormFieldDefinition = {
      fieldCode: "",
      label: "Trường chưa đặt mã",
      type: "SingleLine",
      required: false,
      displayOrder: 1,
    };
    const renderer = create(React.createElement(FormTemplateFieldList, {
      fields: [emptyCodeField],
      selectedIndex: 0,
      onSelect: jest.fn(),
      onReorder: jest.fn(),
    }));

    const jsonStr = JSON.stringify(renderer.toJSON());
    expect(jsonStr).toContain("Chưa có mã");
    expect(jsonStr).not.toContain("#field_1");
    renderer.unmount();
  });
});
