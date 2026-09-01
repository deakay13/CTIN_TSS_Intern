import * as fs from "fs";
import * as path from "path";

const roots = [
  "src/features/tickets",
  "src/features/supportCatalog",
  "src/webparts/tss/composition",
  "src/features/rma",
];

const collectProductionFiles = (directory: string): string[] => fs.readdirSync(directory, { withFileTypes: true })
  .flatMap((entry) => {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) return collectProductionFiles(target);
    return /\.(ts|tsx)$/.test(entry.name) ? [target] : [];
  });

describe("canonical RMA production isolation", () => {
  test("Ticket, MDM and composition no longer consume the legacy Asset RMA workflow", () => {
    const forbidden = [
      "@features/assets",
      "../../assets",
      "../../../assets",
      "operationsRuntime.openRma",
      "AssetRmaRepository",
      "RmaCaseOpenForm",
      "RmaReplacementModal",
    ];
    const violations: string[] = [];
    roots.flatMap((root) => collectProductionFiles(path.resolve(process.cwd(), root))).forEach((file) => {
      const source = fs.readFileSync(file, "utf8");
      forbidden.forEach((token) => {
        if (source.indexOf(token) >= 0) violations.push(`${path.relative(process.cwd(), file)}: ${token}`);
      });
    });
    expect(violations).toEqual([]);
  });
});

