/*
 * Run from the SharePoint browser console after loading this file:
 *   migrateSlaWarningRecipientTargets({ apply: false }) // inspect only
 *   migrateSlaWarningRecipientTargets({ apply: true })  // create and backfill
 * The current SharePoint web is selected automatically.
 */
(function initSlaWarningRecipientMigration(globalObject) {
  "use strict";

  var SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  var LIST_TITLE = "TSS_SLAWarnings";
  var TARGET_FIELD = "RecipientTargets";
  var LEGACY_FIELD = "RecipientPermissionSets";
  var LEGACY_RECIPIENT_TARGET_CHOICES = ["Assignee", "TeamLead", "Leadership"];
  var NEW_RECIPIENT_TARGET = "TicketCreator";

  function defaultTargets(action) {
    if (action === "Leadership") return ["Assignee", "TeamLead", "Leadership"];
    if (action === "Warn") return ["Assignee"];
    return ["Assignee", "TeamLead"];
  }

  function values(value) {
    if (Array.isArray(value)) return value;
    if (value && Array.isArray(value.results)) return value.results;
    return [];
  }

  function recipientTargetChoices(field) {
    var choices = values(field && field.Choices);
    return choices.length ? choices.slice() : LEGACY_RECIPIENT_TARGET_CHOICES.slice();
  }

  function buildMigrationPlan(fields, items) {
    var targetField = fields.find(function find(field) { return field.InternalName === TARGET_FIELD; });
    var legacyField = fields.find(function find(field) { return field.InternalName === LEGACY_FIELD; });
    var recipientTargetsChoices = recipientTargetChoices(targetField);
    return {
      createRecipientTargets: !targetField,
      addTicketCreatorChoice: !!targetField && recipientTargetsChoices.indexOf(NEW_RECIPIENT_TARGET) < 0,
      recipientTargetsChoices: recipientTargetsChoices.indexOf(NEW_RECIPIENT_TARGET) >= 0
        ? recipientTargetsChoices
        : recipientTargetsChoices.concat(NEW_RECIPIENT_TARGET),
      makeLegacyOptional: !!legacyField && legacyField.Required === true,
      makeRecipientTargetsRequired: !targetField || targetField.Required !== true,
      updates: items.filter(function needsTargets(item) {
        return values(item.RecipientTargets).length === 0;
      }).map(function toUpdate(item) {
        return {
          id: Number(item.Id),
          action: item.ActionType,
          recipientTargets: defaultTargets(item.ActionType),
        };
      }),
    };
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
      return response.status === 204 ? undefined : response.json();
    }

    return {
      getFields: async function getFields() {
        var body = await request(listUrl("/fields?$select=InternalName,TypeAsString,Required,Choices"));
        return body.value || [];
      },
      getItems: async function getItems() {
        var body = await request(listUrl("/items?$select=Id,ActionType,RecipientTargets&$top=200"));
        return body.value || [];
      },
      addRecipientTargets: function addRecipientTargets() {
        var schemaXml = "<Field Type='MultiChoice' DisplayName='RecipientTargets' Name='RecipientTargets' StaticName='RecipientTargets' Required='FALSE'><CHOICES><CHOICE>Assignee</CHOICE><CHOICE>TeamLead</CHOICE><CHOICE>TicketCreator</CHOICE><CHOICE>Leadership</CHOICE></CHOICES></Field>";
        return request(listUrl("/fields/createfieldasxml"), {
          method: "POST",
          headers: { "Content-Type": "application/json;odata=verbose" },
          body: JSON.stringify({ parameters: { __metadata: { type: "SP.XmlSchemaFieldCreationInformation" }, SchemaXml: schemaXml, Options: 0 } }),
        });
      },
      updateRecipientTargetsChoices: function updateRecipientTargetsChoices(choices) {
        return request(listUrl("/fields/getByInternalNameOrTitle('" + TARGET_FIELD + "')"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json;odata=verbose",
            "IF-MATCH": "*",
            "X-HTTP-Method": "MERGE",
          },
          body: JSON.stringify({
            __metadata: { type: "SP.FieldMultiChoice" },
            Choices: { results: choices },
          }),
        });
      },
      setFieldRequired: function setFieldRequired(fieldName, required, metadataType) {
        return request(listUrl("/fields/getByInternalNameOrTitle('" + fieldName + "')"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json;odata=verbose",
            "IF-MATCH": "*",
            "X-HTTP-Method": "MERGE",
          },
          body: JSON.stringify({ __metadata: { type: metadataType }, Required: required }),
        });
      },
      updateItem: function updateItem(id, recipientTargets) {
        return request(listUrl("/items(" + Number(id) + ")"), {
          method: "POST",
          headers: {
            "Content-Type": "application/json;odata=nometadata",
            "IF-MATCH": "*",
            "X-HTTP-Method": "MERGE",
          },
          body: JSON.stringify({ RecipientTargets: { results: recipientTargets } }),
        });
      },
    };
  }

  async function migrateSlaWarningRecipientTargets(options) {
    options = options || {};
    var client = options.client || createBrowserClient(options);
    var fields = await client.getFields();
    var hasTargetField = fields.some(function has(field) { return field.InternalName === TARGET_FIELD; });
    var items = hasTargetField ? await client.getItems() : [];
    var plan = buildMigrationPlan(fields, items);
    if (!options.apply) return { applied: false, plan: plan };

    if (plan.createRecipientTargets) await client.addRecipientTargets();
    if (plan.makeLegacyOptional) await client.setFieldRequired(LEGACY_FIELD, false, "SP.FieldLookupMulti");
    if (plan.createRecipientTargets) {
      items = await client.getItems();
      plan = buildMigrationPlan(await client.getFields(), items);
    }
    if (plan.addTicketCreatorChoice) {
      await client.updateRecipientTargetsChoices(plan.recipientTargetsChoices);
    }
    for (var i = 0; i < plan.updates.length; i += 1) {
      await client.updateItem(plan.updates[i].id, plan.updates[i].recipientTargets);
    }
    if (plan.makeRecipientTargetsRequired) {
      await client.setFieldRequired(TARGET_FIELD, true, "SP.FieldMultiChoice");
    }
    return { applied: true, plan: plan };
  }

  var exported = {
    SITE_URL: SITE_URL,
    LIST_TITLE: LIST_TITLE,
    defaultTargets: defaultTargets,
    buildMigrationPlan: buildMigrationPlan,
    createBrowserClient: createBrowserClient,
    migrateSlaWarningRecipientTargets: migrateSlaWarningRecipientTargets,
  };
  globalObject.migrateSlaWarningRecipientTargets = migrateSlaWarningRecipientTargets;
  if (typeof module !== "undefined" && module.exports) module.exports = exported;
})(typeof globalThis !== "undefined" ? globalThis : window);
