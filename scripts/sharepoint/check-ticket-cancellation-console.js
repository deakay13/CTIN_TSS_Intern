/*
 * Paste this whole file into the browser console while logged into the
 * SharePoint site (https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat), then run:
 *   checkTicketCancellation({ ticketCode: "TSS-202609-0042", expectedActorEmail: "datnt@ctin.vn" })
 * or by list item Id:
 *   checkTicketCancellation({ ticketId: 3075, expectedActorEmail: "datnt@ctin.vn" })
 *
 * Read-only. Answers two questions:
 *   1. Is the ticket really Cancelled in TSS_Tickets (current row + version history)?
 *   2. Who requested the cancel (Author of the Cancelled SLA journal in
 *      TSS_TicketActivities) and who wrote Status=Cancelled (Editor of the
 *      ticket version)? A pending cancel completed later by reconcile is written
 *      by whoever opened the ticket detail, so the two can differ.
 */
(function initCheckTicketCancellation(globalObject) {
  "use strict";

  var SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  var TICKET_LIST = "TSS_Tickets";
  var ACTIVITY_LIST = "TSS_TicketActivities";

  function createBrowserClient(options) {
    options = options || {};
    var pageContext = globalObject._spPageContextInfo;
    var siteUrl = options.siteUrl || (pageContext && pageContext.webAbsoluteUrl) || SITE_URL;
    var fetchImpl = options.fetchImpl || globalObject.fetch;

    function listUrl(listTitle, suffix) {
      return siteUrl + "/_api/web/lists/getByTitle('" + encodeURIComponent(listTitle).replace(/'/g, "%27") + "')" + suffix;
    }

    async function get(url) {
      var response = await fetchImpl(url, { credentials: "same-origin", headers: { Accept: "application/json;odata=nometadata" } });
      var text = await response.text();
      var body = text ? JSON.parse(text) : {};
      if (!response.ok) {
        var message = (body.error && body.error.message && (body.error.message.value || body.error.message)) || ("SharePoint HTTP " + response.status);
        throw new Error(String(message));
      }
      return body;
    }

    async function getAll(url) {
      var items = [];
      while (url) {
        var body = await get(url);
        items = items.concat(body.value || []);
        url = body["@odata.nextLink"] || body["odata.nextLink"] || null;
      }
      return items;
    }

    var ticketQuery = "$select=Id,TicketCode,Status,Modified,Editor/EMail,Editor/Title&$expand=Editor";
    return {
      getTicket: async function getTicket(ref) {
        if (ref.ticketId) return get(listUrl(TICKET_LIST, "/items(" + Number(ref.ticketId) + ")?" + ticketQuery));
        var code = String(ref.ticketCode).replace(/'/g, "''");
        var rows = await getAll(listUrl(TICKET_LIST, "/items?" + ticketQuery + "&$filter=" + encodeURIComponent("TicketCode eq '" + code + "'") + "&$top=2"));
        if (rows.length !== 1) throw new Error("Tìm thấy " + rows.length + " ticket với TicketCode " + ref.ticketCode + ".");
        return rows[0];
      },
      getVersions: function getVersions(ticketId) {
        return getAll(listUrl(TICKET_LIST, "/items(" + Number(ticketId) + ")/versions"));
      },
      getActivities: function getActivities(ticketId) {
        return getAll(listUrl(ACTIVITY_LIST, "/items?$select=Id,ActivityType,Content,NewValueJson,OccurredAt,PersistenceState,IdempotencyKey,Created,Author/EMail,Author/Title"
          + "&$expand=Author&$filter=" + encodeURIComponent("TicketIdId eq " + Number(ticketId)) + "&$orderby=OccurredAt asc&$top=500"));
      },
    };
  }

  function email(user) {
    return user ? String(user.EMail || user.Email || user.LookupValue || user.Title || "").toLowerCase() : "";
  }

  /** Pure analysis so it can be tested without SharePoint. */
  function analyzeCancellation(ticket, versions, activities, expectedActorEmail) {
    var cancelPrefix = "ticket-sla:" + ticket.Id + ":Cancelled:";
    var cancelRows = activities.filter(function isCancel(row) {
      return typeof row.IdempotencyKey === "string" && row.IdempotencyKey.indexOf(cancelPrefix) === 0;
    });
    var journals = cancelRows.filter(function isJournal(row) { return !/:(failure|superseded)$/.test(row.IdempotencyKey); });
    var failures = cancelRows.filter(function isFailure(row) { return /:failure$/.test(row.IdempotencyKey); });
    // Versions come newest first; the oldest version with Status=Cancelled is the one that cancelled it.
    var cancelledVersions = versions.filter(function isCancelled(v) { return v.Status === "Cancelled"; });
    var firstCancelled = cancelledVersions[cancelledVersions.length - 1];

    var requestedBy = journals.map(function by(row) { return email(row.Author); });
    var appliedBy = firstCancelled ? email(firstCancelled.Editor) : "";
    var expected = expectedActorEmail ? String(expectedActorEmail).toLowerCase() : "";
    return {
      ticketId: ticket.Id,
      ticketCode: ticket.TicketCode,
      currentStatus: ticket.Status,
      isCancelled: ticket.Status === "Cancelled",
      cancelledAt: firstCancelled ? firstCancelled.Modified || firstCancelled.Created : undefined,
      cancelledVersion: firstCancelled ? firstCancelled.VersionLabel : undefined,
      appliedBy: appliedBy || undefined,
      requestedBy: requestedBy,
      journals: journals.map(function row(r) { return { id: r.Id, state: r.PersistenceState, author: email(r.Author), occurredAt: r.OccurredAt, key: r.IdempotencyKey }; }),
      failureCount: failures.length,
      pendingJournals: journals.filter(function p(r) { return r.PersistenceState === "Pending"; }).length,
      requestedByExpected: expected ? requestedBy.indexOf(expected) >= 0 : undefined,
      appliedByExpected: expected && appliedBy ? appliedBy === expected : undefined,
    };
  }

  async function checkTicketCancellation(options) {
    options = options || {};
    if (!options.ticketId && !options.ticketCode) throw new Error('Cần ticketId hoặc ticketCode, ví dụ checkTicketCancellation({ ticketCode: "TSS-202609-0042" })');
    var client = options.client || createBrowserClient(options);
    var ticket = await client.getTicket(options);
    var results = await Promise.all([client.getVersions(ticket.Id), client.getActivities(ticket.Id)]);
    var report = analyzeCancellation(ticket, results[0], results[1], options.expectedActorEmail);

    console.group("Ticket " + report.ticketCode + " (#" + report.ticketId + ")");
    console.log("Trạng thái hiện tại:", report.currentStatus, report.isCancelled ? "→ ĐÃ HỦY" : "→ CHƯA HỦY");
    if (report.cancelledVersion) console.log("Chuyển sang Cancelled ở version", report.cancelledVersion, "lúc", report.cancelledAt, "bởi", report.appliedBy);
    console.log("Người yêu cầu hủy (Author journal):", report.requestedBy.join(", ") || "(không có journal hủy)");
    if (options.expectedActorEmail) console.log("Yêu cầu hủy đúng người (" + options.expectedActorEmail + "):", report.requestedByExpected);
    console.log("Journal còn Pending:", report.pendingJournals, "| Lần đồng bộ lỗi:", report.failureCount);
    if (options.expectedActorEmail && report.appliedBy) {

      console.log("Ghi Status=Cancelled đúng người:", report.appliedByExpected,
        report.appliedByExpected === false ? "(bình thường nếu thao tác Pending được người mở chi tiết đồng bộ lại)" : "");
    }
    console.table(report.journals);
    console.groupEnd();
    return report;
  }

  var exported = { createBrowserClient: createBrowserClient, analyzeCancellation: analyzeCancellation, checkTicketCancellation: checkTicketCancellation };
  globalObject.checkTicketCancellation = checkTicketCancellation;
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
})(typeof globalThis !== "undefined" ? globalThis : window);
