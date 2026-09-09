const path = require('node:path');
const fs = require('node:fs');
const ts = require('../../node_modules/typescript');
const root = path.resolve(__dirname, '../..');
const outDir = path.join(__dirname, '.policy-build');
const program = ts.createProgram([path.join(__dirname, 'policy-entry.ts')], {
  target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
  strict: true, skipLibCheck: true, noEmitOnError: true,
  types: [], rootDir: root, outDir,
});
const diagnostics = ts.getPreEmitDiagnostics(program);
if (diagnostics.length) {
  process.stderr.write(ts.formatDiagnosticsWithColorAndContext(diagnostics, {
    getCanonicalFileName: x => x, getCurrentDirectory: () => root, getNewLine: () => '\n',
  }));
  process.exitCode = 1;
} else {
  const result = program.emit();
  if (result.emitSkipped) throw new Error('Policy compilation did not emit.');
  fs.writeFileSync(path.join(outDir, 'package.json'), '{"type":"commonjs"}\n');
  process.stdout.write(`Existing policies compiled with TypeScript ${ts.version}; zero diagnostics.\n`);
}
