/*
 * Paste this whole file into the browser console while signed in to SharePoint,
 * then run a dry-run first:
 *
 *   await checkDeleteIntakes({
 *     intakeCodes: ["INT-2026-197", "INT-2026-198"],
 *     expectedSourceMessageIds: {
 *       "INT-2026-197": "cd698c6842",
 *       "INT-2026-198": "49fb4c6842"
 *     }
 *   });
 *
 * After reviewing the returned plan, recycle the rows with:
 *
 *   await checkDeleteIntakes({
 *     intakeCodes: ["INT-2026-197", "INT-2026-198"],
 *     expectedSourceMessageIds: {
 *       "INT-2026-197": "cd698c6842",
 *       "INT-2026-198": "49fb4c6842"
 *     },
 *     apply: true,
 *     confirm: "RECYCLE_TSS_INTAKES"
 *   });
 *
 * The target site is intentionally hard-coded. This script never deletes a
 * linked Ticket, Customer, Project, or Device. It recycles child message/log
 * rows first, clears DuplicateOfIntake references, and recycles the Intake last.
 *
 * If the parent Intake was already recycled, audit its remaining references by ID:
 *   await checkIntakeReferences({ intakeIds: [197, 198] });
 */
(function initCheckDeleteIntake(globalObject) {
  "use strict";

  var SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  var APPLY_CONFIRMATION = "RECYCLE_TSS_INTAKES";
  var REFERENCE_CLEANUP_CONFIRMATION = "RECYCLE_TSS_INTAKE_REFERENCES";
  var LISTS = Object.freeze({
    intakes: "TSS_IntakeRequests",
    messages: "TSS_IntakeMessages",
    notificationLogs: "TSS_NotificationLogs",
    integrationLogs: "TSS_IntegrationLogs",
  });
  var KNOWN_INTAKE_LOOKUPS = new Set([
    LISTS.messages + "|IntakeId",
    LISTS.notificationLogs + "|IntakeId",
    LISTS.integrationLogs + "|IntakeId",
    LISTS.intakes + "|DuplicateOfIntake",
  ]);

  function escapeOData(value) {
    return String(value).replace(/'/g, "''");
  }

  function normalizeMessageId(value) {
    return String(value || "")
      .trim()
      .replace(/\\([<>@])/g, "$1")
      .replace(/^<|>$/g, "")
      .toLowerCase();
  }

  function sourceMessageIdMatches(actual, expected) {
    var actualNormalized = normalizeMessageId(actual);
    var expectedNormalized = normalizeMessageId(expected);
    if (!actualNormalized || !expectedNormalized) return false;
    if (expectedNormalized.indexOf("@") >= 0) return actualNormalized === expectedNormalized;
    return actualNormalized.split("@")[0].endsWith(expectedNormalized);
  }

  function createBrowserClient(options) {
    options = options || {};
    var fetchImpl = options.fetchImpl || globalObject.fetch;
    if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required.");

    function listUrl(listTitle, suffix) {
      var encodedTitle = encodeURIComponent(listTitle).replace(/'/g, "%27");
      return SITE_URL + "/_api/web/lists/getByTitle('" + encodedTitle + "')" + suffix;
    }

    async function digest() {
      var response = await fetchImpl(SITE_URL + "/_api/contextinfo", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json;odata=nometadata" },
      });
      if (!response.ok) throw new Error("Không lấy được SharePoint request digest.");
      var body = await response.json();
      return body.FormDigestValue || (body.d && body.d.GetContextWebInformation.FormDigestValue);
    }

    async function request(url, requestOptions) {
      requestOptions = requestOptions || {};
      var headers = Object.assign({ Accept: "application/json;odata=nometadata" }, requestOptions.headers || {});
      if ((requestOptions.method || "GET") !== "GET") headers["X-RequestDigest"] = await digest();
      var response = await fetchImpl(url, Object.assign({ credentials: "same-origin" }, requestOptions, { headers: headers }));
      if (!response.ok) {
        var error = new Error("SharePoint " + response.status + ": " + await response.text());
        error.status = response.status;
        throw error;
      }
      var text = await response.text();
      return text ? JSON.parse(text) : undefined;
    }

    async function getAll(url) {
      var items = [];
      var nextUrl = url;
      while (nextUrl) {
        var body = await request(nextUrl);
        items = items.concat((body && (body.value || (body.d && body.d.results))) || []);
        nextUrl = body && (body["@odata.nextLink"] || body["odata.nextLink"] || (body.d && body.d.__next)) || null;
      }
      return items;
    }

    return {
      siteUrl: SITE_URL,

      findIntakesByCodes: async function findIntakesByCodes(intakeCodes) {
        var filter = intakeCodes.map(function mapCode(code) {
          return "IntakeCode eq '" + escapeOData(code) + "'";
        }).join(" or ");
        var select = [
          "Id", "IntakeCode", "Title", "Subject", "SourceType", "SourceMessageId", "Status",
          "ConfirmedTicketIdId", "MatchedTicketIdId",
        ].join(",");
        return getAll(listUrl(LISTS.intakes,
          "/items?$select=" + encodeURIComponent(select)
          + "&$filter=" + encodeURIComponent("(" + filter + ")")
          + "&$top=100"));
      },

      discoverIntakeLookups: async function discoverIntakeLookups() {
        var intakeList = await request(listUrl(LISTS.intakes, "?$select=Id"));
        var intakeListId = String(intakeList && intakeList.Id || "").replace(/[{}]/g, "").toLowerCase();
        if (!intakeListId) throw new Error("Không xác định được ID của list " + LISTS.intakes + ".");

        var listRows = await getAll(
          SITE_URL + "/_api/web/lists?$select=Id,Title,Hidden,BaseTemplate&$filter=Hidden%20eq%20false&$top=500",
        );
        var applicationLists = listRows.filter(function isApplicationList(list) {
          return /^TSS_/i.test(String(list.Title || ""));
        });
        var references = [];

        for (var i = 0; i < applicationLists.length; i += 1) {
          var list = applicationLists[i];
          var fields = await getAll(listUrl(String(list.Title),
            "/fields?$select=InternalName,Title,TypeAsString,LookupList,Hidden"
            + "&$filter=" + encodeURIComponent("TypeAsString eq 'Lookup' and Hidden eq false")
            + "&$top=500"));
          for (var f = 0; f < fields.length; f += 1) {
            var field = fields[f];
            var lookupListId = String(field.LookupList || "").replace(/[{}]/g, "").toLowerCase();
            if (lookupListId !== intakeListId) continue;
            references.push({
              list: String(list.Title),
              field: String(field.InternalName),
              label: String(field.Title || field.InternalName),
            });
          }
        }
        return references;
      },

      findIdsByLookup: async function findIdsByLookup(listTitle, field, intakeId) {
        var filter = encodeURIComponent(field + " eq " + Number(intakeId));
        var rows = await getAll(listUrl(listTitle, "/items?$select=Id&$filter=" + filter + "&$top=500"));
        return rows.map(function pickId(row) { return Number(row.Id); }).filter(function validId(id) {
          return Number.isSafeInteger(id) && id > 0;
        });
      },

      clearLookup: function clearLookup(listTitle, itemId, fieldName) {
        var payload = {};
        payload[fieldName + "Id"] = null;
        return request(listUrl(listTitle, "/items(" + Number(itemId) + ")"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json;odata=nometadata",
            "IF-MATCH": "*",
            "X-HTTP-Method": "MERGE",
          },
          body: JSON.stringify(payload),
        });
      },

      recycleItem: function recycleItem(listTitle, itemId) {
        return request(listUrl(listTitle, "/items(" + Number(itemId) + ")/recycle()"), {
          method: "POST",
        });
      },
    };
  }

  function validateCodes(input) {
    if (!Array.isArray(input) || input.length === 0) {
      throw new Error("Thiếu options.intakeCodes, ví dụ: [\"INT-2026-197\", \"INT-2026-198\"].");
    }
    var codes = input.map(function normalize(code) { return String(code || "").trim(); }).filter(Boolean);
    if (codes.length !== input.length) throw new Error("intakeCodes không được chứa giá trị rỗng.");
    if (new Set(codes).size !== codes.length) throw new Error("intakeCodes không được trùng nhau.");
    return codes;
  }

  function validateIntakeIds(input) {
    if (!Array.isArray(input) || input.length === 0) {
      throw new Error("Thiếu options.intakeIds, ví dụ: [197, 198].");
    }
    var ids = input.map(Number);
    if (ids.some(function invalid(id) { return !Number.isSafeInteger(id) || id <= 0; })) {
      throw new Error("intakeIds chỉ được chứa số nguyên dương.");
    }
    if (new Set(ids).size !== ids.length) throw new Error("intakeIds không được trùng nhau.");
    return ids;
  }

  function validateFoundIntakes(codes, rows) {
    return codes.map(function resolve(code) {
      var matches = rows.filter(function match(row) { return String(row.IntakeCode || "").trim() === code; });
      if (matches.length === 0) throw new Error("Không tìm thấy IntakeCode \"" + code + "\".");
      if (matches.length > 1) throw new Error("IntakeCode \"" + code + "\" không duy nhất; dừng để tránh xóa nhầm.");
      return matches[0];
    });
  }

  function validateSourceMessageId(item, expectedSourceMessageIds) {
    var expected = expectedSourceMessageIds && expectedSourceMessageIds[item.IntakeCode];
    if (!expected) return;
    if (!sourceMessageIdMatches(item.SourceMessageId, expected)) {
      throw new Error(
        "SourceMessageId không khớp cho " + item.IntakeCode
        + ". Kỳ vọng kết thúc bằng \"" + expected + "\", thực tế \"" + (item.SourceMessageId || "") + "\".",
      );
    }
  }

  function validateNoTicketLink(item) {
    var confirmedTicketId = Number(item.ConfirmedTicketIdId || 0);
    var matchedTicketId = Number(item.MatchedTicketIdId || 0);
    if (confirmedTicketId > 0 || matchedTicketId > 0) {
      throw new Error(
        "Intake " + item.IntakeCode + " đang liên kết Ticket"
        + " (ConfirmedTicketId=" + (confirmedTicketId || "N/A")
        + ", MatchedTicketId=" + (matchedTicketId || "N/A") + "); dừng xóa.",
      );
    }
  }

  async function findOptionalMessageIds(client, intakeId, unavailableLists) {
    try {
      return await client.findIdsByLookup(LISTS.messages, "IntakeIdId", intakeId);
    } catch (error) {
      if (Number(error && error.status) === 404) {
        if (unavailableLists.indexOf(LISTS.messages) < 0) unavailableLists.push(LISTS.messages);
        return [];
      }
      throw error;
    }
  }

  async function checkDeleteIntakes(options) {
    options = options || {};
    var codes = validateCodes(options.intakeCodes);
    if (options.apply === true && options.confirm !== APPLY_CONFIRMATION) {
      throw new Error("Muốn recycle dữ liệu phải truyền confirm: \"" + APPLY_CONFIRMATION + "\".");
    }

    var client = options.client || createBrowserClient(options);
    var rows = await client.findIntakesByCodes(codes);
    var intakes = validateFoundIntakes(codes, rows);
    var discoveredLookups = await client.discoverIntakeLookups();
    var unknownLookups = discoveredLookups.filter(function isUnknown(reference) {
      return !KNOWN_INTAKE_LOOKUPS.has(reference.list + "|" + reference.field);
    });
    var unavailableLists = [];
    var plan = [];

    for (var i = 0; i < intakes.length; i += 1) {
      var item = intakes[i];
      validateSourceMessageId(item, options.expectedSourceMessageIds);
      validateNoTicketLink(item);

      var messageIds = await findOptionalMessageIds(client, item.Id, unavailableLists);
      var notificationLogIds = await client.findIdsByLookup(LISTS.notificationLogs, "IntakeIdId", item.Id);
      var integrationLogIds = await client.findIdsByLookup(LISTS.integrationLogs, "IntakeIdId", item.Id);
      var duplicateReferenceIds = await client.findIdsByLookup(LISTS.intakes, "DuplicateOfIntakeId", item.Id);
      var unknownReferences = [];
      for (var u = 0; u < unknownLookups.length; u += 1) {
        var lookup = unknownLookups[u];
        var unknownIds = await client.findIdsByLookup(lookup.list, lookup.field + "Id", item.Id);
        if (unknownIds.length > 0) {
          unknownReferences.push({
            list: lookup.list,
            field: lookup.field,
            label: lookup.label,
            itemIds: unknownIds,
          });
        }
      }
      plan.push({
        intakeId: Number(item.Id),
        intakeCode: item.IntakeCode,
        sourceMessageId: item.SourceMessageId || "",
        status: item.Status || "",
        messageIds: messageIds,
        notificationLogIds: notificationLogIds,
        integrationLogIds: integrationLogIds,
        duplicateReferenceIds: duplicateReferenceIds,
        unknownReferences: unknownReferences,
      });
    }

    console.log("[TSS_INTAKE_RECYCLE_PLAN] Site:", SITE_URL);
    console.table(plan);
    if (unavailableLists.length) {
      console.warn("Không tồn tại list tùy chọn trên site; đã bỏ qua:", unavailableLists.join(", "));
    }

    if (options.apply !== true) {
      console.log("Dry-run hoàn tất, chưa có dữ liệu nào bị thay đổi.");
      return {
        siteUrl: SITE_URL,
        applied: false,
        plan: plan,
        discoveredLookups: discoveredLookups,
        unavailableLists: unavailableLists,
      };
    }

    var blockingReferences = [];
    for (var b = 0; b < plan.length; b += 1) {
      for (var r = 0; r < plan[b].unknownReferences.length; r += 1) {
        var blocking = plan[b].unknownReferences[r];
        blockingReferences.push(
          plan[b].intakeCode + " -> " + blocking.list + "." + blocking.field
          + " [" + blocking.itemIds.join(", ") + "]",
        );
      }
    }
    if (blockingReferences.length > 0) {
      throw new Error(
        "Phát hiện Lookup chưa được phân loại; không recycle Intake: " + blockingReferences.join("; "),
      );
    }

    for (var p = 0; p < plan.length; p += 1) {
      var operation = plan[p];
      for (var m = 0; m < operation.messageIds.length; m += 1) {
        await client.recycleItem(LISTS.messages, operation.messageIds[m]);
      }
      for (var n = 0; n < operation.notificationLogIds.length; n += 1) {
        await client.recycleItem(LISTS.notificationLogs, operation.notificationLogIds[n]);
      }
      for (var g = 0; g < operation.integrationLogIds.length; g += 1) {
        await client.recycleItem(LISTS.integrationLogs, operation.integrationLogIds[g]);
      }
      for (var d = 0; d < operation.duplicateReferenceIds.length; d += 1) {
        await client.clearLookup(LISTS.intakes, operation.duplicateReferenceIds[d], "DuplicateOfIntake");
      }
      await client.recycleItem(LISTS.intakes, operation.intakeId);
    }

    console.log("Đã recycle thành công " + plan.length + " Intake và các bản ghi con liên quan.");
    return {
      siteUrl: SITE_URL,
      applied: true,
      plan: plan,
      discoveredLookups: discoveredLookups,
      unavailableLists: unavailableLists,
    };
  }

  async function checkIntakeReferences(options) {
    options = options || {};
    var intakeIds = validateIntakeIds(options.intakeIds);
    if (options.apply === true && options.confirm !== REFERENCE_CLEANUP_CONFIRMATION) {
      throw new Error(
        "Muốn recycle dữ liệu liên quan phải truyền confirm: \""
        + REFERENCE_CLEANUP_CONFIRMATION + "\".",
      );
    }

    var client = options.client || createBrowserClient(options);
    var discoveredLookups = await client.discoverIntakeLookups();
    var plan = [];

    for (var i = 0; i < intakeIds.length; i += 1) {
      var intakeId = intakeIds[i];
      var references = [];
      for (var r = 0; r < discoveredLookups.length; r += 1) {
        var lookup = discoveredLookups[r];
        var itemIds = await client.findIdsByLookup(lookup.list, lookup.field + "Id", intakeId);
        if (itemIds.length > 0) {
          references.push({
            list: lookup.list,
            field: lookup.field,
            label: lookup.label,
            itemIds: itemIds,
          });
        }
      }
      plan.push({ intakeId: intakeId, references: references });
    }

    console.log("[TSS_INTAKE_REFERENCE_AUDIT] Site:", SITE_URL);
    console.log(JSON.stringify(plan, null, 2));
    if (options.apply !== true) {
      console.log("Dry-run hoàn tất, chưa có dữ liệu liên quan nào bị thay đổi.");
      return { siteUrl: SITE_URL, applied: false, plan: plan, discoveredLookups: discoveredLookups };
    }

    var unknownReferences = [];
    for (var p = 0; p < plan.length; p += 1) {
      for (var x = 0; x < plan[p].references.length; x += 1) {
        var reference = plan[p].references[x];
        if (!KNOWN_INTAKE_LOOKUPS.has(reference.list + "|" + reference.field)) {
          unknownReferences.push(
            "IntakeId " + plan[p].intakeId + " -> " + reference.list + "." + reference.field
            + " [" + reference.itemIds.join(", ") + "]",
          );
        }
      }
    }
    if (unknownReferences.length > 0) {
      throw new Error(
        "Phát hiện Lookup chưa được phân loại; không cleanup dữ liệu liên quan: "
        + unknownReferences.join("; "),
      );
    }

    for (var a = 0; a < plan.length; a += 1) {
      for (var q = 0; q < plan[a].references.length; q += 1) {
        var knownReference = plan[a].references[q];
        for (var k = 0; k < knownReference.itemIds.length; k += 1) {
          if (knownReference.list === LISTS.intakes && knownReference.field === "DuplicateOfIntake") {
            await client.clearLookup(LISTS.intakes, knownReference.itemIds[k], "DuplicateOfIntake");
          } else {
            await client.recycleItem(knownReference.list, knownReference.itemIds[k]);
          }
        }
      }
    }

    console.log("Đã cleanup các bản ghi liên quan cho " + plan.length + " Intake ID.");
    return { siteUrl: SITE_URL, applied: true, plan: plan, discoveredLookups: discoveredLookups };
  }

  var exported = {
    SITE_URL: SITE_URL,
    APPLY_CONFIRMATION: APPLY_CONFIRMATION,
    REFERENCE_CLEANUP_CONFIRMATION: REFERENCE_CLEANUP_CONFIRMATION,
    LISTS: LISTS,
    createBrowserClient: createBrowserClient,
    checkDeleteIntakes: checkDeleteIntakes,
    checkIntakeReferences: checkIntakeReferences,
  };
  globalObject.checkDeleteIntakes = checkDeleteIntakes;
  globalObject.checkIntakeReferences = checkIntakeReferences;
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
})(typeof globalThis !== "undefined" ? globalThis : window);
