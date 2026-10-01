// Chạy: node test/scripts/sharepoint/check-unmatched-reply-console.test.cjs
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "../../../scripts/sharepoint/check-unmatched-reply-console.js"), "utf8");
async function run(fail, networkFailure = false) {
  const calls = [];
  const context = vm.createContext({
    URL, URLSearchParams, console: { log() {}, table() {} }, window: {},
    location: { origin: "https://example.com", pathname: "/any-page" },
    fetch: async (url, options) => {
      assert.equal(options.method, "GET");
      assert.equal(options.credentials, "include");
      if (networkFailure) throw new TypeError("Failed to fetch");
      const target = new URL(url);
      calls.push(target);
      assert.equal(target.searchParams.get("$top"), "100");
      if (target.pathname.includes("TSS_IntakeMessages")) {
        assert.equal(target.searchParams.get("$expand"), "IntakeId");
        assert.match(target.searchParams.get("$filter"), /^ConversationId eq 'AAQk/);
        if (fail) return { ok: false, status: 403, text: async () => "Forbidden" };
        if (!target.searchParams.has("page")) {
          return { ok: true, json: async () => ({ value: [{ Id: 1, IntakeId: { Id: 42 } }],
            "@odata.nextLink": url + "&page=2" }) };
        }
      }
      return { ok: true, json: async () => ({ value: [] }) };
    }
  });
  vm.runInContext(source, context);
  const report = await context.checkUnmatchedReply();
  if (networkFailure) {
    assert.equal(report.errors.length, 4);
    assert.match(report.errors[0].message, /CORS/);
    assert.match(report.conclusion, /chưa kết luận/);
  } else if (fail) {
    assert.equal(report.errors.length, 1);
    assert.match(report.conclusion, /chưa kết luận/);
  } else {
    assert.equal(report.messages.length, 1);
    assert.equal(report.errors.length, 0);
    assert.ok(calls.some(url => url.searchParams.get("$filter") === "Id eq 42"));
    assert.match(report.conclusion, /Có liên kết/);
  }
}
(async () => { await run(false); await run(true); await run(false, true); console.log("PASS: any source page, GET-only, credentials, pagination, parent lookup and error reporting."); })()
  .catch(error => { console.error(error); process.exitCode = 1; });
