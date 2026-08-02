import * as React from "react";
import { act, create } from "react-test-renderer";
import { TemplatePreview } from "@features/dynamicForms/components/TemplatePreview/TemplatePreview";

describe("TemplatePreview", () => {
  it("separates blocking findings from preview warnings", () => {
    const renderer = create(React.createElement(TemplatePreview, {
      title: "Xem trước email",
      preview: {
        subject: "Tiêu đề",
        body: "Nội dung",
        findings: [
          {
            code: "EMAIL_VARIABLE_NOT_ALLOWED",
            severity: "blocking",
            message: "Biến không được phép.",
          },
          {
            code: "EMAIL_SAMPLE_VALUE_MISSING",
            severity: "warning",
            message: "Dữ liệu xem trước còn thiếu.",
          },
        ],
      },
    }));

    const blocking = renderer.root.findByProps({ role: "alert" });
    const warning = renderer.root.findByProps({ role: "status" });
    expect(blocking.findByType("h3").children.join(""))
      .toBe("Cần xử lý trước khi phát hành");
    expect(blocking.findByType("li").children.join(""))
      .toBe("Biến không được phép.");
    expect(warning.findByType("h3").children.join(""))
      .toBe("Cảnh báo xem trước");
    expect(warning.findByType("li").children.join(""))
      .toBe("Dữ liệu xem trước còn thiếu.");
    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Tiêu đề");
    expect(output).toContain("Nội dung");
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
          findings: [{
            code: "EMAIL_SUBJECT_REQUIRED",
            severity: "blocking",
            message: "Nhập tiêu đề email.",
          }],
        },
      }), {
        createNodeMock: (element) =>
          element.type === "section" ? { focus } : null,
      });
    });

    expect(focus).toHaveBeenCalledTimes(1);
    expect(renderer.root.findByType("section").props.tabIndex).toBe(-1);
    renderer.unmount();
  });
});
