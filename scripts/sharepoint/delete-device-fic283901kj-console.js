/*
 * Paste this whole file into the browser console while logged into the
 * SharePoint site (https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat).
 * Pasting runs a DRY-RUN (changes nothing) and downloads
 * FIC283901KJ-delete-dry-run-<time>.json. To delete for real, run:
 *   deleteDeviceFic283901kj({ apply: true })
 * which downloads FIC283901KJ-delete-apply-<time>.json (backup of everything it touched).
 *
 * Order (the riskiest write goes first, so a failure leaves the rest untouched):
 *   1. TSS_Projects.DeviceId      remove the device from the multi-lookup (etag-checked, re-read to verify)
 *   2. TSS_Tickets.DeviceId       set to empty; ticket rows, history and serial text snapshots are KEPT
 *   3. TSS_ProjectPODevices       recycle the link row
 *   4. re-check every reference, then recycle the TSS_Devices row
 * Rows are recycled (SharePoint recycle bin), not hard-deleted, so they can be restored.
 * Aborts before any write if the device is used by RMA cases, intake requests or device replacements.
 */
(function initDeleteDeviceFic283901kj(globalObject) {
  "use strict";

  var SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  var SERIAL = "FIC283901KJ";
  var DEVICE_LIST = "TSS_Devices";
  var PO_DEVICE_LIST = "TSS_ProjectPODevices";
  var PROJECT_LIST = "TSS_Projects";
  var TICKET_LIST = "TSS_Tickets";
  var VERBOSE = "application/json;odata=verbose";

  // Any row here means the device is still in use: stop before touching anything.
  var BLOCKING_REFERENCES = [
    { list: "TSS_RMACases", field: "OldDeviceIdId" },
    { list: "TSS_RMACases", field: "NewDeviceIdId" },
    { list: "TSS_IntakeRequests", field: "SuggestedDeviceIdId" },
    { list: "TSS_IntakeRequests", field: "SuggestedSerialId" },
    { list: "TSS_DeviceReplacements", field: "OldDeviceIdId" },
    { list: "TSS_DeviceReplacements", field: "NewDeviceIdId" },
  ];

  function createBrowserClient(options) {
    options = options || {};
    var siteUrl = options.siteUrl || SITE_URL;
    var fetchImpl = options.fetchImpl || globalObject.fetch;
    if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required.");
    var entityTypes = {};

    function enc(value) {
      return encodeURIComponent(value);
    }

    function listUrl(listTitle, suffix) {
      return siteUrl + "/_api/web/lists/getByTitle('" + enc(listTitle).replace(/'/g, "%27") + "')" + suffix;
    }

    async function digest() {
      var response = await fetchImpl(siteUrl + "/_api/contextinfo", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json;odata=nometadata" },
      });
      if (!response.ok) throw new Error("Cannot obtain SharePoint request digest.");
      var body = await response.json();
      return body.FormDigestValue || (body.d && body.d.GetContextWebInformation.FormDigestValue);
    }

    async function send(url, requestOptions) {
      requestOptions = requestOptions || {};
      var method = requestOptions.method || "GET";
      var headers = Object.assign({ Accept: "application/json;odata=nometadata" }, requestOptions.headers || {});
      if (method !== "GET") headers["X-RequestDigest"] = await digest();
      var response = await fetchImpl(url, { method: method, credentials: "same-origin", headers: headers, body: requestOptions.body });
      var text = await response.text();
      if (!response.ok) {
        var error = new Error("SharePoint " + response.status + ": " + text);
        error.status = response.status;
        throw error;
      }
      return text ? JSON.parse(text) : undefined;
    }

    async function entityType(listTitle) {
      if (!entityTypes[listTitle]) {
        var body = await send(listUrl(listTitle, "?$select=ListItemEntityTypeFullName"));
        entityTypes[listTitle] = body.ListItemEntityTypeFullName;
      }
      return entityTypes[listTitle];
    }

    return {
      getAll: async function getAll(listTitle, query) {
        query = query || {};
        var nextUrl = listUrl(listTitle, "/items?$select=" + enc(query.select || "*")
          + (query.expand ? "&$expand=" + enc(query.expand) : "")
          + (query.filter ? "&$filter=" + enc(query.filter) : "")
          + "&$top=" + (query.top || 500));
        var items = [];
        while (nextUrl) {
          var body = await send(nextUrl);
          items = items.concat(body.value || []);
          nextUrl = body["@odata.nextLink"] || body["odata.nextLink"] || null;
        }
        return items;
      },
      // Same verbose read + etag the app uses before it updates a project.
      getItemVerbose: async function getItemVerbose(listTitle, id, select, expand) {
        var body = await send(listUrl(listTitle, "/items(" + Number(id) + ")?$select=" + enc(select) + (expand ? "&$expand=" + enc(expand) : "")), { headers: { Accept: VERBOSE } });
        return { data: body.d, etag: body.d.__metadata.etag };
      },
      mergeItem: async function mergeItem(listTitle, id, payload, etag) {
        var type = await entityType(listTitle);
        await send(listUrl(listTitle, "/items(" + Number(id) + ")"), {
          method: "POST",
          headers: { Accept: VERBOSE, "Content-Type": VERBOSE, "OData-Version": "3.0", "IF-MATCH": etag, "X-HTTP-Method": "MERGE" },
          body: JSON.stringify(Object.assign({ __metadata: { type: type } }, payload)),
        });
      },
      recycleItem: async function recycleItem(listTitle, id) {
        await send(listUrl(listTitle, "/items(" + Number(id) + ")/recycle()"), { method: "POST" });
      },
    };
  }

  function linkedIds(value) {
    var rows = Array.isArray(value) ? value : (value && value.results) || [];
    return rows.map(function pick(row) { return row.Id; });
  }

  async function findReferences(client, deviceId) {
    var byDevice = "DeviceIdId eq " + deviceId;
    var refs = {
      poDevices: await client.getAll(PO_DEVICE_LIST, { filter: byDevice }),
      tickets: await client.getAll(TICKET_LIST, { filter: byDevice }),
      projects: [],
      blockers: [],
    };
    // TSS_Projects.DeviceId is multi-lookup: scan the projects instead of filtering on it.
    var projects = await client.getAll(PROJECT_LIST, { select: "Id,ProjectCode,DeviceId/Id", expand: "DeviceId", top: 100 });
    projects.forEach(function each(project) {
      var linked = linkedIds(project.DeviceId);
      if (linked.indexOf(deviceId) >= 0) refs.projects.push({ Id: project.Id, ProjectCode: project.ProjectCode, linkedDeviceCount: linked.length });
    });
    for (var i = 0; i < BLOCKING_REFERENCES.length; i += 1) {
      var blocker = BLOCKING_REFERENCES[i];
      var rows = await client.getAll(blocker.list, { select: "Id", filter: blocker.field + " eq " + deviceId });
      if (rows.length) refs.blockers.push({ list: blocker.list, field: blocker.field, ids: rows.map(function pick(row) { return row.Id; }) });
    }
    return refs;
  }

  function isEmpty(refs) {
    return !refs.poDevices.length && !refs.tickets.length && !refs.projects.length && !refs.blockers.length;
  }

  async function deleteDevice(options) {
    options = options || {};
    var apply = options.apply === true;
    var client = options.client || createBrowserClient(options);
    var log = options.log || function noop() {};
    var report = {
      mode: apply ? "apply" : "dry-run",
      checkedAt: new Date().toISOString(),
      siteUrl: options.siteUrl || SITE_URL,
      serial: SERIAL,
      device: null,
      references: null,
      backup: {},
      actions: [],
      aborted: null,
    };

    var devices = await client.getAll(DEVICE_LIST, { filter: "SerialNumberNormalized eq '" + SERIAL + "'" });
    if (devices.length !== 1) {
      report.aborted = "Cần đúng 1 thiết bị có serial " + SERIAL + "; tìm thấy " + devices.length + ".";
      return report;
    }
    var device = report.device = devices[0];
    var refs = report.references = await findReferences(client, device.Id);
    log("Thiết bị Id " + device.Id + ": " + refs.projects.length + " dự án, " + refs.tickets.length + " ticket, " + refs.poDevices.length + " dòng PO-thiết bị.");

    if (refs.blockers.length) {
      report.aborted = "Thiết bị còn được RMA / intake / thay thế dùng, không thay đổi gì: " + JSON.stringify(refs.blockers);
      return report;
    }
    if (!apply) return report;

    report.backup = {
      device: device,
      poDevices: refs.poDevices,
      projects: [],
      tickets: refs.tickets.map(function keep(ticket) { return { Id: ticket.Id, TicketCode: ticket.TicketCode, previousDeviceId: ticket.DeviceIdId }; }),
    };

    async function step(label, action) {
      try {
        await action();
        report.actions.push(label);
        log("OK: " + label);
      } catch (error) {
        error.message = label + " — " + error.message;
        throw error;
      }
    }

    try {
      for (var p = 0; p < refs.projects.length; p += 1) {
        var project = refs.projects[p];
        await step("Gỡ thiết bị khỏi dự án " + project.ProjectCode, async function unlinkProject() {
          var current = await client.getItemVerbose(PROJECT_LIST, project.Id, "Id,DeviceId/Id", "DeviceId");
          var linked = linkedIds(current.data.DeviceId);
          if (linked.indexOf(device.Id) < 0) return;
          var remaining = linked.filter(function keep(id) { return id !== device.Id; });
          report.backup.projects.push({ Id: project.Id, ProjectCode: project.ProjectCode, previousDeviceIds: linked });
          await client.mergeItem(PROJECT_LIST, project.Id, { DeviceIdId: { results: remaining } }, current.etag);
          var after = linkedIds((await client.getItemVerbose(PROJECT_LIST, project.Id, "Id,DeviceId/Id", "DeviceId")).data.DeviceId);
          if (after.length !== remaining.length || after.indexOf(device.Id) >= 0) {
            throw new Error("đọc lại thấy " + after.length + " thiết bị, mong đợi " + remaining.length + ". Khôi phục từ backup.projects.previousDeviceIds.");
          }
        });
      }

      for (var t = 0; t < refs.tickets.length; t += 1) {
        var ticket = refs.tickets[t];
        await step("Bỏ liên kết thiết bị khỏi ticket " + ticket.TicketCode, async function unlinkTicket() {
          var current = await client.getItemVerbose(TICKET_LIST, ticket.Id, "Id");
          await client.mergeItem(TICKET_LIST, ticket.Id, { DeviceIdId: null }, current.etag);
        });
      }

      for (var o = 0; o < refs.poDevices.length; o += 1) {
        var link = refs.poDevices[o];
        await step("Xóa dòng PO-thiết bị Id " + link.Id, function recycleLink() {
          return client.recycleItem(PO_DEVICE_LIST, link.Id);
        });
      }

      await step("Kiểm tra lại mọi tham chiếu", async function recheck() {
        var again = await findReferences(client, device.Id);
        if (!isEmpty(again)) throw new Error("vẫn còn tham chiếu, không xóa thiết bị: " + JSON.stringify(again));
      });
      await step("Xóa thiết bị Id " + device.Id, function recycleDevice() {
        return client.recycleItem(DEVICE_LIST, device.Id);
      });
    } catch (error) {
      report.aborted = error.message;
    }
    return report;
  }

  function downloadJson(report) {
    var fileName = SERIAL + "-delete-" + report.mode + "-" + report.checkedAt.replace(/[:.]/g, "-") + ".json";
    var blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function revoke() { URL.revokeObjectURL(link.href); }, 1000);
    return fileName;
  }

  async function run(options) {
    options = Object.assign({ log: console.log.bind(console) }, options);
    var report = await deleteDevice(options);
    if (report.aborted) console.error("DỪNG: " + report.aborted);
    else if (report.mode === "dry-run") console.log("Chạy thử xong, chưa thay đổi gì. Xóa thật: deleteDeviceFic283901kj({ apply: true })");
    else console.log("Đã xóa xong thiết bị " + SERIAL + ".");
    console.log("Đã tải file " + downloadJson(report), report);
    return report;
  }

  globalObject.deleteDeviceFic283901kj = run;
  var exported = {
    SITE_URL: SITE_URL,
    SERIAL: SERIAL,
    BLOCKING_REFERENCES: BLOCKING_REFERENCES,
    createBrowserClient: createBrowserClient,
    deleteDevice: deleteDevice,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  else run().catch(function fail(error) { console.error("Chạy thử thất bại:", error); });
})(typeof globalThis !== "undefined" ? globalThis : window);
