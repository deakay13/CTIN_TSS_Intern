/*
 * Dán toàn bộ file vào Console trên trang SharePoint đã đăng nhập, sau đó chạy:
 *   var report = await checkEmailReplyDedup();
 *   copy(JSON.stringify(report, null, 2)); // tùy chọn, lệnh DevTools
 * Site cố định: https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat
 * Chỉ GET; không xóa email, sửa dữ liệu hoặc thay đổi flow.
 * Tối đa 10000 bản ghi/list, phân trang 500. Có thể tăng maxItemsPerList.
 * Đây là bằng chứng dữ liệu hiện tại, không phải kiểm thử run history của flow.
 */
(function initEmailReplyDedup(globalObject) {
  "use strict";
  const SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  const FIELDS = {
    TSS_IntakeRequests: ["Id", "IntakeCode", "Subject", "Status", "SourceType", "SourceMessageId", "Created", "ReceivedAt", "ConfirmedTicketId", "MatchedTicketId"],
    TSS_Tickets: ["Id", "TicketCode", "Subject", "Status", "Created"],
    TSS_IntakeMessages: ["Id", "IntakeId", "InternetMessageId", "IdempotencyKey", "ConversationId", "IsPrimary", "ReceivedAt"],
  };
  const key = (value) => String(value || "").trim().toLowerCase();
  const lookupId = (value) => value && Number(value.Id || value.ID) || null;
  const unique = (values) => Array.from(new Set(values.filter(Boolean)));
  function group(rows, getKey) {
    const result = new Map();
    rows.forEach((row) => {
      const id = getKey(row);
      if (id) result.set(id, (result.get(id) || []).concat(row));
    });
    return result;
  }
  function analyze(data) {
    const intakes = data.TSS_IntakeRequests || [];
    const tickets = data.TSS_Tickets || [];
    const messages = data.TSS_IntakeMessages || [];
    const intakeById = new Map(intakes.map((row) => [row.Id, row]));
    const ticketById = new Map(tickets.map((row) => [row.Id, row]));
    const findings = [];
    const duplicates = (rows, field, list) => {
      group(rows, (row) => key(row[field])).forEach((items, value) => {
        if (items.length > 1) findings.push({
          kind: "DUPLICATE_MESSAGE_ID", evidence: "exact-key", list, field,
          value, ids: items.map((row) => row.Id),
        });
      });
    };
    duplicates(intakes, "SourceMessageId", "TSS_IntakeRequests");
    duplicates(messages, "InternetMessageId", "TSS_IntakeMessages");
    duplicates(messages, "IdempotencyKey", "TSS_IntakeMessages");
    const conversations = [];
    // Conversation IDs are opaque: do not lowercase them.
    group(messages, (row) => String(row.ConversationId || "").trim()).forEach((items, conversationId) => {
      const intakeIds = unique(items.map((row) => lookupId(row.IntakeId)));
      const parents = intakeIds.map((id) => intakeById.get(id)).filter(Boolean);
      const confirmedTicketIds = unique(parents.map((row) => lookupId(row.ConfirmedTicketId)));
      const matchedTicketIds = unique(parents.map((row) => lookupId(row.MatchedTicketId)));
      const detail = {
        conversationId, messageIds: items.map((row) => row.Id), intakeIds,
        primaryCount: items.filter((row) => row.IsPrimary === true || row.IsPrimary === 1).length,
        replyCount: items.filter((row) => row.IsPrimary === false || row.IsPrimary === 0).length,
        intakes: parents.map((row) => ({ id: row.Id, code: row.IntakeCode, status: row.Status, created: row.Created })),
        confirmedTicketIds, matchedTicketIds,
        tickets: unique(confirmedTicketIds.concat(matchedTicketIds)).map((id) => ({
          id, code: ticketById.get(id)?.TicketCode, foundInScan: ticketById.has(id),
        })),
      };
      conversations.push(detail);
      if (intakeIds.length > 1) findings.push({
        kind: "CONVERSATION_MULTIPLE_INTAKES", evidence: "same-conversation-review-required", ...detail,
      });
      if (confirmedTicketIds.length > 1) findings.push({
        kind: "CONVERSATION_MULTIPLE_CONFIRMED_TICKETS", evidence: "same-conversation-review-required", ...detail,
      });
    });
    // Subject matches are only leads, never proof of duplication. A valid
    // Intake -> Ticket conversion normally retains the same subject.
    const subjectKey = (row) => key(row.Subject).replace(/^(?:(?:re|fw|fwd)\s*:\s*)+/i, "").trim();
    const subjectRows = intakes.map((row) => ({ ...row, list: "TSS_IntakeRequests" }))
      .concat(tickets.map((row) => ({ ...row, list: "TSS_Tickets" })));
    group(subjectRows, subjectKey).forEach((rows, subject) => {
      if (rows.length < 2 || !rows.some((row) => /^(re|fw|fwd)\s*:/i.test(String(row.Subject || "").trim()))) return;
      if (rows.length === 2) {
        const intake = rows.find((row) => row.list === "TSS_IntakeRequests");
        const ticket = rows.find((row) => row.list === "TSS_Tickets");
        if (intake && ticket && [lookupId(intake.ConfirmedTicketId), lookupId(intake.MatchedTicketId)].includes(ticket.Id)) return;
      }
      findings.push({ kind: "SIMILAR_REPLY_SUBJECT", evidence: "heuristic-only", subject,
        records: rows.map((row) => ({ list: row.list, id: row.Id, subject: row.Subject, created: row.Created })),
      });
    });
    return {
      findings, conversations,
      observedReplyConversationsOnSingleIntake: conversations.filter((row) => row.intakeIds.length === 1 && row.replyCount > 0).length,
      coverage: {
        emailIntakesWithoutSourceMessageId: intakes.filter((row) => row.SourceType === "Email" && !key(row.SourceMessageId)).map((row) => row.Id),
        messagesWithoutConversationId: messages.filter((row) => !row.ConversationId).map((row) => row.Id),
        messagesWithoutParentInScan: messages.filter((row) => !intakeById.has(lookupId(row.IntakeId))).map((row) => row.Id),
      },
    };
  }
  async function checkEmailReplyDedup(options) {
    const settings = options || {};
    const limit = settings.maxItemsPerList === undefined ? 10000 : settings.maxItemsPerList;
    if (!Number.isSafeInteger(limit) || limit < 1) throw new Error("maxItemsPerList phải là số nguyên dương.");
    const fetchImpl = settings.fetchImpl || globalObject.fetch.bind(globalObject);
    async function get(url) {
      const target = new URL(url, SITE_URL + "/");
      if (target.origin !== new URL(SITE_URL).origin || !target.pathname.startsWith(new URL(SITE_URL).pathname + "/_api/")) {
        throw new Error("URL nằm ngoài API của site ho-tro-ky-thuat.");
      }
      const response = await fetchImpl(target.href, {
        method: "GET", credentials: "same-origin", headers: { Accept: "application/json;odata=nometadata" },
      });
      if (!response.ok) throw new Error("SharePoint HTTP " + response.status + ". Kiểm tra đăng nhập/quyền hoặc giới hạn truy vấn.");
      const body = await response.json();
      if (!Array.isArray(body.value) && !Array.isArray(body.d?.results)) throw new Error("SharePoint trả về định dạng không hợp lệ.");
      return { rows: body.value || body.d.results, next: body["@odata.nextLink"] || body["odata.nextLink"] || body.d?.__next };
    }
    const data = {};
    const scans = [];
    for (const [list, fields] of Object.entries(FIELDS)) {
      const base = SITE_URL + "/_api/web/lists/getByTitle('" + list + "')";
      const scan = { list, count: 0, complete: false, missingFields: [], error: null };
      data[list] = [];
      try {
        let schemaUrl = base + "/fields?$select=InternalName,TypeAsString&$top=500";
        const schema = new Map();
        while (schemaUrl) {
          const page = await get(schemaUrl);
          page.rows.forEach((field) => schema.set(field.InternalName.toLowerCase(), field));
          schemaUrl = page.next;
        }
        const select = [];
        const expand = [];
        fields.forEach((field) => {
          const definition = schema.get(field.toLowerCase());
          if (!definition) { scan.missingFields.push(field); return; }
          if (["Lookup", "User"].includes(definition.TypeAsString)) {
            select.push(field + "/Id"); expand.push(field);
          } else select.push(field);
        });
        if (!select.includes("Id")) throw new Error("Không tìm thấy cột Id.");
        let next = base + "/items?$select=" + select.join(",") + "&$orderby=Id desc&$top=" + Math.min(500, limit)
          + (expand.length ? "&$expand=" + expand.join(",") : "");
        while (next && data[list].length < limit) {
          const page = await get(next);
          const remaining = limit - data[list].length;
          data[list].push(...page.rows.slice(0, remaining));
          next = page.next;
          scan.complete = !next && page.rows.length <= remaining;
        }
      } catch (error) { scan.error = error.message; }
      scan.count = data[list].length;
      scans.push(scan);
    }
    const result = analyze(data);
    const report = {
      siteUrl: SITE_URL, generatedAt: new Date().toISOString(), scans, ...result,
      conclusion: scans.some((scan) => !scan.complete || scan.error || scan.missingFields.length)
        ? "Dữ liệu chưa đầy đủ; xem scans. Không thể kết luận cơ chế chống trùng hoạt động đầy đủ."
        : "Đã đọc hết dữ liệu hiện có trong phạm vi quyền tài khoản. Kết quả là dấu hiệu để đối chiếu; cần run history/email gốc để xác nhận flow đã bỏ qua reply.",
      limitations: [
        "Một conversation có nhiều Intake/Ticket có thể là tách yêu cầu có chủ đích, cần kiểm tra nghiệp vụ.",
        "Trạng thái Intake hiện tại không chứng minh trạng thái tại thời điểm reply tới.",
        "Không thấy bản ghi trùng không chứng minh mọi reply đã được chặn; không đọc mailbox, bản ghi đã xóa hoặc dữ liệu bị giới hạn quyền.",
        "Ticket không liên kết qua Intake chỉ được gợi ý theo tiêu đề; trùng tiêu đề không phải bằng chứng trùng email.",
      ],
    };
    globalObject.console.table(scans);
    globalObject.console.table(result.findings.map((row) => ({ kind: row.kind, evidence: row.evidence, key: row.conversationId || row.value || row.subject })));
    globalObject.console.log(report.conclusion, report);
    return report;
  }
  globalObject.checkEmailReplyDedup = checkEmailReplyDedup;
  if (typeof module !== "undefined" && module.exports) module.exports = { analyze, checkEmailReplyDedup };
})(typeof globalThis !== "undefined" ? globalThis : window);
