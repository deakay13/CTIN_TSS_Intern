import * as React from "react";
import { create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import type { IFormTemplateVersion } from "@features/dynamicForms";
import { FormTemplateCatalog } from "@features/dynamicForms/components/FormTemplateCatalog/FormTemplateCatalog";

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
});

const TEMPLATES: readonly IFormTemplateVersion[] = [
  {
    templateCode: "CLOSE-DEFAULT",
    name: "Đóng mặc định",
    action: "Close",
    scope: { type: "Default" },
    priority: 100,
    version: 3,
    status: "Published",
  },
  {
    templateCode: "ESC-CRIT",
    name: "Chuyển cấp nghiêm trọng",
    action: "Escalate",
    scope: { type: "Severity", valueKey: "Critical" },
    priority: 10,
    version: 2,
    status: "Draft",
  },
];

describe("FormTemplateCatalog", () => {
  it("renders the three evidence-backed desktop columns and a mobile representation", () => {
    const onOpen = jest.fn();
    const onSearch = jest.fn();
    const renderer = create(React.createElement(FormTemplateCatalog, {
      templates: TEMPLATES,
      search: "",
      onSearch,
      onOpen,
      onAdd: jest.fn(),
      onEmailTemplates: jest.fn(),
    }));

    const headings = renderer.root
      .findAllByType("th")
      .map((heading) => heading.children.join(""));
    expect(headings).toEqual([
      "Mã / Thao tác",
      "Phạm vi · Phiên bản",
      "Trạng thái",
    ]);
    expect(renderer.root.findByType("caption").children.join(""))
      .toContain("Danh sách mẫu biểu mẫu");
    expect(renderer.root.findAllByProps({ className: "templateMobileCard" }))
      .toHaveLength(2);

    const templateButtons = renderer.root.findAllByType("button")
      .filter((button) => button.children.join("").includes("CLOSE-DEFAULT"));
    templateButtons[0].props.onClick();
    expect(onOpen).toHaveBeenCalledWith(TEMPLATES[0]);
    expect(templateButtons[0].props["aria-label"])
      .toBe("Mở mẫu CLOSE-DEFAULT phiên bản 3");
    expect(renderer.root.findAllByProps({ className: "status statusPublished" }))
      .toHaveLength(2);

    const searchInput = renderer.root.findByType("input");
    searchInput.props.onChange({ target: { value: "close" } });
    expect(onSearch).toHaveBeenCalledWith("close");
    renderer.unmount();
  });

  it("distinguishes an empty catalog from an empty search result", () => {
    const emptyRenderer = create(React.createElement(FormTemplateCatalog, {
      templates: [],
      search: "",
      onSearch: jest.fn(),
      onOpen: jest.fn(),
      onAdd: jest.fn(),
      onEmailTemplates: jest.fn(),
    }));
    expect(JSON.stringify(emptyRenderer.toJSON()))
      .toContain("Tạo bản nháp đầu tiên");
    emptyRenderer.unmount();

    const searchRenderer = create(React.createElement(FormTemplateCatalog, {
      templates: [],
      search: "không tồn tại",
      onSearch: jest.fn(),
      onOpen: jest.fn(),
      onAdd: jest.fn(),
      onEmailTemplates: jest.fn(),
    }));
    expect(JSON.stringify(searchRenderer.toJSON()))
      .toContain("phù hợp với từ khóa");
    searchRenderer.unmount();
  });

  it("does not route Variables through the Email Templates callback", () => {
    const onEmailTemplates = jest.fn();
    const renderer = create(React.createElement(FormTemplateCatalog, {
      templates: TEMPLATES,
      search: "",
      onSearch: jest.fn(),
      onOpen: jest.fn(),
      onAdd: jest.fn(),
      onEmailTemplates,
    }));

    const desktopNav = renderer.root.findByProps({
      "aria-label": "Quản lý biểu mẫu động",
    });
    const variables = desktopNav.findAllByType("button")
      .find((button) => button.children.join("") === "Biến email");
    expect(variables?.props.disabled).toBe(true);
    expect(onEmailTemplates).not.toHaveBeenCalled();
    renderer.unmount();
  });
});
