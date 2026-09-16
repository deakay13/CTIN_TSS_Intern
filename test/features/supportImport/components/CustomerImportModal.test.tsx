import * as React from "react";
import { act, create } from "react-test-renderer";

import CustomerImportModal from "@features/supportImport/components/CustomerImportModal";
import type { ICustomerImportService } from "@features/supportImport/models/ICustomerImport";

let viewportWidth = 1280;

jest.mock("@core/hooks", () => ({
  useIsMobile: (breakpoint: number) => viewportWidth <= breakpoint,
}));

jest.mock("@core/ui/Modal", () => ({
  Modal: ({ isOpen, children, footer }: { isOpen: boolean; children: React.ReactNode; footer?: React.ReactNode }) => isOpen
    ? <div data-testid="modal">{children}{footer}</div>
    : null,
}));

const service: ICustomerImportService = {
  preview: jest.fn(),
  execute: jest.fn(),
  buildTemplateCsv: jest.fn().mockReturnValue("template"),
  buildResultCsv: jest.fn().mockReturnValue("result"),
};

describe("CustomerImportModal responsive layout", () => {
  afterEach(() => {
    viewportWidth = 1280;
  });

  it.each([
    [390, "mobile"],
    [900, "tablet"],
    [1280, "desktop"],
  ])("uses the expected layout at %ipx", (width, expected) => {
    viewportWidth = width as number;
    let renderer: ReturnType<typeof create>;
    act(() => {
      renderer = create(<CustomerImportModal isOpen service={service} onClose={jest.fn()} onImported={jest.fn()} />);
    });
    expect(renderer!.root.findByProps({ "data-testid": "customer-import-layout" }).props["data-layout"]).toBe(expected);
    renderer!.unmount();
  });

  it("renders stepper, dropzone, vietnamese column tags and template download options", () => {
    let renderer: ReturnType<typeof create>;
    act(() => {
      renderer = create(<CustomerImportModal isOpen service={service} onClose={jest.fn()} onImported={jest.fn()} />);
    });
    const rootText = JSON.stringify(renderer!.toJSON());

    // Stepper
    expect(rootText).toContain("Chọn tập tin");
    expect(rootText).toContain("Kiểm tra & Đối chiếu");
    expect(rootText).toContain("Hoàn tất");

    // Dropzone
    expect(rootText).toContain("Kéo & thả tập tin Excel hoặc CSV vào đây");

    // Vietnamese column badges
    expect(rootText).toContain("Mã khách hàng");
    expect(rootText).toContain("Khóa đối chiếu");
    expect(rootText).toContain("Tên khách hàng");
    expect(rootText).toContain("Số điện thoại");
    expect(rootText).toContain("Nhóm dịch vụ");

    // Template options
    expect(rootText).toContain("Tải file mẫu Excel (.xlsx)");
    expect(rootText).toContain("Tải file mẫu CSV");

    renderer!.unmount();
  });
});
