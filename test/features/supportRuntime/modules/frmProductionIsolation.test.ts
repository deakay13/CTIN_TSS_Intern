import * as fs from "fs";
import * as path from "path";

const ROOT = process.cwd();
const FORBIDDEN = [/\/mock\//i, /MockFrmStore/, /mockFrmSeeds/, /useMockFrmRuntime/];

const resolveLocalImport = (fromFile: string, request: string): string | undefined => {
  let base: string;
  if (request.startsWith(".")) base = path.resolve(path.dirname(fromFile), request);
  else if (request.startsWith("@features/")) base = path.join(ROOT, "src/features", request.slice(10));
  else if (request.startsWith("@core/")) base = path.join(ROOT, "src/core", request.slice(6));
  else if (request.startsWith("@config/")) base = path.join(ROOT, "src/config", request.slice(8));
  else return undefined;
  return [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]
    .find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
};

describe("FRM production dependency isolation", () => {
  it("does not reach mock runtime, stores, or seeds from production composition", () => {
    const entry = path.join(ROOT, "src/features/supportRuntime/modules/useFrmRuntime.ts");
    const pending = [entry];
    const visited = new Set<string>();
    while (pending.length) {
      const file = pending.pop() as string;
      if (visited.has(file)) continue;
      visited.add(file);
      const source = fs.readFileSync(file, "utf8");
      FORBIDDEN.forEach((pattern) => expect(`${file}\n${source}`).not.toMatch(pattern));
      const imports = source.matchAll(/\bimport[\s\S]*?\bfrom\s+["']([^"']+)["']/g);
      for (const match of Array.from(imports)) {
        const resolved = resolveLocalImport(file, match[1]);
        if (resolved) pending.push(resolved);
      }
    }
    expect(visited.size).toBeGreaterThan(2);
  });

  it("wires the real FRM gateway and fail-closes every FRM-backed TKT action", () => {
    const source = fs.readFileSync(
      path.join(ROOT, "src/features/supportRuntime/useSharePointTssRuntime.ts"),
      "utf8",
    );
    expect(source).toContain("new FrmTicketClosureFormGateway(");
    expect(source).not.toContain("MockTicketClosureFormGateway");
    ["canResolve", "canClose", "canApprove", "canEscalate"].forEach((capability) => {
      expect(source).toMatch(new RegExp(`${capability}: Boolean\\([^\\n]+${capability}\\) && frmReady`));
    });
  });

  it("composes SharePoint FRM with RBAC authorization rather than temporary authorization", () => {
    const source = fs.readFileSync(
      path.join(ROOT, "src/features/supportRuntime/modules/useSharePointFrmRuntime.ts"),
      "utf8",
    );
    expect(source).toContain('import FrmRbacAuthorizationPort from "./FrmRbacAuthorizationPort"');
    expect(source).toContain("new FrmRbacAuthorizationPort(context)");
    expect(source).not.toContain("TemporaryFrmAuthorizationPort");
  });
});
