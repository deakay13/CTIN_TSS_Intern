/*
 * Paste this whole file into the browser console while logged into the
 * SharePoint site (https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat), then run:
 *   cleanupTicketRelatedRecords({ ticketId: 3055 })                  // dry-run: only lists what would be deleted
 *   cleanupTicketRelatedRecords({ ticketId: 3055, apply: true })     // actually deletes
 *
 * Deletes every row in these 7 lists whose lookup points at the given ticket
 * item Id (see check-ticket-related-records-console.js to find which lists
 * still have related rows first):
 *   TSS_TicketActivities, TSS_TicketSLA, TSS_TicketSLAEvents,
 *   TSS_TicketParticipants, TSS_NotificationLogs, TSS_RMAEvents,
 *   TSS_RMACases
 * Uses the browser's own SharePoint session (cookies), no client secret needed.
 */
(function initCleanupTicketRelatedRecords(globalObject) {
  "use strict";

  var SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";

  var CLEANUP_LISTS = [
    { list: "TSS_TicketActivities", field: "TicketIdId", label: "Worklog / hoạt động ticket" },
    { list: "TSS_TicketSLA", field: "TicketIdId", label: "SLA của ticket" },
    { list: "TSS_TicketSLAEvents", field: "TicketIdId", label: "Sự kiện SLA" },
    { list: "TSS_TicketParticipants", field: "TicketIdId", label: "Người tham gia ticket" },
    { list: "TSS_NotificationLogs", field: "TicketIdId", label: "Log thông báo" },
    { list: "TSS_RMAEvents", field: "TicketIdId", label: "Sự kiện RMA" },
    { list: "TSS_RMACases", field: "TicketIdId", label: "Hồ sơ RMA" },
  ];

  function createBrowserClient(options) {
    options = options || {};
    var pageContext = globalObject._spPageContextInfo;
    var siteUrl = options.siteUrl || (pageContext && pageContext.webAbsoluteUrl) || SITE_URL;
    var fetchImpl = options.fetchImpl || globalObject.fetch;
    if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required.");

    function listUrl(listTitle, suffix) {
      return siteUrl + "/_api/web/lists/getByTitle('" + encodeURIComponent(listTitle).replace(/'/g, "%27") + "')" + suffix;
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

    async function request(url, options) {
      options = options || {};
      var headers = Object.assign({ Accept: "application/json;odata=nometadata" }, options.headers || {});
      if ((options.method || "GET") !== "GET") headers["X-RequestDigest"] = await digest();
      var response = await fetchImpl(url, Object.assign({ credentials: "same-origin" }, options, { headers: headers }));
      if (!response.ok) throw new Error("SharePoint " + response.status + ": " + await response.text());
      var text = await response.text();
      return text ? JSON.parse(text) : undefined;
    }

    return {
      findIdsByLookup: async function findIdsByLookup(listTitle, field, ticketId) {
        var filter = encodeURIComponent(field + " eq " + Number(ticketId));
        var nextUrl = listUrl(listTitle, "/items?$select=Id&$filter=" + filter + "&$top=500");
        var items = [];
        while (nextUrl) {
          var body = await request(nextUrl);
          items = items.concat((body && body.value) || []);
          nextUrl = body && (body["@odata.nextLink"] || body["odata.nextLink"]) || null;
        }
        return items.map(function pick(item) { return item.Id; });
      },
      deleteItem: function deleteItem(listTitle, id) {
        return request(listUrl(listTitle, "/items(" + Number(id) + ")"), {
          method: "POST",
          headers: { "IF-MATCH": "*", "X-HTTP-Method": "DELETE" },
        });
      },
    };
  }

  async function cleanupTicketRelatedRecords(options) {
    options = options || {};
    if (!options.ticketId) throw new Error("Missing options.ticketId (numeric SharePoint item Id), e.g. cleanupTicketRelatedRecords({ ticketId: 3055 })");

    var client = options.client || createBrowserClient(options);
    var summary = [];

    for (var i = 0; i < CLEANUP_LISTS.length; i += 1) {
      var entry = CLEANUP_LISTS[i];
      var ids = await client.findIdsByLookup(entry.list, entry.field, options.ticketId);

      if (ids.length === 0) {
        console.log(entry.list + " (" + entry.label + "): không có dòng nào cần xóa.");
        summary.push({ list: entry.list, found: 0, deleted: 0, failed: [] });
        continue;
      }

      if (!options.apply) {
        console.log(entry.list + " (" + entry.label + "): sẽ xóa " + ids.length + " dòng, Id = [" + ids.join(", ") + "] (chưa xóa, chạy lại với apply: true).");
        summary.push({ list: entry.list, found: ids.length, deleted: 0, failed: [] });
        continue;
      }

      var deleted = 0;
      var failed = [];
      for (var j = 0; j < ids.length; j += 1) {
        try {
          await client.deleteItem(entry.list, ids[j]);
          deleted += 1;
        } catch (error) {
          failed.push({ id: ids[j], error: error.message });
        }
      }
      console.log(entry.list + " (" + entry.label + "): đã xóa " + deleted + "/" + ids.length + " dòng." + (failed.length ? " Lỗi: " + JSON.stringify(failed) : ""));
      summary.push({ list: entry.list, found: ids.length, deleted: deleted, failed: failed });
    }

    var totalFound = summary.reduce(function sum(total, entry) { return total + entry.found; }, 0);
    var totalDeleted = summary.reduce(function sum(total, entry) { return total + entry.deleted; }, 0);
    console.log("\nTổng kết: tìm thấy " + totalFound + " dòng liên quan, đã xóa " + totalDeleted + (options.apply ? "" : " (chế độ xem trước, chưa xóa thật — chạy lại với apply: true để xóa)") + ".");

    return summary;
  }

  var exported = {
    SITE_URL: SITE_URL,
    CLEANUP_LISTS: CLEANUP_LISTS,
    createBrowserClient: createBrowserClient,
    cleanupTicketRelatedRecords: cleanupTicketRelatedRecords,
  };
  globalObject.cleanupTicketRelatedRecords = cleanupTicketRelatedRecords;
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
})(typeof globalThis !== "undefined" ? globalThis : window);
