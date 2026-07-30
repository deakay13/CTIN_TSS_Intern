import * as React from "react";
import { create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { ResponsiveMode, setResponsiveMode } from "@fluentui/react";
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
      onTemplates: jest.fn(),
      onSelect: jest.fn(),
      onChange: jest.fn(),
      onSave: jest.fn(),
      onPreview: jest.fn(),
      onPublish: jest.fn(),
    }));

    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Tiêu đề email");
    expect(output).toContain("Nội dung email");
    expect(output).toContain("Phạm vi áp dụng");
    expect(output).toContain("Khóa giá trị phạm vi");
    expect(output).toContain("Độ ưu tiên");
    expect(output).toContain("Trạng thái");
    expect(output).toContain("PRJ-001");
    EMAIL_VARIABLE_WHITELIST.forEach((variable) => {
      expect(output).toContain(`{{${variable}}}`);
    });
    expect(output).not.toContain("Tạo bản nháp phiên bản mới");
    expect(output).not.toContain("Gửi thử");
    expect(output).not.toContain("Rich text");
    renderer.unmount();
  });
});
