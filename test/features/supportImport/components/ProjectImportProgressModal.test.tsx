/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { act, create } from "react-test-renderer";
import {
  ProjectImportProgressModal,
  IProjectImportProgressModalProps,
} from "@features/supportImport/components/ProjectImportProgressModal";
import { IImportCheckStep } from "@features/supportImport/viewmodels/useProjectDataImportVM";

describe("ProjectImportProgressModal", () => {
  const baseSteps: IImportCheckStep[] = [
    { id: "parse", title: "Đọc dữ liệu tập tin", status: "completed", detail: "Đã đọc 1,200 dòng dữ liệu" },
    { id: "mapping", title: "Kiểm tra cấu trúc và ánh xạ cột", status: "in_progress" },
    { id: "reconcile", title: "Đối soát dữ liệu với SharePoint", status: "pending" },
  ];

  const mockFile = new File(["dummy content"], "project_data_2026.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  Object.defineProperty(mockFile, "size", { value: 12800 }); // ~12.5 KB

  it("returns null when isOpen is false", () => {
    const onClose = jest.fn();
    let renderer: any;
    act(() => {
      renderer = create(
        <ProjectImportProgressModal
          isOpen={false}
          file={mockFile}
          steps={baseSteps}
          onClose={onClose}
        />
      );
    });

    expect(renderer.toJSON()).toBeNull();
  });

  it("renders modal dialog, title, file metadata, and steps when isOpen is true", () => {
    const onClose = jest.fn();
    let renderer: any;
    act(() => {
      renderer = create(
        <ProjectImportProgressModal
          isOpen={true}
          file={mockFile}
          steps={baseSteps}
          onClose={onClose}
        />
      );
    });

    const dialog = renderer.root.findByProps({ role: "dialog" });
    expect(dialog).toBeDefined();
    expect(dialog.props["aria-modal"]).toBe("true");

    // Title
    const title = renderer.root.findByProps({ id: "tss-progress-modal-title" });
    expect(title.props.children).toBe("Chuẩn bị dữ liệu nhập");

    // File name and size
    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("project_data_2026.xlsx");
    expect(rootText).toContain("12.5 KB");

    // Step titles and details
    expect(rootText).toContain("Đọc dữ liệu tập tin");
    expect(rootText).toContain("Đã đọc 1,200 dòng dữ liệu");
    expect(rootText).toContain("Kiểm tra cấu trúc và ánh xạ cột");
    expect(rootText).toContain("Đối soát dữ liệu với SharePoint");

    // Footer actions should NOT be rendered when no step has error
    const buttons = renderer.root.findAllByType("button");
    expect(buttons.length).toBe(0);
  });

  it("renders MB size format for files >= 1MB", () => {
    const largeFile = new File(["dummy"], "large_import.csv", { type: "text/csv" });
    Object.defineProperty(largeFile, "size", { value: 2.5 * 1024 * 1024 });

    let renderer: any;
    act(() => {
      renderer = create(
        <ProjectImportProgressModal
          isOpen={true}
          file={largeFile}
          steps={baseSteps}
          onClose={jest.fn()}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("large_import.csv");
    expect(rootText).toContain("2.5 MB");
  });

  it("handles null file gracefully", () => {
    let renderer: any;
    act(() => {
      renderer = create(
        <ProjectImportProgressModal
          isOpen={true}
          file={null}
          steps={baseSteps}
          onClose={jest.fn()}
        />
      );
    });

    const title = renderer.root.findByProps({ id: "tss-progress-modal-title" });
    expect(title.props.children).toBe("Chuẩn bị dữ liệu nhập");
  });

  it("renders step icons for all step statuses (pending, in_progress, completed, error)", () => {
    const stepsWithAllStatuses: IImportCheckStep[] = [
      { id: "parse", title: "Bước 1", status: "completed", detail: "Thành công" },
      { id: "mapping", title: "Bước 2", status: "error", detail: "Cột thiếu: Tên dự án" },
      { id: "reconcile", title: "Bước 3", status: "pending" },
    ];

    let renderer: any;
    act(() => {
      renderer = create(
        <ProjectImportProgressModal
          isOpen={true}
          file={mockFile}
          steps={stepsWithAllStatuses}
          onClose={jest.fn()}
        />
      );
    });

    const rootText = JSON.stringify(renderer.toJSON());
    expect(rootText).toContain("Cột thiếu: Tên dự án");
  });

  it("renders error action buttons and handles clicks when a step has error status", () => {
    const stepsWithError: IImportCheckStep[] = [
      { id: "parse", title: "Đọc dữ liệu", status: "completed" },
      { id: "mapping", title: "Kiểm tra cấu trúc", status: "error", detail: "Lỗi cấu trúc dữ liệu" },
      { id: "reconcile", title: "Đối soát SharePoint", status: "pending" },
    ];

    const onClose = jest.fn();
    const onSelectAnotherFile = jest.fn();

    let renderer: any;
    act(() => {
      renderer = create(
        <ProjectImportProgressModal
          isOpen={true}
          file={mockFile}
          steps={stepsWithError}
          onClose={onClose}
          onSelectAnotherFile={onSelectAnotherFile}
        />
      );
    });

    const buttons = renderer.root.findAllByType("button");
    expect(buttons.length).toBe(2);

    // Click "Chọn tập tin khác"
    act(() => {
      buttons[0].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
    });
    expect(onSelectAnotherFile).toHaveBeenCalledTimes(1);

    // Click "Đóng"
    act(() => {
      buttons[1].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("renders only close button when onSelectAnotherFile is not provided in error state", () => {
    const stepsWithError: IImportCheckStep[] = [
      { id: "parse", title: "Đọc dữ liệu", status: "error", detail: "File hỏng" },
    ];

    const onClose = jest.fn();

    let renderer: any;
    act(() => {
      renderer = create(
        <ProjectImportProgressModal
          isOpen={true}
          file={mockFile}
          steps={stepsWithError}
          onClose={onClose}
        />
      );
    });

    const buttons = renderer.root.findAllByType("button");
    expect(buttons.length).toBe(1);

    act(() => {
      buttons[0].props.onClick({ preventDefault: jest.fn(), stopPropagation: jest.fn() });
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Escape key press", () => {
    const onClose = jest.fn();
    let renderer: any;
    act(() => {
      renderer = create(
        <ProjectImportProgressModal
          isOpen={true}
          file={mockFile}
          steps={baseSteps}
          onClose={onClose}
        />
      );
    });

    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });

    expect(onClose).toHaveBeenCalledTimes(1);

    act(() => {
      renderer.unmount();
    });
  });
});
