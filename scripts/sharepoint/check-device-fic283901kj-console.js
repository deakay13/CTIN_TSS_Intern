/*
 * Paste this whole file into the browser console while logged into the
 * SharePoint site (https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat).
 * It runs immediately and, when finished, downloads
 * FIC283901KJ-sharepoint-check-<time>.json.
 *
 * Read-only: it finds the TSS_Devices row for serial FIC283901KJ, then reads
 * every row that references the device (lookups), the full history of the
 * tickets / RMA cases / intake requests tied to it, and every other row in
 * small TSS_ lists whose text mentions the serial or device code.
 * It does not update or delete anything.
 */
(function initCheckDeviceFic283901kj(globalObject) {
  "use strict";

  var SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  var SERIAL = "FIC283901KJ";
  var DEVICE_LIST = "TSS_Devices";
  var PROJECT_LIST = "TSS_Projects";
  // Lists bigger than this are not scanned for text (TSS_Devices, TSS_ProjectPODevices); they are covered by the lookups below.
  var SCAN_MAX_ITEMS = 2000;

  // {id} = SharePoint Id of the TSS_Devices row, {serial} = SERIAL. Fields are FK names (lookup InternalName + "Id").
  var DIRECT_REFERENCES = [
    {
      list: "TSS_ProjectPODevices",
      filter: "DeviceIdId eq {id}",
      select: "*,ProjectId/Id,ProjectId/ProjectCode,ProjectPOId/Id,ProjectPOId/POCode",
      expand: "ProjectId,ProjectPOId",
    },
    { list: "TSS_Tickets", filter: "DeviceIdId eq {id}" },
    { list: "TSS_Tickets", filter: "SerialNumber eq '{serial}'" },
    { list: "TSS_RMACases", filter: "OldDeviceIdId eq {id}" },
    { list: "TSS_RMACases", filter: "NewDeviceIdId eq {id}" },
    { list: "TSS_IntakeRequests", filter: "SuggestedDeviceIdId eq {id}" },
    { list: "TSS_IntakeRequests", filter: "SuggestedSerialId eq {id}" },
    { list: "TSS_DeviceReplacements", filter: "OldDeviceIdId eq {id}" },
    { list: "TSS_DeviceReplacements", filter: "NewDeviceIdId eq {id}" },
  ];

  // Rows that hang off a found row. Order matters: tickets first, because they add RMA cases and intake requests.
  var CHILDREN = {
    TSS_Tickets: [
      { list: "TSS_TicketActivities", field: "TicketIdId" },
      { list: "TSS_TicketSLA", field: "TicketIdId" },
      { list: "TSS_TicketSLAEvents", field: "TicketIdId" },
      { list: "TSS_TicketParticipants", field: "TicketIdId" },
      { list: "TSS_NotificationLogs", field: "TicketIdId" },
      { list: "TSS_TicketCommunicationThreads", field: "TicketIdId" },
      { list: "TSS_TicketCommunicationMessages", field: "TicketIdId" },
      { list: "TSS_FormResponses", field: "TicketIdId" },
      { list: "TSS_RMACases", field: "TicketIdId" },
      { list: "TSS_RMAEvents", field: "TicketIdId" },
      { list: "TSS_DeviceReplacements", field: "TicketIdId" },
      { list: "TSS_IntegrationLogs", field: "TicketIdId" },
      { list: "TSS_IntakeRequests", field: "ConfirmedTicketIdId" },
      { list: "TSS_IntakeRequests", field: "MatchedTicketIdId" },
    ],
    TSS_RMACases: [
      { list: "TSS_RMAEvents", field: "RmaCaseIdId" },
      { list: "TSS_DeviceReplacements", field: "RmaIdId" },
      { list: "TSS_TicketCommunicationThreads", field: "RmaCaseIdId" },
    ],
    // ponytail: duplicates of a duplicate intake are not followed, add recursion if the report shows chains.
    TSS_IntakeRequests: [
      { list: "TSS_IntakeMessages", field: "IntakeIdId" },
      { list: "TSS_IntegrationLogs", field: "IntakeIdId" },
      { list: "TSS_NotificationLogs", field: "IntakeIdId" },
      { list: "TSS_IntakeRequests", field: "DuplicateOfIntakeId" },
    ],
  };

  function createBrowserClient(options) {
    options = options || {};
    var siteUrl = options.siteUrl || SITE_URL;
    var fetchImpl = options.fetchImpl || globalObject.fetch;
    if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required.");

    function enc(value) {
      return encodeURIComponent(value);
    }

    async function get(url) {
      var response = await fetchImpl(url, {
        credentials: "same-origin",
        headers: { Accept: "application/json;odata=nometadata" },
      });
      var text = await response.text();
      var body = text ? JSON.parse(text) : {};
      if (!response.ok) {
        var message = (body.error && body.error.message && (body.error.message.value || body.error.message)) || ("SharePoint HTTP " + response.status);
        var error = new Error(String(message));
        error.status = response.status;
        throw error;
      }
      return body;
    }

    async function pages(firstUrl) {
      var items = [];
      var nextUrl = firstUrl;
      while (nextUrl) {
        var body = await get(nextUrl);
        items = items.concat(body.value || []);
        nextUrl = body["@odata.nextLink"] || body["odata.nextLink"] || null;
      }
      return items;
    }

    return {
      getAll: function getAll(listTitle, query) {
        query = query || {};
        var url = siteUrl + "/_api/web/lists/getByTitle('" + enc(listTitle).replace(/'/g, "%27") + "')/items"
          + "?$select=" + enc(query.select || "*")
          + (query.expand ? "&$expand=" + enc(query.expand) : "")
          + (query.filter ? "&$filter=" + enc(query.filter) : "")
          + "&$top=" + (query.top || 500);
        return pages(url);
      },
      getLists: function getLists() {
        return pages(siteUrl + "/_api/web/lists?$select=Title,ItemCount,Hidden&$top=500");
      },
    };
  }

  function fill(template, device) {
    return template.replace("{id}", String(device.Id)).replace("{serial}", SERIAL);
  }

  function linkedIds(value) {
    var rows = Array.isArray(value) ? value : (value && value.results) || [];
    return rows.map(function pick(row) { return row.Id; });
  }

  function matchedFields(item, needles) {
    return Object.keys(item).filter(function hit(key) {
      var value = item[key];
      var text = String(value !== null && typeof value === "object" ? JSON.stringify(value) : value).toUpperCase();
      return needles.some(function has(needle) { return text.indexOf(needle) >= 0; });
    });
  }

  async function checkDeviceReferences(options) {
    options = options || {};
    var client = options.client || createBrowserClient(options);
    var log = options.log || function noop() {};
    var found = {};
    var report = {
      checkedAt: new Date().toISOString(),
      siteUrl: options.siteUrl || SITE_URL,
      serial: SERIAL,
      devices: [],
      projects: [],
      found: {},
      skippedLists: [],
      errors: [],
      summary: {},
    };

    function add(list, items, via) {
      // The bucket is created even for [], so summary shows every checked list, with 0 when clean.
      var bucket = found[list] || (found[list] = {});
      items.forEach(function each(item) {
        var entry = bucket[item.Id] || (bucket[item.Id] = { Id: item.Id, via: [], item: item });
        if (entry.via.indexOf(via) < 0) entry.via.push(via);
      });
    }

    async function read(list, query) {
      try {
        return await client.getAll(list, query);
      } catch (error) {
        report.errors.push({ list: list, filter: query.filter || null, message: error.message });
        return [];
      }
    }

    // Not wrapped in read(): if this fails, "not found" would be a lie.
    report.devices = await client.getAll(DEVICE_LIST, { filter: "SerialNumberNormalized eq '" + SERIAL + "'" });
    log("Thiết bị " + SERIAL + ": " + report.devices.length + " dòng.");

    var d;
    var r;
    for (d = 0; d < report.devices.length; d += 1) {
      for (r = 0; r < DIRECT_REFERENCES.length; r += 1) {
        var ref = DIRECT_REFERENCES[r];
        var query = { filter: fill(ref.filter, report.devices[d]), select: ref.select, expand: ref.expand };
        add(ref.list, await read(ref.list, query), ref.list + ": " + query.filter);
      }
    }

    // TSS_Projects.DeviceId is multi-lookup: scan the 60-odd projects instead of filtering on it.
    if (report.devices.length) {
      var deviceIds = report.devices.map(function pick(device) { return device.Id; });
      var projects = await read(PROJECT_LIST, { select: "Id,ProjectCode,DeviceId/Id", expand: "DeviceId", top: 100 });
      projects.forEach(function each(project) {
        var linked = linkedIds(project.DeviceId);
        if (linked.some(function has(id) { return deviceIds.indexOf(id) >= 0; })) {
          report.projects.push({ Id: project.Id, ProjectCode: project.ProjectCode, linkedDeviceCount: linked.length, onlyDeviceInProject: linked.length === 1 });
        }
      });
      log("Dự án gắn thiết bị: " + report.projects.length);
    }

    var needles = [SERIAL].concat(report.devices.map(function code(device) { return device.DeviceCode; }))
      .filter(Boolean)
      .map(function upper(value) { return String(value).toUpperCase(); })
      .filter(function unique(value, index, all) { return all.indexOf(value) === index; });
    try {
      var lists = await client.getLists();
      for (var l = 0; l < lists.length; l += 1) {
        var list = lists[l];
        if (list.Hidden || String(list.Title).indexOf("TSS_") !== 0 || !list.ItemCount) continue;
        if (list.ItemCount > SCAN_MAX_ITEMS) {
          report.skippedLists.push({ list: list.Title, itemCount: list.ItemCount, reason: "Quá lớn để quét text, chỉ kiểm tra qua cột lookup." });
          continue;
        }
        var rows = await read(list.Title, {});
        rows.forEach(function each(row) {
          var fields = matchedFields(row, needles);
          if (fields.length) add(list.Title, [row], "text:" + fields.join(","));
        });
      }
    } catch (error) {
      report.errors.push({ list: "(lists)", filter: null, message: error.message });
    }

    var parents = Object.keys(CHILDREN);
    for (var p = 0; p < parents.length; p += 1) {
      var parent = parents[p];
      var ids = Object.keys(found[parent] || {}).map(Number);
      for (var i = 0; i < ids.length; i += 1) {
        for (var c = 0; c < CHILDREN[parent].length; c += 1) {
          var child = CHILDREN[parent][c];
          var childQuery = { filter: child.field + " eq " + ids[i] };
          add(child.list, await read(child.list, childQuery), parent + "#" + ids[i] + " -> " + child.list + "." + child.field);
        }
      }
      log("Lịch sử " + parent + ": " + ids.length + " dòng gốc.");
    }

    Object.keys(found).sort().forEach(function each(list) {
      report.found[list] = Object.keys(found[list]).map(Number).sort(function asc(a, b) { return a - b; })
        .map(function entry(id) { return found[list][id]; });
      report.summary[list] = report.found[list].length;
    });
    return report;
  }

  function downloadJson(report) {
    var fileName = SERIAL + "-sharepoint-check-" + report.checkedAt.replace(/[:.]/g, "-") + ".json";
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
    var report = await checkDeviceReferences(options);
    console.table(report.summary);
    if (report.errors.length) console.warn(report.errors.length + " truy vấn lỗi, xem mục errors trong file JSON.", report.errors);
    console.log("Đã tải file " + downloadJson(report), report);
    return report;
  }

  var exported = {
    SITE_URL: SITE_URL,
    SERIAL: SERIAL,
    DIRECT_REFERENCES: DIRECT_REFERENCES,
    CHILDREN: CHILDREN,
    createBrowserClient: createBrowserClient,
    checkDeviceReferences: checkDeviceReferences,
  };
  globalObject.checkDeviceFic283901kj = run;
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
  else run().catch(function fail(error) { console.error("Kiểm tra thất bại:", error); });
})(typeof globalThis !== "undefined" ? globalThis : window);
