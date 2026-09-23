import * as fs from "fs";
import * as path from "path";

describe("RMA bulk item fields responsive layout", () => {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), "src/features/rma/styles/RmaForms.module.scss"),
    "utf8",
  );

  test("uses two columns on tablet and desktop and one column on mobile", () => {
    expect(source).toContain(".deviceRowFields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr));");
    expect(source).toContain("@media (max-width: 768px)");
    expect(source).toContain(".deviceRowFields { grid-template-columns: 1fr; }");
    expect(source).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(source).toContain("@media (min-width: 1025px)");
  });

  test("keeps keyboard focus visible on each input", () => {
    expect(source).toContain(".deviceRowFields input:focus");
    expect(source).toContain("outline: 2px solid #0078d4");
  });
});
