/*
 * Paste this whole file into the browser console while logged into the
 * SharePoint site (https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat), then run:
 *   checkDeleteTicket({ ticketCode: "TSS-202609-0022" })                    // find only
 *   checkDeleteTicket({ ticketCode: "TSS-202609-0022", apply: true })       // find and delete
 * Uses the browser's own SharePoint session (cookies), no client secret needed.
 * The current SharePoint web is selected automatically from _spPageContextInfo.
 */
(function initCheckDeleteTicket(globalObject) {
  "use strict";

  var SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  var LIST_TITLE = "TSS_Tickets";
  var SELECT_FIELDS = "Id,TicketCode,Title,Subject,CustomerCode,ProjectCode,Status";

  function escapeOData(value) {
    return String(value).replace(/'/g, "''");
  }

  function createBrowserClient(options) {
    options = options || {};
    var pageContext = globalObject._spPageContextInfo;
    var siteUrl = options.siteUrl || (pageContext && pageContext.webAbsoluteUrl) || SITE_URL;
    var fetchImpl = options.fetchImpl || globalObject.fetch;
    if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required.");

    function listUrl(suffix) {
      return siteUrl + "/_api/web/lists/getByTitle('" + encodeURIComponent(LIST_TITLE).replace(/'/g, "%27") + "')" + suffix;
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
      findByTicketCode: async function findByTicketCode(ticketCode) {
        var filter = "TicketCode eq '" + escapeOData(ticketCode) + "'";
        var body = await request(listUrl("/items?$select=" + SELECT_FIELDS + "&$filter=" + encodeURIComponent(filter) + "&$top=1"));
        var items = body.value || [];
        return items[0] || null;
      },
      deleteItem: function deleteItem(id) {
        return request(listUrl("/items(" + Number(id) + ")"), {
          method: "POST",
          headers: { "IF-MATCH": "*", "X-HTTP-Method": "DELETE" },
        });
      },
    };
  }

  async function checkDeleteTicket(options) {
    options = options || {};
    if (!options.ticketCode) throw new Error("Missing options.ticketCode, e.g. checkDeleteTicket({ ticketCode: 'TSS-202609-0022' })");

    var client = options.client || createBrowserClient(options);
    var ticket = await client.findByTicketCode(options.ticketCode);

    if (!ticket) {
      console.log('Không tìm thấy ticket "' + options.ticketCode + '".');
      return { found: false, deleted: false };
    }

    console.log("Tìm thấy ticket:", ticket);

    if (!options.apply) {
      console.log("Chỉ kiểm tra (chưa xóa). Gọi lại với { apply: true } để xóa ticket này.");
      return { found: true, deleted: false, ticket: ticket };
    }

    console.log("Đang xóa ticket Id=" + ticket.Id + ' ("' + ticket.TicketCode + '")...');
    await client.deleteItem(ticket.Id);
    console.log("Đã xóa ticket thành công.");
    return { found: true, deleted: true, ticket: ticket };
  }

  var exported = {
    SITE_URL: SITE_URL,
    LIST_TITLE: LIST_TITLE,
    createBrowserClient: createBrowserClient,
    checkDeleteTicket: checkDeleteTicket,
  };
  globalObject.checkDeleteTicket = checkDeleteTicket;
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
})(typeof globalThis !== "undefined" ? globalThis : window);
