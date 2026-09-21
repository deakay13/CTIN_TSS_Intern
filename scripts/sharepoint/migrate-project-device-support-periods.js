/* Paste into Chrome Console on the target SharePoint site. Default: read-only.
 * await migrateProjectDeviceSupportPeriods({ siteUrl: 'https://ctinhn.sharepoint.com/sites/TestSite' })
 * Save the returned snapshot before calling again with apply: true.
 */
(function (root) {
  "use strict";
  var LIST = "TSS_ProjectPODevices";
  function planSupportPeriods(snapshot) {
    var blockers = [], plan = [], fields = snapshot.fields || [];
    var byName = new Map(fields.map(function (f) { return [f.InternalName, f]; }));
    var poById = new Map(snapshot.pos.map(function (p) { return [Number(p.Id), p]; }));
    var projects = new Set(snapshot.projects.map(function (p) { return Number(p.Id); }));
    var devices = new Set(snapshot.devices.map(function (d) { return Number(d.Id); }));
    var keys = new Set();
    [
      { name: "ProjectId", type: "Lookup", lookup: snapshot.projectListId },
      { name: "SupportStartAt", type: "DateTime" },
      { name: "SupportEndAt", type: "DateTime" },
      { name: "ProjectPOId", type: "Lookup", lookup: snapshot.poListId },
      { name: "DeviceId", type: "Lookup", lookup: snapshot.deviceListId },
      { name: "ProjectPODeviceKey", type: "Text" },
    ].forEach(function (expected) {
      var field = byName.get(expected.name);
      if (!field) {
        if (["ProjectId", "SupportStartAt", "SupportEndAt"].indexOf(expected.name) < 0) blockers.push("Missing base field: " + expected.name);
        else plan.push({ action: "createField", name: expected.name, type: expected.type, lookup: expected.lookup });
      } else if (field.TypeAsString !== expected.type) blockers.push("Incompatible type: " + expected.name);
      else if (expected.lookup && String(field.LookupList || "").replace(/[{}]/g, "").toLowerCase() !== String(expected.lookup).replace(/[{}]/g, "").toLowerCase()) blockers.push("Wrong lookup target: " + expected.name);
    });
    snapshot.rows.forEach(function (row) {
      var poId = Number(row.ProjectPOId && row.ProjectPOId.Id);
      var projectId = Number(row.ProjectId && row.ProjectId.Id);
      var po = poById.get(poId);
      var owner = Number(po && po.ProjectId && po.ProjectId.Id);
      if (!devices.has(Number(row.DeviceId && row.DeviceId.Id))) blockers.push("Orphan Device: " + row.Id);
      if (poId && (!po || !projects.has(owner))) blockers.push("Orphan PO: " + row.Id);
      if (poId && projectId && projectId !== owner) blockers.push("Project mismatch: " + row.Id);
      if (!poId && !projects.has(projectId)) blockers.push("Missing Project on historical row: " + row.Id);
      if (projectId && !projects.has(projectId)) blockers.push("Orphan Project: " + row.Id);
      if (!row.ProjectPODeviceKey || keys.has(row.ProjectPODeviceKey)) blockers.push("Missing/duplicate key: " + row.Id);
      keys.add(row.ProjectPODeviceKey);
      if (poId && !projectId && projects.has(owner)) plan.push({ action: "backfill", id: row.Id, projectId: owner, etag: row["@odata.etag"] || row["odata.etag"] });
    });
    if (byName.get("ProjectPOId") && byName.get("ProjectPOId").Required) plan.push({ action: "settings", name: "ProjectPOId", settings: { Required: false } });
    var keyField = byName.get("ProjectPODeviceKey");
    if (keyField && (!keyField.Required || !keyField.Indexed || !keyField.EnforceUniqueValues)) plan.push({ action: "settings", name: "ProjectPODeviceKey", settings: { Required: true, Indexed: true, EnforceUniqueValues: true } });
    var projectField = byName.get("ProjectId");
    if (!projectField || !projectField.Required || !projectField.Indexed) plan.push({ action: "finalizeProject" });
    return { blockers: blockers, plan: plan };
  }

  async function migrateProjectDeviceSupportPeriods(options) {
    options = options || {};
    var site = new URL(options.siteUrl || (root._spPageContextInfo && root._spPageContextInfo.webAbsoluteUrl) || root.location.href);
    var match = /^\/sites\/(testsite|ho-tro-ky-thuat)(?:\/|$)/i.exec(site.pathname);
    if (site.protocol !== "https:" || site.hostname !== "ctinhn.sharepoint.com" || !match) throw new Error("Wrong SharePoint site.");
    var siteUrl = site.origin + match[0].replace(/\/$/, "");
    var fetchImpl = options.fetchImpl || root.fetch.bind(root);
    function list(name) { return siteUrl + "/_api/web/lists/getByTitle('" + name + "')"; }
    async function request(url, payload, merge, etag) {
      var headers = { Accept: "application/json;odata=minimalmetadata" }, method = "GET";
      if (payload !== undefined) {
        var digestResponse = await fetchImpl(siteUrl + "/_api/contextinfo", { method: "POST", credentials: "same-origin", headers: headers });
        if (!digestResponse.ok) throw new Error("Cannot get digest: " + digestResponse.status);
        var digest = await digestResponse.json();
        headers["X-RequestDigest"] = digest.FormDigestValue;
        headers["Content-Type"] = "application/json;odata=nometadata";
        method = "POST";
        if (merge) { headers["X-HTTP-Method"] = "MERGE"; headers["IF-MATCH"] = etag || "*"; }
      }
      var response = await fetchImpl(url, { method: method, credentials: "same-origin", headers: headers, body: payload === undefined ? undefined : JSON.stringify(payload) });
      if (!response.ok) throw new Error("SharePoint " + response.status + ": " + await response.text());
      return response.status === 204 ? undefined : response.json();
    }
    async function all(url) {
      var result = [];
      while (url) {
        if (!url.startsWith(siteUrl + "/_api/")) throw new Error("Unexpected pagination target.");
        var body = await request(url);
        result = result.concat(body.value || []);
        url = body["@odata.nextLink"] || body["odata.nextLink"];
      }
      return result;
    }
    async function inspect() {
      var fields = await all(list(LIST) + "/fields?$select=InternalName,TypeAsString,Required,Indexed,EnforceUniqueValues,SchemaXml&$top=500");
      fields.forEach(function (f) { var lookup = /\bList=["']([^"']+)/i.exec(f.SchemaXml || ""); if (lookup) f.LookupList = lookup[1]; });
      var names = new Set(fields.map(function (f) { return f.InternalName; }));
      var select = ["Id", "ProjectPOId/Id", "DeviceId/Id", "ProjectPODeviceKey", "IsActive"], expand = ["ProjectPOId", "DeviceId"];
      if (names.has("ProjectId")) { select.push("ProjectId/Id"); expand.push("ProjectId"); }
      ["SupportStartAt", "SupportEndAt"].forEach(function (f) { if (names.has(f)) select.push(f); });
      var values = await Promise.all([
        all(list(LIST) + "/items?$select=" + select.join(",") + "&$expand=" + expand.join(",") + "&$top=500"),
        all(list("TSS_ProjectPOs") + "/items?$select=Id,ProjectId/Id&$expand=ProjectId&$top=500"),
        all(list("TSS_Projects") + "/items?$select=Id&$top=500"),
        all(list("TSS_Devices") + "/items?$select=Id&$top=500"),
        request(list("TSS_Projects") + "?$select=Id"), request(list("TSS_ProjectPOs") + "?$select=Id"), request(list("TSS_Devices") + "?$select=Id"),
      ]);
      return { siteUrl: siteUrl, capturedAt: new Date().toISOString(), fields: fields, rows: values[0], pos: values[1], projects: values[2], devices: values[3], projectListId: values[4].Id, poListId: values[5].Id, deviceListId: values[6].Id };
    }
    var snapshot = await inspect(), planned = planSupportPeriods(snapshot), completed = [];
    console.log("Support-period migration target:", siteUrl, planned);
    if (!options.apply) return Object.assign({ siteUrl: siteUrl, applied: false, snapshot: snapshot }, planned);
    if (planned.blockers.length) throw new Error(planned.blockers.join("\n"));
    // Keep the snapshot reachable even if an operation throws later.
    root.projectDeviceSupportPeriodMigrationSnapshot = snapshot;
    try {
      for (var operation of planned.plan) {
        if (operation.action === "createField") {
          var xml = '<Field Type="' + operation.type + '" Name="' + operation.name + '" StaticName="' + operation.name + '" DisplayName="' + operation.name + '" Required="FALSE"';
          xml += operation.lookup ? ' List="{' + operation.lookup.replace(/[{}]/g, "") + '}" ShowField="ProjectCode"' : ' Format="DateOnly"';
          await request(list(LIST) + "/fields/createfieldasxml", { parameters: { SchemaXml: xml + " />", Options: 0 } });
        } else if (operation.action === "backfill") {
          if (!operation.etag) throw new Error("Missing item version for safe backfill: " + operation.id);
          await request(list(LIST) + "/items(" + operation.id + ")", { ProjectIdId: operation.projectId }, true, operation.etag);
        } else if (operation.action === "settings") {
          await request(list(LIST) + "/fields/getByInternalNameOrTitle('" + operation.name + "')", operation.settings, true);
        } else if (operation.action === "finalizeProject") {
          var check = planSupportPeriods(await inspect());
          if (check.blockers.length || check.plan.some(function (p) { return p.action === "backfill"; })) throw new Error("Project backfill verification failed.");
          await request(list(LIST) + "/fields/getByInternalNameOrTitle('ProjectId')", { Required: true, Indexed: true }, true);
        }
        completed.push(operation);
      }
    } catch (error) {
      error.completed = completed;
      error.snapshot = snapshot;
      throw error;
    }
    return { siteUrl: siteUrl, applied: true, completed: completed, snapshot: snapshot, verification: planSupportPeriods(await inspect()) };
  }
  root.migrateProjectDeviceSupportPeriods = migrateProjectDeviceSupportPeriods;
  root.downloadProjectDeviceSupportPeriodSnapshot = function (result) {
    var snapshot = result && result.snapshot || root.projectDeviceSupportPeriodMigrationSnapshot;
    if (!snapshot) throw new Error("Run dry-run first.");
    var url = URL.createObjectURL(new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" }));
    var anchor = root.document.createElement("a");
    anchor.href = url;
    anchor.download = "support-periods-" + snapshot.siteUrl.split("/").pop() + "-" + snapshot.capturedAt.replace(/[:.]/g, "-") + ".json";
    anchor.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  };
  if (typeof module !== "undefined" && module.exports) module.exports = { planSupportPeriods: planSupportPeriods, migrateProjectDeviceSupportPeriods: migrateProjectDeviceSupportPeriods };
})(typeof globalThis !== "undefined" ? globalThis : window);
