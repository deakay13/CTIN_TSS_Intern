/*
 * Dán file vào Console của SharePoint đã đăng nhập rồi chạy:
 *   var readiness = await checkIntakeTicketReplyReadiness();
 *   copy(JSON.stringify(readiness, null, 2));
 * Chỉ GET trên ho-tro-ky-thuat. Không đọc nội dung email hay tải attachment.
 * Kiểm tra liên kết hiện tại của các Intake thuộc 2 conversation đã phát hiện.
 */
(function initReplyReadiness(root) {
  "use strict";
  const SITE = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  const INTAKE_IDS = [189, 190, 191, 211, 213, 214, 215];
  const LISTS = ["TSS_IntakeRequests", "TSS_IntakeMessages", "TSS_Tickets",
    "TSS_TicketCommunicationThreads", "TSS_TicketCommunicationMessages", "TSS_TicketCommunicationArchive"];
  const base = (list) => SITE + "/_api/web/lists/getByTitle('" + list + "')";
  const lookupId = (value) => value && Number(value.Id || value.ID) || null;
  async function checkIntakeTicketReplyReadiness(options) {
    const fetchImpl = options?.fetchImpl || root.fetch.bind(root);
    const errors = [];
    async function get(url) {
      const target = new URL(url, SITE + "/");
      if (target.origin !== new URL(SITE).origin || !target.pathname.startsWith(new URL(SITE).pathname + "/_api/")) {
        throw new Error("URL ngoài site được phép.");
      }
      const response = await fetchImpl(target.href, { method: "GET", credentials: "same-origin",
        headers: { Accept: "application/json;odata=nometadata" } });
      if (!response.ok) throw new Error("SharePoint HTTP " + response.status);
      return response.json();
    }
    async function collection(url, max = 500) {
      const rows = [];
      let next = url;
      const visited = new Set();
      while (next && rows.length < max) {
        if (visited.has(next)) throw new Error("nextLink bị lặp.");
        visited.add(next);
        const body = await get(next);
        const page = body.value || body.d?.results;
        if (!Array.isArray(page)) throw new Error("Response collection không hợp lệ.");
        const remaining = max - rows.length;
        rows.push(...page.slice(0, remaining));
        next = body["@odata.nextLink"] || body["odata.nextLink"] || body.d?.__next;
        if (page.length > remaining) return { rows, complete: false };
      }
      return { rows, complete: !next };
    }
    async function inspect(label, read) {
      try { return await read(); }
      catch (error) { errors.push({ step: label, error: error.message }); return null; }
    }
    const schemas = {};
    for (const list of LISTS) {
      schemas[list] = await inspect("schema:" + list, async () => {
        const metadata = await get(base(list) + "?$select=Id,Title,BaseTemplate,ItemCount,EnableAttachments,RootFolder/ServerRelativeUrl&$expand=RootFolder");
        const fields = await collection(base(list) + "/fields?$select=InternalName,TypeAsString,Required,Indexed,EnforceUniqueValues,Hidden&$top=200");
        return { metadata: metadata.d || metadata, fieldsComplete: fields.complete,
          fields: fields.rows.filter((field) => !field.Hidden).map(({ Hidden, ...field }) => field) };
      });
    }
    const intakes = [];
    for (const id of INTAKE_IDS) {
      const row = await inspect("intake:" + id, () => get(base("TSS_IntakeRequests") + "/items(" + id + ")"
        + "?$select=Id,IntakeCode,Status,Created,Modified,ConfirmedTicketId/Id,MatchedTicketId/Id&$expand=ConfirmedTicketId,MatchedTicketId"));
      if (row) intakes.push(row.d || row);
    }
    const ticketIds = Array.from(new Set(intakes.flatMap((row) => [lookupId(row.ConfirmedTicketId), lookupId(row.MatchedTicketId)]).filter(Boolean)));
    const tickets = [];
    const threads = [];
    const messageSummaries = [];
    for (const id of ticketIds) {
      const ticket = await inspect("ticket:" + id, () => get(base("TSS_Tickets") + "/items(" + id + ")?$select=Id,TicketCode,Status,Created,Modified"));
      if (ticket) tickets.push(ticket.d || ticket);
      const threadPage = await inspect("threads:" + id, () => collection(base("TSS_TicketCommunicationThreads")
        + "/items?$select=Id,ThreadKey,TicketId/Id,Audience,Status,ExternalConversationId,LastInboundAt,LastMessageAt,HasNewInbound"
        + "&$expand=TicketId&$filter=" + encodeURIComponent("TicketIdId eq " + id) + "&$top=200"));
      threads.push({ ticketId: id, ...threadPage });
      const messages = await inspect("messages:" + id, () => collection(base("TSS_TicketCommunicationMessages")
        + "/items?$select=Id,TicketId/Id,ThreadId/Id,Direction,ArchiveStatus,DeliveryStatus,ReceivedAt,SentAt,InternetMessageId,IdempotencyKey"
        + "&$expand=TicketId,ThreadId&$filter=" + encodeURIComponent("TicketIdId eq " + id) + "&$top=200"));
      messageSummaries.push({ ticketId: id, complete: messages?.complete ?? false,
        total: messages?.rows.length ?? null,
        inbound: messages?.rows.filter((row) => row.Direction === "Inbound").length ?? null,
        archiveNotSucceededIds: messages?.rows.filter((row) => row.ArchiveStatus !== "Succeeded").map((row) => row.Id) || [],
        // Metadata only: no message bodies, recipients, signed links or attachment names.
        rows: messages?.rows || [],
      });
    }
    const conversationGroups = [[189, 190, 191], [211, 213, 214, 215]].map((ids) => {
      const parents = intakes.filter((row) => ids.includes(row.Id));
      const linkedTicketIds = Array.from(new Set(parents.flatMap((row) => [lookupId(row.ConfirmedTicketId), lookupId(row.MatchedTicketId)]).filter(Boolean)));
      return { intakeIds: ids, linkedTicketIds, allIntakesRead: parents.length === ids.length,
        requiresManualRouting: linkedTicketIds.length > 1 };
    });
    const report = { siteUrl: SITE, generatedAt: new Date().toISOString(), schemas, intakes, tickets, threads,
      messageSummaries, conversationGroups, errors,
      note: "Chỉ xác minh dữ liệu/schema. Không chứng minh listener inbound đang hoạt động hoặc quyền của connection owner trong flow." };
    root.console.table(conversationGroups);
    root.console.log(report);
    return report;
  }
  root.checkIntakeTicketReplyReadiness = checkIntakeTicketReplyReadiness;
  if (typeof module !== "undefined" && module.exports) module.exports = { checkIntakeTicketReplyReadiness };
})(typeof globalThis !== "undefined" ? globalThis : window);
