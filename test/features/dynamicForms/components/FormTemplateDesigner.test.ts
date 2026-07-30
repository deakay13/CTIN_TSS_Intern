import * as React from "react";
import { create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { ResponsiveMode, setResponsiveMode } from "@fluentui/react";
import type {
  IFormFieldDefinition,
  IFormTemplateVersion,
} from "@features/dynamicForms";
import { FormTemplateDesigner } from "@features/dynamicForms/components/FormTemplateDesigner/FormTemplateDesigner";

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
];

describe("FormTemplateDesigner", () => {
  it("shows the wireframe field summary and does not expose unsupported delete", () => {
    const renderer = create(React.createElement(FormTemplateDesigner, {
      template: TEMPLATE,
      fields: FIELDS,
      onFieldsChange: jest.fn(),
      onSave: jest.fn(),
      onCancel: jest.fn(),
      onEmailTemplates: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("RootCause");
    expect(output).toContain("Nhiều dòng");
    expect(output).toContain("Bắt buộc");
    expect(output).not.toContain("Xóa trường");
    expect(output).toContain("Lưu bản nháp");
    expect(output).toContain("Phát hành mẫu");
    renderer.unmount();
  });
});
