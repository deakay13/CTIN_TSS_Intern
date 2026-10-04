import * as React from "react";
import * as renderer from "react-test-renderer";
import { EmployeeAvatar } from "../../../src/core/ui/EmployeeAvatar";

describe("EmployeeAvatar", () => {
  it("loads an encoded SharePoint photo and falls back for errors or transparent images", () => {
    let tree: renderer.ReactTestRenderer;
    renderer.act(() => {
      tree = renderer.create(<EmployeeAvatar name="Lê Văn Quyền" email=" quyen+test@ctin.vn " />);
    });
    const photo = () => tree.root.findByType("img");
    expect(photo().props.src).toBe("/_layouts/15/userphoto.aspx?size=M&accountname=quyen%2Btest%40ctin.vn");
    expect(photo().props.style.display).toBe("none");
    expect(tree.root.findByProps({ role: "img" }).props["aria-label"]).toBe("Lê Văn Quyền");

    renderer.act(() => photo().props.onLoad({ currentTarget: { naturalWidth: 80, naturalHeight: 80 } }));
    expect(photo().props.style.display).toBe("block");
    renderer.act(() => photo().props.onError());
    expect(photo().props.style.display).toBe("none");
    renderer.act(() => photo().props.onLoad({ currentTarget: { naturalWidth: 1, naturalHeight: 1 } }));
    expect(photo().props.style.display).toBe("none");
    expect(tree.root.findAllByType("span")[1].children).toEqual(["LQ"]);
    renderer.act(() => tree.unmount());
  });

  it("does not show the previous employee's photo when email changes", () => {
    const tree = renderer.create(<EmployeeAvatar name="Quyền" email="quyen@ctin.vn" />);
    renderer.act(() => tree.root.findByType("img").props.onLoad({ currentTarget: { naturalWidth: 80, naturalHeight: 80 } }));
    renderer.act(() => tree.update(<EmployeeAvatar name="Minh" email="minh@ctin.vn" />));
    expect(tree.root.findByType("img").props.style.display).toBe("none");
    renderer.act(() => tree.update(<EmployeeAvatar name="Tester 03" email="invalid" />));
    expect(tree.root.findAllByType("img")).toHaveLength(0);
    renderer.act(() => tree.unmount());
  });

  it.each([375, 900, 1280])("keeps avatar dimensions and prevents flex shrinking at a %ipx layout checkpoint", (width) => {
    const tree = renderer.create(
      <div style={{ display: "flex", width }}>
        <EmployeeAvatar name="Nguyễn Văn Minh" size={32} />
        <span>Nguyễn Văn Minh</span>
      </div>,
    );
    expect(tree.root.findByProps({ role: "img" }).props.style).toMatchObject({
      boxSizing: "border-box", width: 32, height: 32, flexShrink: 0, display: "inline-flex",
    });
    renderer.act(() => tree.unmount());
  });
});
