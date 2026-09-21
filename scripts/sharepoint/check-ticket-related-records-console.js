/*
 * Paste this whole file into the browser console while logged into the
 * SharePoint site (https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat), then run:
 *   checkTicketRelatedRecords({ ticketId: 3055 })
 * where ticketId is the numeric SharePoint list item Id of the ticket in
 * TSS_Tickets (not the TicketCode string) — use the Id you got back from
 * check-delete-ticket-console.js before deleting it.
 *
 * Read-only: this only queries each related list with $filter on the
 * lookup field pointing back to the ticket and reports how many rows (if
 * any) still reference it. It does not delete anything.
 */
(function initCheckTicketRelatedRecords(globalObject) {
  "use strict";

  var SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";

  // Every SharePoint list known to hold a lookup back to a TSS_Tickets item.
  // field is the REST filter name for the lookup (InternalName + "Id").
  var RELATED_LISTS = [
    { list: "TSS_TicketActivities", field: "TicketIdId", label: "Worklog / hoạt động ticket" },
    { list: "TSS_TicketSLA", field: "TicketIdId", label: "SLA của ticket" },
    { list: "TSS_TicketSLAEvents", field: "TicketIdId", label: "Sự kiện SLA" },
    { list: "TSS_TicketParticipants", field: "TicketIdId", label: "Người tham gia ticket" },
    { list: "TSS_NotificationLogs", field: "TicketIdId", label: "Log thông báo" },
    { list: "TSS_TicketCommunicationThreads", field: "TicketIdId", label: "Luồng trao đổi email" },
    { list: "TSS_TicketCommunicationMessages", field: "TicketIdId", label: "Tin nhắn trao đổi email" },
    { list: "TSS_FormResponses", field: "TicketIdId", label: "Form đóng ticket / workflow" },
    { list: "TSS_RMACases", field: "TicketIdId", label: "Hồ sơ RMA" },
    { list: "TSS_RMAEvents", field: "TicketIdId", label: "Sự kiện RMA" },
    { list: "TSS_IntakeRequests", field: "ConfirmedTicketIdId", label: "Intake đã xác nhận thành ticket này" },
    { list: "TSS_IntakeRequests", field: "MatchedTicketIdId", label: "Intake đã khớp với ticket này" },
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

    return {
      countByLookup: async function countByLookup(listTitle, field, ticketId) {
        var filter = encodeURIComponent(field + " eq " + Number(ticketId));
        var nextUrl = listUrl(listTitle, "/items?$select=Id&$filter=" + filter + "&$top=500");
        var items = [];
        while (nextUrl) {
          var body = await get(nextUrl);
          items = items.concat(body.value || []);
          nextUrl = body["@odata.nextLink"] || body["odata.nextLink"] || null;
        }
        return { count: items.length, ids: items.map(function pick(item) { return item.Id; }) };
      },
    };
  }

  async function checkTicketRelatedRecords(options) {
    options = options || {};
    if (!options.ticketId) throw new Error("Missing options.ticketId (numeric SharePoint item Id), e.g. checkTicketRelatedRecords({ ticketId: 3055 })");

    var client = options.client || createBrowserClient(options);
    var results = [];

    for (var i = 0; i < RELATED_LISTS.length; i += 1) {
      var entry = RELATED_LISTS[i];
      try {
        var result = await client.countByLookup(entry.list, entry.field, options.ticketId);
        results.push({ list: entry.list, field: entry.field, label: entry.label, count: result.count, ids: result.ids, error: null });
        if (result.count > 0) {
          console.log(entry.list + " (" + entry.label + "): " + result.count + " dòng liên quan, Id = [" + result.ids.join(", ") + "]");
        } else {
          console.log(entry.list + " (" + entry.label + "): không có dòng liên quan.");
        }
      } catch (error) {
        results.push({ list: entry.list, field: entry.field, label: entry.label, count: null, ids: [], error: error.message });
        console.warn(entry.list + " (" + entry.label + "): lỗi khi kiểm tra - " + error.message);
      }
    }

    var withData = results.filter(function has(result) { return result.count > 0; });
    var withError = results.filter(function has(result) { return result.error; });
    console.log("\nTổng kết: " + withData.length + " bảng còn dữ liệu liên quan, " + withError.length + " bảng kiểm tra lỗi (có thể do tên cột khác hoặc list không tồn tại).");

    return results;
  }

  var exported = {
    SITE_URL: SITE_URL,
    RELATED_LISTS: RELATED_LISTS,
    createBrowserClient: createBrowserClient,
    checkTicketRelatedRecords: checkTicketRelatedRecords,
  };
  globalObject.checkTicketRelatedRecords = checkTicketRelatedRecords;
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
})(typeof globalThis !== "undefined" ? globalThis : window);
