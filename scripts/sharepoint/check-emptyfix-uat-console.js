/*
 * Read-only UAT checker for the staging EmptyFix flow.
 *
 * Paste this file into the browser console on the TestSite SharePoint page.
 * The page must already be signed in.  The script never sends email, calls
 * Power Automate, or writes SharePoint data.
 *
 * First run the readiness check:
 *   var readiness = await checkEmptyFixUat({ case: "readiness" });
 *
 * After Ca 1, use its Intake item Id:
 *   await checkEmptyFixUat({ case: "case1", intakeId: 123 });
 *
 * Before sending each reply, capture a baseline.  Keep the returned object
 * in the console (or copy it as JSON):
 *   var before = await captureEmptyFixUatBaseline({ intakeId: 123, ticketId: 456 });
 *
 * Send the email, wait for the flow run to finish, then verify:
 *   await checkEmptyFixUat({ case: "case2", intakeId: 123, baseline: before });
 *   await checkEmptyFixUat({ case: "case3", intakeId: 123, ticketId: 456, baseline: before });
 *   await checkEmptyFixUat({ case: "case4", intakeId: 123, ticketId: 456, baseline: before });
 *   await checkEmptyFixUat({ case: "case5", intakeId: 123, ticketId: 456, baseline: before });
 *
 * The report checks SharePoint data only.  Always inspect Power Automate run
 * history separately to confirm the run status and the absence of
 * InvalidTemplate errors.
 */
(function initEmptyFixUat(globalObject) {
  "use strict";

  var PAGE_SIZE = 500;
  var MAX_ROWS = 2000;
  var LISTS = [
    "TSS_IntakeRequests",
    "TSS_IntakeMessages",
    "TSS_TicketCommunicationThreads",
    "TSS_TicketCommunicationMessages",
    "TSS_TicketCommunicationArchive",
    "TSS_Tickets",
  ];
  var REQUIRED_FIELDS = {
    TSS_IntakeRequests: ["Id", "IntakeCode", "Subject", "Status", "SourceMessageId", "Created", "Modified", "ConfirmedTicketId", "MatchedTicketId"],
    TSS_IntakeMessages: ["Id", "IntakeId", "InternetMessageId", "IdempotencyKey", "ConversationId", "IsPrimary", "SequenceNo", "ReceivedAt"],
    TSS_TicketCommunicationThreads: ["Id", "ThreadKey", "TicketId", "Audience", "ExternalConversationId", "LastInboundAt", "LastMessageAt", "HasNewInbound"],
    TSS_TicketCommunicationMessages: ["Id", "MessageKey", "TicketId", "ThreadId", "Direction", "ArchiveStatus", "DeliveryStatus", "OriginalEmlUrl", "BodyContentUrl", "InternetMessageId", "IdempotencyKey"],
    TSS_Tickets: ["Id", "TicketCode", "Subject", "Status", "Modified"],
  };
  var SELECT = {
    intake: "Id,IntakeCode,Subject,Status,SourceMessageId,Created,Modified,ConfirmedTicketId/Id,MatchedTicketId/Id",
    intakeMessage: "Id,IntakeId/Id,InternetMessageId,IdempotencyKey,ConversationId,IsPrimary,SequenceNo,ReceivedAt",
    thread: "Id,ThreadKey,TicketId/Id,Audience,ExternalConversationId,Status,LastInboundAt,LastMessageAt,HasNewInbound",
    ticketMessage: "Id,MessageKey,TicketId/Id,ThreadId/Id,Direction,ArchiveStatus,DeliveryStatus,ReceivedAt,SentAt,OriginalEmlUrl,BodyContentUrl,AttachmentsJson,InternetMessageId,IdempotencyKey",
    ticket: "Id,TicketCode,Subject,Status,Modified",
  };

  function unwrap(value) {
    return value && value.d ? value.d : value;
  }

  function rowsOf(value) {
    var body = unwrap(value) || {};
    return Array.isArray(body.value) ? body.value : (Array.isArray(body.results) ? body.results : []);
  }

  function nextOf(value) {
    var body = unwrap(value) || {};
    return body["@odata.nextLink"] || body["odata.nextLink"] || body.__next || null;
  }

  function idOf(value) {
    if (value === null || value === undefined || value === "") return null;
    if (typeof value === "object") value = value.Id || value.ID;
    var id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
  }

  function unique(values) {
    return Array.from(new Set(values.filter(function keep(value) { return value !== null && value !== undefined && value !== ""; })));
  }

  function text(value) {
    return String(value === null || value === undefined ? "" : value).trim();
  }

  function lower(value) {
    return text(value).toLowerCase();
  }

  function sameSet(left, right) {
    var a = unique((left || []).map(String)).sort();
    var b = unique((right || []).map(String)).sort();
    return a.length === b.length && a.every(function equal(value, index) { return value === b[index]; });
  }

  function addedRows(rows, beforeIds) {
    var known = new Set((beforeIds || []).map(String));
    return (rows || []).filter(function isNew(row) { return !known.has(String(row.Id)); });
  }

  function valueUrl(value) {
    if (!value) return "";
    if (typeof value === "object") return text(value.Url || value.url);
    return text(value);
  }

  function odataString(value) {
    return "'" + String(value).replace(/'/g, "''") + "'";
  }

  function normaliseCase(value) {
    var raw = lower(value || "readiness").replace(/\s+/g, "");
    var aliases = {
      "1": "case1", "ca1": "case1", "case1": "case1",
      "2": "case2", "ca2": "case2", "case2": "case2",
      "3": "case3", "ca3": "case3", "case3": "case3",
      "4": "case4", "ca4": "case4", "case4": "case4",
      "5": "case5", "ca5": "case5", "case5": "case5",
      "readiness": "readiness", "ready": "readiness",
    };
    if (!aliases[raw]) throw new Error("case phải là readiness, case1, case2, case3, case4 hoặc case5.");
    return aliases[raw];
  }

  function siteUrlFrom(options) {
    var page = globalObject._spPageContextInfo;
    var site = options.siteUrl || (page && page.webAbsoluteUrl);
    if (!site && globalObject.location) site = globalObject.location.origin + globalObject.location.pathname;
    if (!site) throw new Error("Không xác định được siteUrl; truyền { siteUrl: 'https://.../sites/TestSite' }.");
    return String(site).replace(/\/$/, "");
  }

  function createClient(options) {
    options = options || {};
    var site = siteUrlFrom(options);
    var siteOrigin = new URL(site).origin;
    var sitePath = new URL(site).pathname.replace(/\/$/, "");
    var fetchImpl = options.fetchImpl || globalObject.fetch.bind(globalObject);

    function listUrl(list, suffix) {
      var title = String(list).replace(/'/g, "''");
      return site + "/_api/web/lists/getByTitle('" + title + "')" + (suffix || "");
    }

    function withQuery(path, params) {
      var query = Object.keys(params).filter(function has(value) { return params[value] !== undefined && params[value] !== null; })
        .map(function pair(key) { return key + "=" + encodeURIComponent(params[key]); }).join("&");
      return path + (query ? "?" + query : "");
    }

    async function get(url) {
      var target = new URL(url, site + "/");
      if (target.origin !== siteOrigin || !target.pathname.startsWith(sitePath + "/_api/")) {
        throw new Error("URL nằm ngoài SharePoint site được phép.");
      }
      var response = await fetchImpl(target.href, {
        method: "GET",
        credentials: "same-origin",
        headers: { Accept: "application/json;odata=nometadata" },
      });
      var raw = await response.text();
      var body = raw ? JSON.parse(raw) : {};
      if (!response.ok) {
        var message = body.error && body.error.message && (body.error.message.value || body.error.message);
        var error = new Error(String(message || ("SharePoint HTTP " + response.status)));
        error.status = response.status;
        throw error;
      }
      return body;
    }

    async function collection(url, maxRows) {
      var max = maxRows || MAX_ROWS;
      var result = [];
      var next = url;
      var visited = new Set();
      while (next && result.length < max) {
        if (visited.has(next)) throw new Error("SharePoint nextLink bị lặp.");
        visited.add(next);
        var body = await get(next);
        var page = rowsOf(body);
        var remaining = max - result.length;
        result = result.concat(page.slice(0, remaining));
        next = nextOf(body);
        if (page.length > remaining) return { rows: result, complete: false };
      }
      return { rows: result, complete: !next };
    }

    function items(list, select, filter, expand, orderby) {
      var params = { "$select": select, "$top": PAGE_SIZE };
      if (filter) params["$filter"] = filter;
      if (expand) params["$expand"] = expand;
      if (orderby) params["$orderby"] = orderby;
      return collection(withQuery(listUrl(list, "/items"), params));
    }

    function item(list, id, select, expand) {
      var params = { "$select": select };
      if (expand) params["$expand"] = expand;
      return get(withQuery(listUrl(list, "/items(" + Number(id) + ")"), params)).catch(function itemError(error) {
        if (error.status === 404) throw new Error("Không tìm thấy item " + Number(id) + " trong list " + list + " trên site " + site + ". Dùng SharePoint item Id, không dùng IntakeCode/TicketCode.");
        throw error;
      }).then(unwrap);
    }

    async function listInfo(list) {
      var meta = await get(withQuery(listUrl(list), {
        "$select": "Id,Title,BaseTemplate,ItemCount,EnableAttachments,RootFolder/ServerRelativeUrl",
        "$expand": "RootFolder",
      }));
      var fields = await collection(withQuery(listUrl(list, "/fields"), {
        "$select": "InternalName,TypeAsString,Hidden",
        "$top": PAGE_SIZE,
      }));
      return { metadata: unwrap(meta), fields: fields.rows, fieldsComplete: fields.complete };
    }

    return {
      site: site,
      listInfo: listInfo,
      item: item,
      items: items,
    };
  }

  async function readiness(client) {
    var checks = [];
    var lists = {};
    for (var i = 0; i < LISTS.length; i += 1) {
      var list = LISTS[i];
      try {
        lists[list] = await client.listInfo(list);
        checks.push({
          name: "List/library " + list,
          passed: true,
          expected: "tồn tại",
          actual: lists[list].metadata,
        });
      } catch (error) {
        lists[list] = { error: error.message };
        checks.push({ name: "List/library " + list, passed: false, expected: "tồn tại", actual: error.message });
      }
    }
    Object.keys(REQUIRED_FIELDS).forEach(function checkFields(list) {
      var info = lists[list];
      if (!info || info.error) return;
      var names = new Set(info.fields.map(function fieldName(field) { return lower(field.InternalName); }));
      var missing = REQUIRED_FIELDS[list].filter(function missingField(field) { return !names.has(lower(field)); });
      checks.push({
        name: "Schema " + list,
        passed: missing.length === 0 && info.fieldsComplete,
        expected: REQUIRED_FIELDS[list],
        actual: { missing: missing, fieldsComplete: info.fieldsComplete },
      });
    });
    return { lists: lists, checks: checks };
  }

  async function loadContext(client, options) {
    var intakeId = idOf(options.intakeId);
    if (!intakeId) throw new Error("Cần truyền intakeId là SharePoint item Id, ví dụ { intakeId: 123 }.");
    var intakeMessagesPage = await client.items(
      "TSS_IntakeMessages",
      SELECT.intakeMessage,
      "IntakeIdId eq " + intakeId,
      "IntakeId",
      "SequenceNo asc"
    );
    var intakeMessages = intakeMessagesPage.rows;
    var conversationId = text(options.conversationId || (intakeMessages[0] && intakeMessages[0].ConversationId));
    var conversationMessagesPage = conversationId
      ? await client.items("TSS_IntakeMessages", SELECT.intakeMessage, "ConversationId eq " + odataString(conversationId), "IntakeId", "SequenceNo asc")
      : { rows: intakeMessages, complete: true };
    var conversationMessages = conversationMessagesPage.rows;
    var intakeIds = unique([intakeId].concat(conversationMessages.map(function parentId(row) { return idOf(row.IntakeId); })));
    var intakes = [];
    for (var i = 0; i < intakeIds.length; i += 1) {
      intakes.push(await client.item("TSS_IntakeRequests", intakeIds[i], SELECT.intake, "ConfirmedTicketId,MatchedTicketId"));
    }
    var linkedTicketIds = unique(intakes.reduce(function links(ids, row) {
      return ids.concat([idOf(row.ConfirmedTicketId), idOf(row.MatchedTicketId)]);
    }, []));
    var ticketId = idOf(options.ticketId) || linkedTicketIds[0] || null;
    var ticket = ticketId ? await client.item("TSS_Tickets", ticketId, SELECT.ticket) : null;
    var threads = ticketId
      ? (await client.items("TSS_TicketCommunicationThreads", SELECT.thread, "TicketIdId eq " + ticketId, "TicketId", "Id asc")).rows
      : [];
    var ticketMessages = ticketId
      ? (await client.items("TSS_TicketCommunicationMessages", SELECT.ticketMessage, "TicketIdId eq " + ticketId, "TicketId,ThreadId", "Id asc")).rows
      : [];
    return {
      intakeId: intakeId,
      intake: intakes.find(function isCurrent(row) { return Number(row.Id) === intakeId; }) || null,
      intakes: intakes,
      intakeMessages: intakeMessages,
      conversationMessages: conversationMessages,
      conversationId: conversationId || null,
      ticketId: ticketId,
      ticket: ticket,
      threads: threads,
      ticketMessages: ticketMessages,
      incomplete: !intakeMessagesPage.complete || !conversationMessagesPage.complete,
    };
  }

  function snapshot(data) {
    var customerThreads = data.threads.filter(function customer(row) { return lower(row.Audience) === "customer"; });
    var primary = data.conversationMessages.filter(function isPrimary(row) { return row.IsPrimary === true || row.IsPrimary === 1; });
    var replies = data.conversationMessages.filter(function isReply(row) { return row.IsPrimary === false || row.IsPrimary === 0; });
    return {
      capturedAt: new Date().toISOString(),
      intakeId: data.intakeId,
      intakeIds: data.intakes.map(function id(row) { return row.Id; }),
      conversationId: data.conversationId,
      intakeMessageIds: data.conversationMessages.map(function id(row) { return row.Id; }),
      intakeMessageCount: data.conversationMessages.length,
      primaryCount: primary.length,
      replyCount: replies.length,
      ticketId: data.ticketId,
      ticketMessageIds: data.ticketMessages.map(function id(row) { return row.Id; }),
      ticketMessageCount: data.ticketMessages.length,
      customerThreadIds: customerThreads.map(function id(row) { return row.Id; }),
      ticket: data.ticket ? {
        Id: data.ticket.Id,
        TicketCode: data.ticket.TicketCode,
        Status: data.ticket.Status,
        Modified: data.ticket.Modified,
      } : null,
      customerThreads: customerThreads.map(function thread(row) {
        return {
          Id: row.Id,
          ThreadKey: row.ThreadKey,
          Audience: row.Audience,
          HasNewInbound: row.HasNewInbound,
          LastInboundAt: row.LastInboundAt,
          LastMessageAt: row.LastMessageAt,
        };
      }),
    };
  }

  async function captureEmptyFixUatBaseline(options) {
    options = options || {};
    var client = createClient(options);
    var data = await loadContext(client, options);
    var result = { type: "emptyfix-uat-baseline", siteUrl: client.site, snapshot: snapshot(data) };
    globalObject.console.log("Baseline EmptyFix UAT:", result);
    globalObject.console.table([result.snapshot]);
    return result;
  }

  function parseBaseline(value) {
    if (!value) return null;
    if (typeof value === "string") {
      try { value = JSON.parse(value); } catch (error) { throw new Error("baseline không phải JSON hợp lệ."); }
    }
    return value.snapshot || value;
  }

  function addCheck(checks, name, passed, expected, actual) {
    checks.push({ name: name, passed: Boolean(passed), expected: expected, actual: actual });
  }

  function duplicateValues(rows, fields) {
    var duplicates = [];
    fields.forEach(function field(fieldName) {
      var groups = new Map();
      rows.forEach(function row(item) {
        var value = text(item[fieldName]);
        if (!value) return;
        var key = lower(value);
        groups.set(key, (groups.get(key) || []).concat(item.Id));
      });
      groups.forEach(function group(ids, value) {
        if (ids.length > 1) duplicates.push({ field: fieldName, value: value, ids: ids });
      });
    });
    return duplicates;
  }

  function evaluateCase(caseName, data, baselineValue, options) {
    var checks = [];
    var unverified = [];
    var baseline = parseBaseline(baselineValue);
    var current = snapshot(data);
    var primary = data.conversationMessages.filter(function isPrimary(row) { return row.IsPrimary === true || row.IsPrimary === 1; });
    var replies = data.conversationMessages.filter(function isReply(row) { return row.IsPrimary === false || row.IsPrimary === 0; });
    var currentIntakeIds = data.intakes.map(function id(row) { return row.Id; });
    var customerThreads = data.threads.filter(function customer(row) { return lower(row.Audience) === "customer"; });
    var linkedTicketIds = unique(data.intakes.reduce(function links(ids, row) {
      return ids.concat([idOf(row.ConfirmedTicketId), idOf(row.MatchedTicketId)]);
    }, []));

    addCheck(checks, "Đọc đủ dữ liệu phân trang", !data.incomplete, true, !data.incomplete);
    addCheck(checks, "ConversationId tồn tại", Boolean(data.conversationId), "có giá trị", data.conversationId);

    if (caseName === "case1") {
      var strict = options.strict !== false;
      addCheck(checks, "Intake tồn tại", Boolean(data.intake), true, Boolean(data.intake));
      addCheck(checks, "Intake ở trạng thái New", lower(data.intake && data.intake.Status) === "new", "New", data.intake && data.intake.Status);
      addCheck(checks, "Có đúng một Intake trong conversation", currentIntakeIds.length === 1, 1, currentIntakeIds);
      addCheck(checks, "Có một message primary", strict ? primary.length === 1 : primary.length >= 1, strict ? 1 : ">= 1", primary.map(function id(row) { return row.Id; }));
      addCheck(checks, "Primary có SequenceNo = 1", primary.length > 0 && Number(primary[0].SequenceNo) === 1, 1, primary.map(function sequence(row) { return row.SequenceNo; }));
      addCheck(checks, "Chưa có Ticket link", linkedTicketIds.length === 0, 0, linkedTicketIds);
      addCheck(checks, "Chưa có reply trong Intake", strict ? replies.length === 0 : true, 0, replies.length);
    }

    if (["case2", "case3", "case4", "case5"].indexOf(caseName) >= 0 && !baseline) {
      addCheck(checks, "Có baseline trước khi gửi/resubmit", false, "baseline từ captureEmptyFixUatBaseline()", null);
      unverified.push("Không thể chứng minh delta trước/sau nếu thiếu baseline.");
    }

    if (caseName === "case2") {
      var newIntakeMessages2 = baseline ? addedRows(data.conversationMessages, baseline.intakeMessageIds) : [];
      addCheck(checks, "Vẫn chỉ có một Intake", currentIntakeIds.length === 1, 1, currentIntakeIds);
      addCheck(checks, "Không có Ticket link", linkedTicketIds.length === 0, 0, linkedTicketIds);
      if (baseline) {
        addCheck(checks, "TSS_IntakeMessages tăng đúng 1", current.intakeMessageCount - baseline.intakeMessageCount === 1, 1, current.intakeMessageCount - baseline.intakeMessageCount);
        addCheck(checks, "Không tạo Ticket Communication Message", current.ticketMessageCount === baseline.ticketMessageCount, baseline.ticketMessageCount, current.ticketMessageCount);
        addCheck(checks, "Không tạo Intake mới", sameSet(current.intakeIds, baseline.intakeIds), baseline.intakeIds, current.intakeIds);
        addCheck(checks, "Message mới là reply SequenceNo 2", newIntakeMessages2.length === 1 && (newIntakeMessages2[0].IsPrimary === false || newIntakeMessages2[0].IsPrimary === 0) && Number(newIntakeMessages2[0].SequenceNo) === 2, { count: 1, IsPrimary: false, SequenceNo: 2 }, newIntakeMessages2);
      }
    }

    if (caseName === "case3" || caseName === "case4") {
      var closed = lower(data.ticket && data.ticket.Status) === "closed";
      var expectedClosed = caseName === "case4";
      var newTicketMessages = baseline ? addedRows(data.ticketMessages, baseline.ticketMessageIds) : data.ticketMessages;
      var inboundNewMessages = newTicketMessages.filter(function inbound(row) { return lower(row.Direction) === "inbound"; });
      addCheck(checks, "Intake đã có Ticket link", linkedTicketIds.length === 1 && linkedTicketIds[0] === data.ticketId, data.ticketId, linkedTicketIds);
      addCheck(checks, "Ticket tồn tại", Boolean(data.ticket), true, Boolean(data.ticket));
      addCheck(checks, expectedClosed ? "Ticket đã Closed" : "Ticket chưa Closed", expectedClosed ? closed : !closed, expectedClosed ? "Closed" : "khác Closed", data.ticket && data.ticket.Status);
      addCheck(checks, "Có Customer thread", customerThreads.length >= 1, ">= 1", customerThreads.map(function id(row) { return row.Id; }));
      if (baseline) {
        addCheck(checks, "Không tạo Intake message mới", current.intakeMessageCount === baseline.intakeMessageCount, baseline.intakeMessageCount, current.intakeMessageCount);
        addCheck(checks, "Không tạo Intake mới", sameSet(current.intakeIds, baseline.intakeIds), baseline.intakeIds, current.intakeIds);
        addCheck(checks, "Tạo đúng 1 Ticket message mới", newTicketMessages.length === 1, 1, newTicketMessages.length);
        addCheck(checks, "TSS_Tickets không đổi", current.ticket && baseline.ticket && current.ticket.Status === baseline.ticket.Status && current.ticket.Modified === baseline.ticket.Modified, { Status: baseline.ticket && baseline.ticket.Status, Modified: baseline.ticket && baseline.ticket.Modified }, current.ticket && { Status: current.ticket.Status, Modified: current.ticket.Modified });
        if (expectedClosed) {
          var beforeThread = (baseline.customerThreads || []).find(function find(row) { return customerThreads.some(function same(currentRow) { return String(currentRow.Id) === String(row.Id); }); });
          var afterThread = beforeThread && customerThreads.find(function find(row) { return String(row.Id) === String(beforeThread.Id); });
          addCheck(checks, "HasNewInbound không đổi sau khi Ticket đóng", Boolean(beforeThread && afterThread && beforeThread.HasNewInbound === afterThread.HasNewInbound), beforeThread && beforeThread.HasNewInbound, afterThread && afterThread.HasNewInbound);
        } else {
          addCheck(checks, "HasNewInbound = true", customerThreads.some(function flagged(row) { return row.HasNewInbound === true || row.HasNewInbound === 1; }), true, customerThreads.map(function flag(row) { return row.HasNewInbound; }));
        }
      } else {
        addCheck(checks, "Có inbound Ticket message", inboundNewMessages.length >= 1, ">= 1", inboundNewMessages.length);
        unverified.push("Không có baseline nên không thể xác nhận message này được tạo bởi đúng lần gửi hiện tại.");
      }
      if (baseline) {
        addCheck(checks, "Message mới là Inbound", newTicketMessages.length === 1 && inboundNewMessages.length === 1, "Inbound", newTicketMessages);
        if (newTicketMessages.length === 1) {
          var message = newTicketMessages[0];
          addCheck(checks, "ArchiveStatus = Succeeded", lower(message.ArchiveStatus) === "succeeded", "Succeeded", message.ArchiveStatus);
          addCheck(checks, "DeliveryStatus = Received", lower(message.DeliveryStatus) === "received", "Received", message.DeliveryStatus);
          addCheck(checks, "Có OriginalEmlUrl", Boolean(valueUrl(message.OriginalEmlUrl)), "có URL", message.OriginalEmlUrl);
          addCheck(checks, "Có BodyContentUrl", Boolean(valueUrl(message.BodyContentUrl)), "có URL", message.BodyContentUrl);
        }
      }
    }

    if (caseName === "case5") {
      if (baseline) {
        addCheck(checks, "Không tạo Intake message khi resubmit", sameSet(current.intakeMessageIds, baseline.intakeMessageIds), baseline.intakeMessageIds, current.intakeMessageIds);
        addCheck(checks, "Không tạo Ticket message khi resubmit", sameSet(current.ticketMessageIds, baseline.ticketMessageIds), baseline.ticketMessageIds, current.ticketMessageIds);
        addCheck(checks, "Không tạo Intake mới khi resubmit", sameSet(current.intakeIds, baseline.intakeIds), baseline.intakeIds, current.intakeIds);
        addCheck(checks, "Ticket không đổi khi resubmit", !current.ticket || !baseline.ticket || (current.ticket.Status === baseline.ticket.Status && current.ticket.Modified === baseline.ticket.Modified), baseline.ticket, current.ticket);
      }
      addCheck(checks, "Không trùng InternetMessageId/IdempotencyKey trong Intake", duplicateValues(data.conversationMessages, ["InternetMessageId", "IdempotencyKey"]).length === 0, "không trùng", duplicateValues(data.conversationMessages, ["InternetMessageId", "IdempotencyKey"]));
      addCheck(checks, "Không trùng MessageKey/IdempotencyKey trong Ticket", duplicateValues(data.ticketMessages, ["MessageKey", "InternetMessageId", "IdempotencyKey"]).length === 0, "không trùng", duplicateValues(data.ticketMessages, ["MessageKey", "InternetMessageId", "IdempotencyKey"]));
    }

    return { current: current, baseline: baseline, checks: checks, unverified: unverified };
  }

  async function checkEmptyFixUat(options) {
    options = options || {};
    var client = createClient(options);
    var caseName = normaliseCase(options.case || options.testCase);
    var result;
    if (caseName === "readiness") {
      result = await readiness(client);
    } else {
      var data = await loadContext(client, options);
      result = evaluateCase(caseName, data, options.baseline, options);
    }
    var checks = result.checks || [];
    var failed = checks.filter(function failedCheck(check) { return !check.passed; });
    var report = {
      type: "emptyfix-uat-report",
      case: caseName,
      siteUrl: client.site,
      generatedAt: new Date().toISOString(),
      status: failed.length ? "FAIL" : ((result.unverified || []).length ? "PASS_WITH_WARNINGS" : "PASS"),
      passed: failed.length === 0,
      checks: checks,
      unverified: result.unverified || [],
      snapshot: result.current || null,
      baseline: result.baseline || null,
      note: "Đây là kiểm tra dữ liệu SharePoint read-only; phải xem run history để xác nhận Succeeded và loại trừ InvalidTemplate.",
    };
    globalObject.console.table(checks.map(function row(check) {
      return { status: check.passed ? "PASS" : "FAIL", check: check.name, expected: check.expected, actual: check.actual };
    }));
    globalObject.console.log(report.status, report);
    return report;
  }

  globalObject.captureEmptyFixUatBaseline = captureEmptyFixUatBaseline;
  globalObject.checkEmptyFixUat = checkEmptyFixUat;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = {
      createClient: createClient,
      evaluateCase: evaluateCase,
      snapshot: snapshot,
      normaliseCase: normaliseCase,
    };
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
