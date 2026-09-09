import { AadHttpClient } from "@microsoft/sp-http";
import { registerTssOAuthTest } from "../../../../src/webparts/tss/diagnostics/registerTssOAuthTest";

function setup(email = "minhnv@ctin.vn", pathname = "/sites/TestSite/_layouts/15/workbench.aspx") {
  const post = jest.fn().mockResolvedValue({
    status: 200,
    json: async () => ({ ok: true, test: "tss-oauth" }),
  });
  const getClient = jest.fn().mockResolvedValue({ post });
  const context = {
    pageContext: { user: { email } },
    aadHttpClientFactory: { getClient },
  } as unknown as Parameters<typeof registerTssOAuthTest>[0];
  const host: Parameters<typeof registerTssOAuthTest>[1] = {
    location: { origin: "https://ctinhn.sharepoint.com", pathname },
  };
  const dispose = registerTssOAuthTest(context, host);
  return { host, context, post, getClient, dispose };
}

describe("TSS Workbench OAuth diagnostic", () => {
  const identityProbe = {
    version: 1,
    authorizationPresent: true,
    clientPrincipalIdPresent: false,
    clientPrincipalNamePresent: false,
    clientObjectIdPresent: false,
    userIdPresent: false,
    userEmailPresent: false,
  };
  const matchedIdentityProbe = {
    ...identityProbe, version: 2, userIdPresent: true, userEmailPresent: true,
    userIdMatchesExpected: true, userEmailMatchesExpected: true,
  };

  it("checks real identity first, then fixed spoof headers in two casings on the isolated endpoint", async () => {
    const { host, post } = setup();
    post.mockResolvedValue({ status: 200, json: async () => ({ ok: true, test: "tss-oauth", identityProbe: matchedIdentityProbe }) });
    const result = await host.tssTestOAuthIdentity!();
    expect(result.ok).toBe(true);
    expect(result.checks.map((check) => check.scenario)).toEqual(["baseline", "spoofHeaders", "spoofMixedCase"]);
    expect(post).toHaveBeenCalledTimes(3);
    expect(new Set(post.mock.calls.map((call) => call[0])).size).toBe(1);
    post.mock.calls.forEach((call) => expect(call[2].body).toBe("{}"));
    expect(post.mock.calls[1][2].headers).toMatchObject({
      "x-ms-user-id": "00000000-0000-0000-0000-000000000001",
      "x-ms-user-email": "tss-oauth-probe@example.invalid",
    });
    expect(post.mock.calls[2][2].headers).toMatchObject({
      "X-Ms-User-Id": "00000000-0000-0000-0000-000000000001",
      "X-Ms-User-Email": "tss-oauth-probe@example.invalid",
    });
  });

  it("stops after a header spoof changes the observed identity", async () => {
    const { host, post } = setup();
    post.mockResolvedValueOnce({ status: 200, json: async () => ({ ok: true, test: "tss-oauth", identityProbe: matchedIdentityProbe }) });
    post.mockResolvedValue({ status: 200, json: async () => ({
      ok: true, test: "tss-oauth", identityProbe: { ...matchedIdentityProbe, userEmailMatchesExpected: false },
    }) });
    const result = await host.tssTestOAuthIdentity!();
    expect(result.ok).toBe(false);
    expect(result.checks).toHaveLength(2);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("does not start spoof tests without a matching version 2 baseline", async () => {
    const { host, post } = setup();
    expect((await host.tssTestOAuthIdentity!()).ok).toBe(false);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("does not treat a blocked spoof request as proof the header identity is safe", async () => {
    const { host, post } = setup();
    post.mockResolvedValueOnce({ status: 200, json: async () => ({ ok: true, test: "tss-oauth", identityProbe: matchedIdentityProbe }) });
    post.mockResolvedValue({ status: 403, json: jest.fn() });
    const result = await host.tssTestOAuthIdentity!();
    expect(result.ok).toBe(false);
    expect(result.checks[1].result.status).toBe(403);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("shares an active connectivity call and serializes identity tests without duplicate runs", async () => {
    const { host, post } = setup();
    post.mockResolvedValue({ status: 200, json: async () => ({ ok: true, test: "tss-oauth", identityProbe: matchedIdentityProbe }) });
    const connectivity = host.tssTestOAuth!();
    const identity = host.tssTestOAuthIdentity!();
    expect(host.tssTestOAuthIdentity!()).toBe(identity);
    const duringIdentity = host.tssTestOAuth!();
    const [normal, report, waiting] = await Promise.all([connectivity, identity, duringIdentity]);
    expect(report.ok).toBe(true);
    expect(waiting).toEqual(normal);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it("unregisters the identity test and prevents a retained diagnostic after disposal", async () => {
    const { host, dispose, post } = setup();
    const run = host.tssTestOAuthIdentity!;
    dispose();
    expect(host.tssTestOAuthIdentity).toBeUndefined();
    expect((await run()).ok).toBe(false);
    expect(post).not.toHaveBeenCalled();
  });

  it("returns only boolean identity-presence diagnostics, never extra header values", async () => {
    const { host, post } = setup();
    post.mockResolvedValue({ status: 200, json: async () => ({
      ok: true, test: "tss-oauth", rawToken: "secret-test-token",
      identityProbe: { ...identityProbe, Authorization: "Bearer secret-test-token" },
    }) });
    const result = await host.tssTestOAuth!();
    expect(result).toMatchObject({ ok: true, identityProbe });
    expect(result.identityProbe).toEqual(identityProbe);
    expect(JSON.stringify(result)).not.toContain("secret-test-token");
  });

  it.each([
    null, [], {},
    { ...identityProbe, version: 2 },
    { ...identityProbe, authorizationPresent: "Bearer secret-test-token" },
    { ...identityProbe, userEmailPresent: "false" },
    { ...identityProbe, clientPrincipalNamePresent: undefined },
  ])("discards malformed diagnostics without returning raw data: %j", async (probe) => {
    const { host, post } = setup();
    post.mockResolvedValue({ status: 200, json: async () => ({ ok: true, test: "tss-oauth", identityProbe: probe }) });
    const result = await host.tssTestOAuth!();
    expect(result).toMatchObject({ ok: true });
    expect(result).not.toHaveProperty("identityProbe");
    expect(JSON.stringify(result)).not.toContain("secret-test-token");
  });

  it("does not expose diagnostics from a response that failed the existing test contract", async () => {
    const { host, post } = setup();
    post.mockResolvedValue({ status: 200, json: async () => ({ ok: true, test: "other", identityProbe }) });
    const result = await host.tssTestOAuth!();
    expect(result.ok).toBe(false);
    expect(result).not.toHaveProperty("identityProbe");
  });

  it("waits for the Console call, then uses the actual SPFx client and response-only flow", async () => {
    const { host, getClient, post } = setup(" MinhNV@ctin.vn ");
    expect(getClient).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();

    const result = await host.tssTestOAuth!();

    expect(getClient).toHaveBeenCalledWith("https://service.flow.microsoft.com/");
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(
      "https://defaulta50e5e0b65fa493898ec4c47e44559.d2.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/28/workflows/d963c7bd13204994a245af572fe68d79/triggers/manual/paths/invoke?api-version=1",
      AadHttpClient.configurations.v1,
      { headers: { Accept: "application/json", "Content-Type": "application/json" }, body: "{}" },
    );
    expect(result).toMatchObject({ ok: true, account: "minhnv@ctin.vn", status: 200, stage: "response" });
  });

  it.each(["/sites/TestSite/SitePages/TSS.aspx", "/sites/Other/_layouts/15/workbench.aspx"])(
    "does not expose the function outside TestSite Workbench: %s", (pathname) => {
      const { host, getClient } = setup(undefined, pathname);
      expect(host.tssTestOAuth).toBeUndefined();
      expect(getClient).not.toHaveBeenCalled();
    },
  );

  it("does not register on an unapproved origin", () => {
    const { host, context, dispose } = setup();
    dispose();
    host.location.origin = "https://other.sharepoint.com";
    registerTssOAuthTest(context, host);
    expect(host.tssTestOAuth).toBeUndefined();
  });

  it.each(["", "flow.erp@ctin.vn"])("rejects a different real account before any request: %s", async (email) => {
    const { host, getClient } = setup(email);
    expect(await host.tssTestOAuth!()).toMatchObject({ ok: false, stage: "context", account: email });
    expect(getClient).not.toHaveBeenCalled();
  });

  it.each([401, 403, 500])("reports HTTP %s without exposing the response body", async (status) => {
    const { host, post } = setup();
    const json = jest.fn();
    post.mockResolvedValue({ status, json });
    expect(await host.tssTestOAuth!()).toMatchObject({ ok: false, status, stage: "response" });
    expect(json).not.toHaveBeenCalled();
  });

  it.each([null, [], {}, { ok: "true", test: "tss-oauth" }, { ok: true, test: "other" }])(
    "does not treat HTTP 200 with the wrong body as success: %j", async (body) => {
      const { host, post } = setup();
      post.mockResolvedValue({ status: 200, json: async () => body });
      expect(await host.tssTestOAuth!()).toMatchObject({ ok: false, status: 200, stage: "response" });
    },
  );

  it("handles a non-JSON HTTP 200 response", async () => {
    const { host, post } = setup();
    post.mockResolvedValue({ status: 200, json: async () => { throw new SyntaxError("invalid JSON"); } });
    expect(await host.tssTestOAuth!()).toMatchObject({ ok: false, status: 200, stage: "response" });
  });

  it("reports only the Entra error identifier, not raw SDK error content", async () => {
    const { host, post } = setup();
    post.mockRejectedValue(new Error("AADSTS65001: consent missing; Bearer secret-test-token"));
    const result = await host.tssTestOAuth!();
    expect(result).toMatchObject({ ok: false, stage: "request", errorCode: "AADSTS65001" });
    expect(JSON.stringify(result)).not.toContain("secret-test-token");
    expect(JSON.stringify(result)).not.toContain("Bearer");
  });

  it("does not diagnose Failed to fetch as proof of a specific CORS or OAuth problem", async () => {
    const { host, post } = setup();
    post.mockRejectedValue(new TypeError("Failed to fetch"));
    const result = await host.tssTestOAuth!();
    expect(result).toMatchObject({ ok: false, stage: "request" });
    expect(result.status).toBeUndefined();
    expect(result.errorCode).toBeUndefined();
  });

  it("shares an in-flight test and allows another call after completion", async () => {
    const { host, post } = setup();
    const first = host.tssTestOAuth!();
    const second = host.tssTestOAuth!();
    expect(first).toBe(second);
    await Promise.all([first, second]);
    expect(post).toHaveBeenCalledTimes(1);
    await host.tssTestOAuth!();
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("unregisters on disposal and prevents a retained function from calling the flow", async () => {
    const { host, getClient, dispose } = setup();
    const run = host.tssTestOAuth!;
    dispose();
    expect(host.tssTestOAuth).toBeUndefined();
    expect(await run()).toMatchObject({ ok: false, stage: "context" });
    expect(getClient).not.toHaveBeenCalled();
  });

  it("does not post if the web part closes while the client is being obtained", async () => {
    const { host, post, dispose } = setup();
    const pending = host.tssTestOAuth!();
    dispose();
    expect(await pending).toMatchObject({ ok: false, stage: "context" });
    expect(post).not.toHaveBeenCalled();
  });

  it("preserves an existing registration owned by another web part", async () => {
    const { host, context, getClient } = setup();
    const original = host.tssTestOAuth;
    const disposeDuplicate = registerTssOAuthTest(context, host);
    disposeDuplicate();
    expect(host.tssTestOAuth).toBe(original);
    await host.tssTestOAuth!();
    expect(getClient).toHaveBeenCalledTimes(1);
  });
});
