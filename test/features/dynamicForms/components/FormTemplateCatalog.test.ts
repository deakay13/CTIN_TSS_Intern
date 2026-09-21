import * as React from "react";
import { act, create } from "react-test-renderer";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { ResponsiveMode, setResponsiveMode } from "@fluentui/react";
import type { IFormTemplateVersion } from "@features/dynamicForms";
import { FormTemplateCatalog } from "@features/dynamicForms/components/FormTemplateCatalog/FormTemplateCatalog";
import { FormTemplateCatalogFilter } from "@features/dynamicForms/components/FormTemplateCatalog/FormTemplateCatalogFilter";
import { FormTemplateCatalogMetrics } from "@features/dynamicForms/components/FormTemplateCatalog/FormTemplateCatalogMetrics";

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
  setResponsiveMode(ResponsiveMode.large);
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
  it("renders the requirement-backed desktop fields and a mobile representation", () => {
    const onOpen = jest.fn();
    const renderer = create(React.createElement(FormTemplateCatalog, {
      templates: TEMPLATES,
      search: "",
      onSearch: jest.fn(),
      onOpen,
      onAdd: jest.fn(),
      onEmailTemplates: jest.fn(),
    }));

    const headings = renderer.root
      .findAllByType("th")
      .map((heading) => {
        const sortButton = heading.findAllByType("button")[0];
        return sortButton
          ? String(sortButton.props["aria-label"]).replace("Sắp xếp theo ", "")
          : heading.children.join("");
      })
      .filter((heading) => heading !== "Thao tác");
    expect(headings).toEqual([
      "Mã biểu mẫu",
      "Tên biểu mẫu",
      "Giai đoạn xử lý",
      "Phạm vi",
      "Phiên bản",
      "Độ ưu tiên",
      "Thời gian hiệu lực",
      "Trạng thái",
    ]);
    expect(renderer.root.findByType("caption").children.join(""))
      .toContain("Danh sách biểu mẫu");
    expect(renderer.root.findAllByProps({ className: "templateMobileCard" }))
      .toHaveLength(2);

    const templateButtons = renderer.root.findAllByType("button")
      .filter((button) => button.children.join("").includes("CLOSE-DEFAULT"));
    templateButtons[0].props.onClick();
    expect(onOpen).toHaveBeenCalledWith(TEMPLATES[0]);
    expect(templateButtons[0].props["aria-label"])
      .toBe("Mở biểu mẫu CLOSE-DEFAULT, Phiên bản 3");
    expect(renderer.root.findAllByProps({ className: "status statusPublished" }))
      .toHaveLength(2);
    renderer.unmount();
  });

  it("filters templates by search term and exposes the Add Template action", () => {
    const onSearch = jest.fn();
    const onAdd = jest.fn();
    const renderer = create(React.createElement(FormTemplateCatalog, {
      templates: TEMPLATES,
      search: "CLOSE",
      onSearch,
      onOpen: jest.fn(),
      onAdd,
      onEmailTemplates: jest.fn(),
    }));

    const searchBox = renderer.root.findByProps({ placeholder: "Tìm kiếm biểu mẫu..." });
    searchBox.props.onChange("ESC");
    expect(onSearch).toHaveBeenCalledWith("ESC");

    const addButtons = renderer.root.findAll((node) =>
      node.props.text === "Thêm biểu mẫu" &&
      typeof node.props.onClick === "function");
    addButtons[0].props.onClick();
    expect(onAdd).toHaveBeenCalledTimes(1);
    renderer.unmount();
  });

  it("keeps preview read-only and does not invoke the edit/reopen callback", () => {
    const onPreview = jest.fn();
    const onEdit = jest.fn();
    const renderer = create(React.createElement(FormTemplateCatalog, {
      templates: TEMPLATES,
      search: "",
      onSearch: jest.fn(),
      onOpen: jest.fn(),
      onEdit,
      onPreview,
      onAdd: jest.fn(),
      onEmailTemplates: jest.fn(),
    }));

    const actionMenu = renderer.root.findAll((node) =>
      Array.isArray(node.props.menuProps?.items))[0];
    expect(actionMenu.props.iconProps.iconName).toBe("MoreVertical");
    expect(actionMenu.props.className).toBe("overflowActionButton");
    const previewItem = actionMenu.props.menuProps.items.find(
      (menuItem: { key: string }) => menuItem.key === "preview",
    );
    previewItem.onClick();

    expect(onPreview).toHaveBeenCalledWith(TEMPLATES[0]);
    expect(onEdit).not.toHaveBeenCalled();
    expect(actionMenu.props.menuProps.items.some(
      (menuItem: { key: string }) => menuItem.key === "publish",
    )).toBe(false);
    renderer.unmount();
  });

  it("hides management actions when mutation callbacks are not provided", () => {
    const renderer = create(React.createElement(FormTemplateCatalog, {
      templates: TEMPLATES,
      search: "",
      onSearch: jest.fn(),
      onOpen: jest.fn(),
      onPreview: jest.fn(),
      onHistory: jest.fn(),
      onEmailTemplates: jest.fn(),
    }));

    const addButtons = renderer.root.findAll((node) =>
      node.props.iconProps?.iconName === "Add" &&
      typeof node.props.onClick === "function");
    expect(addButtons).toHaveLength(0);

    const actionMenus = renderer.root.findAll((node) =>
      Array.isArray(node.props.menuProps?.items));
    expect(actionMenus.length).toBeGreaterThan(0);
    actionMenus.forEach((actionMenu) => {
      expect(actionMenu.props.menuProps.items.map(
        (menuItem: { key: string }) => menuItem.key,
      )).toEqual(["view", "history", "preview"]);
    });
    renderer.unmount();
  });

  it("applies management capability per template scope and status", () => {
    const renderer = create(React.createElement(FormTemplateCatalog, {
      templates: TEMPLATES,
      search: "",
      onSearch: jest.fn(),
      onOpen: jest.fn(),
      onEdit: jest.fn(),
      onArchive: jest.fn(),
      canEditTemplate: (template) => template.scope.type === "Default",
      canArchiveTemplate: (template) => template.status === "Published",
      onAdd: jest.fn(),
      onEmailTemplates: jest.fn(),
    }));

    const closeMenu = renderer.root.findAll((node) =>
      Array.isArray(node.props.menuProps?.items) &&
      String(node.props.title).includes("CLOSE-DEFAULT"))[0];
    const escalationMenu = renderer.root.findAll((node) =>
      Array.isArray(node.props.menuProps?.items) &&
      String(node.props.title).includes("ESC-CRIT"))[0];
    expect(closeMenu.props.menuProps.items.map(
      (menuItem: { key: string }) => menuItem.key,
    )).toEqual(["view", "edit", "archive"]);
    expect(escalationMenu.props.menuProps.items.map(
      (menuItem: { key: string }) => menuItem.key,
    )).toEqual(["view"]);
    renderer.unmount();
  });

  it("renders an empty page state when no templates match the criteria", () => {
    const renderer = create(React.createElement(FormTemplateCatalog, {
      templates: [],
      search: "",
      onSearch: jest.fn(),
      onOpen: jest.fn(),
      onAdd: jest.fn(),
      onEmailTemplates: jest.fn(),
    }));

    expect(JSON.stringify(renderer.toJSON())).toContain("Chưa có biểu mẫu");
    renderer.unmount();
  });

  describe("FormTemplateCatalogFilter", () => {
    it("renders modern toolbar with search, dropdown fields and clear button", () => {
      const onSearch = jest.fn();
      const onSelectAction = jest.fn();
      const onSelectScope = jest.fn();
      const onSelectStatus = jest.fn();
      const onClearFilters = jest.fn();

      const renderer = create(
        React.createElement(FormTemplateCatalogFilter, {
          search: "test",
          onSearch,
          selectedAction: "Create",
          onSelectAction,
          selectedScope: "Default",
          onSelectScope,
          selectedStatus: "Draft",
          onSelectStatus,
          onClearFilters,
        }),
      );

      // SearchBox
      const searchBox = renderer.root.findByProps({ placeholder: "Tìm kiếm biểu mẫu..." });
      expect(searchBox.props.value).toBe("test");
      searchBox.props.onChange("new search");
      expect(onSearch).toHaveBeenCalledWith("new search");

      // Clear button
      const clearBtn = renderer.root.findByProps({ label: "Xóa bộ lọc" });
      expect(clearBtn).toBeDefined();
      clearBtn.props.onClick();
      expect(onClearFilters).toHaveBeenCalledTimes(1);

      renderer.unmount();
    });
  });

  describe("FormTemplateCatalogMetrics", () => {
    it("renders 5 stat cards with correct values and responds to click and keyboard", () => {
      const onSelectMetric = jest.fn();
      const renderer = create(
        React.createElement(FormTemplateCatalogMetrics, {
          metrics: {
            total: 10,
            published: 6,
            draft: 2,
            defaultScope: 3,
            archived: 2,
          },
          selectedMetric: "published",
          onSelectMetric,
        }),
      );

      const cards = renderer.root.findAllByType("article");
      expect(cards).toHaveLength(5);

      const labels = cards.map((c) => c.props["aria-label"]);
      expect(labels).toEqual([
        "Tổng biểu mẫu: 10",
        "Đã phát hành: 6",
        "Bản nháp: 2",
        "Mặc định hệ thống: 3",
        "Đã lưu trữ: 2",
      ]);

      // Click card
      cards[1].props.onClick();
      expect(onSelectMetric).toHaveBeenCalledWith("published");

      // Keyboard support
      const preventDefault = jest.fn();
      cards[2].props.onKeyDown({ key: "Enter", preventDefault });
      expect(preventDefault).toHaveBeenCalled();
      expect(onSelectMetric).toHaveBeenCalledWith("draft");

      renderer.unmount();
    });

    it("filters template list when metric cards are selected in FormTemplateCatalog", () => {
      const renderer = create(
        React.createElement(FormTemplateCatalog, {
          templates: TEMPLATES,
          search: "",
          onSearch: jest.fn(),
          onOpen: jest.fn(),
          onEmailTemplates: jest.fn(),
        }),
      );

      // Default: both templates visible
      expect(renderer.root.findAllByProps({ className: "templateMobileCard" })).toHaveLength(2);

      // Click "Đã phát hành" card (cards[1])
      const cards = renderer.root.findAllByType("article");
      act(() => {
        cards[1].props.onClick();
      });

      // Only published template remains (CLOSE-DEFAULT)
      expect(renderer.root.findAllByProps({ className: "templateMobileCard" })).toHaveLength(1);

      // Click "Tổng biểu mẫu" card to reset filter
      act(() => {
        cards[0].props.onClick();
      });
      expect(renderer.root.findAllByProps({ className: "templateMobileCard" })).toHaveLength(2);

      renderer.unmount();
    });
  });
});
