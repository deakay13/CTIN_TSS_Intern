/*
 * SharePoint schema migration for Project-scoped POs and PO/Device links.
 * Browser console usage:
 *   1. Paste this whole file into DevTools Console on the target SharePoint site.
 *   migrateProjectPoDeviceSchema({ apply: false })
 *   migrateProjectPoDeviceSchema({ apply: true })
 * The default is always read-only.
 */
(function initProjectPoDeviceSchemaMigration(globalObject) {
  "use strict";

  var PROJECTS_LIST = "TSS_Projects";
  var DEVICES_LIST = "TSS_Devices";
  var PROJECT_POS_LIST = "TSS_ProjectPOs";
  var PROJECT_PO_DEVICES_LIST = "TSS_ProjectPODevices";
  var ALLOWED_SITE_PATHS = ["/sites/ho-tro-ky-thuat", "/sites/testsite"];

  var PROJECT_PO_FIELDS = [
    { internalName: "POCode", type: "Text", required: true, indexed: true, unique: false },
    { internalName: "ProjectId", type: "Lookup", required: true, lookupList: PROJECTS_LIST, lookupField: "ProjectCode" },
    { internalName: "ProjectPOKey", type: "Text", required: true, indexed: true, unique: true },
    { internalName: "ServiceStartDate", type: "DateTime", required: false },
    { internalName: "ServiceEndDate", type: "DateTime", required: false },
    { internalName: "Status", type: "Text", required: true, indexed: true },
  ];

  var PROJECT_PO_DEVICE_FIELDS = [
    { internalName: "Title", type: "Text", required: false, builtIn: true },
    // The support-period upgrade backfills and finalizes ProjectId separately.
    { internalName: "ProjectId", type: "Lookup", required: false, indexed: true, lookupList: PROJECTS_LIST, lookupField: "ProjectCode" },
    { internalName: "SupportStartAt", type: "DateTime", required: false },
    { internalName: "SupportEndAt", type: "DateTime", required: false },
    { internalName: "ProjectPOId", type: "Lookup", required: false, lookupList: PROJECT_POS_LIST, lookupField: "POCode" },
    { internalName: "DeviceId", type: "Lookup", required: true, indexed: true, lookupList: DEVICES_LIST, lookupField: "DeviceCode" },
    { internalName: "ProjectPODeviceKey", type: "Text", required: true, indexed: true, unique: true },
    { internalName: "IsActive", type: "Boolean", required: true, defaultValue: "1" },
  ];

  function typeMatches(actual, expected) {
    return String(actual || "").toLowerCase() === String(expected || "").toLowerCase();
  }

  function fieldByName(fields, internalName) {
    return (fields || []).find(function find(field) { return field.InternalName === internalName; });
  }

  function lookupMultiPayload(values) {
    return (values || []).map(function number(value) { return Number(value); });
  }

  function isStagedProjectPoField(definition) {
    return definition.internalName === "ProjectId" || definition.internalName === "ProjectPOKey";
  }

  function ensureFields(operations, list, actualFields, expectedFields, listWillBeCreated) {
    expectedFields.forEach(function inspect(expected) {
      var actual = fieldByName(actualFields, expected.internalName);
      if (!actual) {
        if (expected.builtIn) {
          operations.push(Object.assign({ action: "ensureFieldSettings", list: list }, expected));
          return;
        }
        var createDefinition = isStagedProjectPoField(expected)
          ? Object.assign({}, expected, { required: false, unique: false })
          : expected;
        operations.push(Object.assign({ action: "ensureField", list: list }, createDefinition));
        return;
      }
      if (!typeMatches(actual.TypeAsString, expected.type)) {
        throw new Error(list + "." + expected.internalName + " has incompatible type " + actual.TypeAsString + "; expected " + expected.type + ".");
      }
      if (expected.lookupList && actual.LookupListTitle && actual.LookupListTitle !== expected.lookupList) {
        throw new Error(list + "." + expected.internalName + " targets " + actual.LookupListTitle + "; expected " + expected.lookupList + ".");
      }
      if (isStagedProjectPoField(expected)) return;
      var needsSettings = actual.Required !== expected.required
        || (expected.indexed !== undefined && !!actual.Indexed !== expected.indexed)
        || (expected.unique !== undefined && !!actual.EnforceUniqueValues !== expected.unique);
      if (needsSettings && !listWillBeCreated) {
        operations.push(Object.assign({ action: "ensureFieldSettings", list: list }, expected));
      }
    });
  }

  function buildProjectPoDeviceSchemaPlan(fieldsByList) {
    fieldsByList = fieldsByList || {};
    var operations = [];
    var junctionMissing = !Array.isArray(fieldsByList[PROJECT_PO_DEVICES_LIST]);
    if (junctionMissing) operations.push({ action: "ensureList", list: PROJECT_PO_DEVICES_LIST });
    ensureFields(operations, PROJECT_POS_LIST, fieldsByList[PROJECT_POS_LIST] || [], PROJECT_PO_FIELDS, false);
    ensureFields(operations, PROJECT_PO_DEVICES_LIST, fieldsByList[PROJECT_PO_DEVICES_LIST] || [], PROJECT_PO_DEVICE_FIELDS, junctionMissing);
    var projectPoFields = fieldsByList[PROJECT_POS_LIST] || [];
    var stagedFinalizers = PROJECT_PO_FIELDS.filter(isStagedProjectPoField).filter(function needsFinalization(expected) {
      var actual = fieldByName(projectPoFields, expected.internalName);
      return !actual
        || actual.Required !== expected.required
        || (expected.indexed !== undefined && !!actual.Indexed !== expected.indexed)
        || (expected.unique !== undefined && !!actual.EnforceUniqueValues !== expected.unique);
    }).map(function finalize(expected) {
      return Object.assign({ action: "ensureFieldSettings", list: PROJECT_POS_LIST }, expected);
    });
    if (stagedFinalizers.length) {
      operations.push({ action: "backfillProjectPos", list: PROJECT_POS_LIST });
      Array.prototype.push.apply(operations, stagedFinalizers);
    }
    return operations;
  }

  function toSchemaField(definition) {
    return {
      InternalName: definition.internalName,
      TypeAsString: definition.type,
      Required: definition.required,
      Indexed: !!definition.indexed,
      EnforceUniqueValues: !!definition.unique,
      LookupListTitle: definition.lookupList,
    };
  }

  function expectedSchema() {
    return {
      TSS_ProjectPOs: PROJECT_PO_FIELDS.map(toSchemaField),
      TSS_ProjectPODevices: PROJECT_PO_DEVICE_FIELDS.map(toSchemaField),
    };
  }

  function createBrowserClient(options) {
    options = options || {};
    var pageContext = globalObject._spPageContextInfo;
    var browserLocation = globalObject.location;
    var siteUrl = options.siteUrl || (pageContext && pageContext.webAbsoluteUrl);
    var fetchImpl = options.fetchImpl || globalObject.fetch;
    if (!siteUrl && browserLocation && browserLocation.origin && browserLocation.pathname) {
      var currentPath = browserLocation.pathname.toLowerCase();
      var allowedPath = ALLOWED_SITE_PATHS.find(function find(path) {
        return currentPath === path || currentPath.indexOf(path + "/") === 0;
      });
      if (allowedPath) siteUrl = browserLocation.origin + allowedPath;
    }
    if (!siteUrl) throw new Error("Open an allowed SharePoint site before running this script.");
    if (typeof fetchImpl !== "function") throw new Error("A fetch implementation is required.");

    var sitePath = new URL(siteUrl).pathname.replace(/\/$/, "").toLowerCase();
    if (ALLOWED_SITE_PATHS.indexOf(sitePath) < 0) {
      throw new Error("Wrong SharePoint site: " + siteUrl + ". Allowed sites: " + ALLOWED_SITE_PATHS.join(", ") + ".");
    }

    function escapeListTitle(value) {
      return encodeURIComponent(value).replace(/'/g, "%27");
    }

    function listUrl(listTitle, suffix) {
      return siteUrl + "/_api/web/lists/getByTitle('" + escapeListTitle(listTitle) + "')" + suffix;
    }

    async function digest() {
      var response = await fetchImpl(siteUrl + "/_api/contextinfo", {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json;odata=nometadata" },
      });
      if (!response.ok) throw new Error("Cannot obtain SharePoint request digest: " + response.status + ".");
      var body = await response.json();
      return body.FormDigestValue || (body.d && body.d.GetContextWebInformation.FormDigestValue);
    }

    async function request(url, requestOptions) {
      requestOptions = requestOptions || {};
      var method = requestOptions.method || "GET";
      var headers = Object.assign({ Accept: "application/json;odata=nometadata" }, requestOptions.headers || {});
      if (method !== "GET") headers["X-RequestDigest"] = await digest();
      var response = await fetchImpl(url, Object.assign({ credentials: "same-origin" }, requestOptions, { headers: headers }));
      if (!response.ok) {
        var detail = await response.text();
        var error = new Error("SharePoint " + response.status + ": " + detail);
        error.status = response.status;
        throw error;
      }
      return response.status === 204 ? undefined : response.json();
    }

    async function requestAll(url) {
      var values = [];
      var nextUrl = url;
      while (nextUrl) {
        var body = await request(nextUrl);
        values = values.concat(body.value || []);
        nextUrl = body["@odata.nextLink"] || body["odata.nextLink"] || null;
      }
      return values;
    }

    async function getFields(listTitle) {
      var body = await request(listUrl(listTitle, "/fields?$select=InternalName,TypeAsString,Required,Indexed,EnforceUniqueValues"));
      return body.value || [];
    }

    async function getAvailableListTitles() {
      var body = await request(siteUrl + "/_api/web/lists?$select=Title&$top=500");
      return new Set((body.value || []).map(function title(list) { return list.Title; }));
    }

    function fieldSchemaXml(definition, lookupListId) {
      var attributes = [
        "Type='" + definition.type + "'",
        "DisplayName='" + definition.internalName + "'",
        "Name='" + definition.internalName + "'",
        "StaticName='" + definition.internalName + "'",
        "Required='" + (definition.required ? "TRUE" : "FALSE") + "'",
      ];
      if (definition.indexed) attributes.push("Indexed='TRUE'");
      if (definition.unique) attributes.push("EnforceUniqueValues='TRUE'");
      if (definition.type === "Lookup") {
        attributes.push("List='{" + lookupListId + "}'");
        attributes.push("ShowField='" + definition.lookupField + "'");
      }
      if (definition.type === "DateTime") attributes.push("Format='DateOnly'");
      if (definition.type === "Boolean" && definition.defaultValue !== undefined) {
        return "<Field " + attributes.join(" ") + "><Default>" + definition.defaultValue + "</Default></Field>";
      }
      if (definition.type === "Choice") {
        return "<Field " + attributes.join(" ") + "><CHOICES>" + definition.choices.map(function choice(value) {
          return "<CHOICE>" + value + "</CHOICE>";
        }).join("") + "</CHOICES></Field>";
      }
      return "<Field " + attributes.join(" ") + " />";
    }

    async function ensureField(operation) {
      var lookupListId;
      if (operation.lookupList) {
        var lookupList = await request(listUrl(operation.lookupList, "?$select=Id"));
        lookupListId = lookupList.Id;
      }
      return request(listUrl(operation.list, "/fields/createfieldasxml"), {
        method: "POST",
        headers: { "Content-Type": "application/json;odata=verbose" },
        body: JSON.stringify({
          parameters: {
            __metadata: { type: "SP.XmlSchemaFieldCreationInformation" },
            SchemaXml: fieldSchemaXml(operation, lookupListId),
            Options: 0,
          },
        }),
      });
    }

    async function backfillProjectPos() {
      var pos = await requestAll(listUrl(PROJECT_POS_LIST, "/items?$select=Id,Title,POCode,Status,ProjectIdId,ProjectPOKey,ServiceStartDate,ServiceEndDate&$top=500"));
      var projects = await requestAll(listUrl(PROJECTS_LIST, "/items?$select=Id,ProjectCode,ServiceStartDate,ServiceEndDate,POId/Id&$expand=POId&$top=500"));
      var projectsByPoId = new Map();
      projects.forEach(function indexProject(project) {
        (project.POId || []).forEach(function indexPo(po) {
          var linkedProjects = projectsByPoId.get(Number(po.Id)) || [];
          linkedProjects.push(project);
          projectsByPoId.set(Number(po.Id), linkedProjects);
        });
      });

      var poByKey = new Map();
      pos.forEach(function indexPoKey(po) {
        if (po.ProjectPOKey) {
          var existing = poByKey.get(String(po.ProjectPOKey));
          if (existing && Number(existing.Id) !== Number(po.Id)) throw new Error("Duplicate ProjectPOKey: " + po.ProjectPOKey + ".");
          poByKey.set(String(po.ProjectPOKey), po);
        }
      });

      pos.forEach(function validatePo(po) {
        var linkedProjects = projectsByPoId.get(Number(po.Id)) || [];
        if (!String(po.POCode || "").trim()) throw new Error("PO item " + po.Id + " has an empty POCode.");
        if (linkedProjects.length === 0 && !po.ProjectIdId && !po.ProjectPOKey) {
          throw new Error("PO item " + po.Id + " (" + po.POCode + ") is not linked to any Project.");
        }
        if (po.ProjectIdId && linkedProjects.length && !linkedProjects.some(function same(project) { return Number(project.Id) === Number(po.ProjectIdId); })) {
          throw new Error("PO item " + po.Id + " points to a Project that does not reference it.");
        }
      });

      var summaries = [];
      for (var poIndex = 0; poIndex < pos.length; poIndex += 1) {
        var sourcePo = pos[poIndex];
        var linkedProjects = (projectsByPoId.get(Number(sourcePo.Id)) || []).slice().sort(function byId(left, right) {
          return Number(left.Id) - Number(right.Id);
        });
        if (!linkedProjects.length) continue;

        var preferredProjectId = sourcePo.ProjectIdId ? Number(sourcePo.ProjectIdId) : Number(linkedProjects[0].Id);
        for (var projectIndex = 0; projectIndex < linkedProjects.length; projectIndex += 1) {
          var project = linkedProjects[projectIndex];
          var projectId = Number(project.Id);
          var projectPoKey = projectId + "|" + String(sourcePo.POCode).trim().toLocaleLowerCase();
          var targetPo = poByKey.get(projectPoKey);

          if (!targetPo && projectId === preferredProjectId) {
            targetPo = sourcePo;
            await request(listUrl(PROJECT_POS_LIST, "/items(" + Number(targetPo.Id) + ")"), {
              method: "POST",
              headers: { "Content-Type": "application/json;odata=nometadata", "IF-MATCH": "*", "X-HTTP-Method": "MERGE" },
              body: JSON.stringify({
                ProjectIdId: projectId,
                ProjectPOKey: projectPoKey,
                ServiceStartDate: sourcePo.ServiceStartDate || project.ServiceStartDate || null,
                ServiceEndDate: sourcePo.ServiceEndDate || project.ServiceEndDate || null,
              }),
            });
            targetPo.ProjectIdId = projectId;
            targetPo.ProjectPOKey = projectPoKey;
            poByKey.set(projectPoKey, targetPo);
          } else if (!targetPo) {
            targetPo = await request(listUrl(PROJECT_POS_LIST, "/items"), {
              method: "POST",
              headers: { "Content-Type": "application/json;odata=nometadata" },
              body: JSON.stringify({
                Title: sourcePo.Title || sourcePo.POCode,
                POCode: sourcePo.POCode,
                Status: sourcePo.Status || "Active",
                ProjectIdId: projectId,
                ProjectPOKey: projectPoKey,
                ServiceStartDate: sourcePo.ServiceStartDate || project.ServiceStartDate || null,
                ServiceEndDate: sourcePo.ServiceEndDate || project.ServiceEndDate || null,
              }),
            });
            poByKey.set(projectPoKey, targetPo);
          }

          var currentPoIds = (project.POId || []).map(function id(po) { return Number(po.Id); });
          var targetPoId = Number(targetPo.Id);
          if (currentPoIds.indexOf(targetPoId) < 0 || (Number(sourcePo.Id) !== targetPoId && currentPoIds.indexOf(Number(sourcePo.Id)) >= 0)) {
            var replacementIds = currentPoIds.map(function replace(id) { return id === Number(sourcePo.Id) ? targetPoId : id; });
            replacementIds = replacementIds.filter(function unique(id, index, values) { return values.indexOf(id) === index; });
            await request(listUrl(PROJECTS_LIST, "/items(" + projectId + ")"), {
              method: "POST",
              headers: { "Content-Type": "application/json;odata=nometadata", "IF-MATCH": "*", "X-HTTP-Method": "MERGE" },
              body: JSON.stringify({ POIdId: lookupMultiPayload(replacementIds) }),
            });
            project.POId = replacementIds.map(function asLookup(id) { return { Id: id }; });
          }
          summaries.push({ poCode: sourcePo.POCode, projectCode: project.ProjectCode, projectPOKey: projectPoKey, poItemId: targetPoId });
        }
      }
      console.log("Normalized " + summaries.length + " Project/PO relation(s).", summaries);
    }

    return {
      getSchema: async function getSchema() {
        var availableLists = await getAvailableListTitles();
        var results = await Promise.all([
          availableLists.has(PROJECT_POS_LIST) ? getFields(PROJECT_POS_LIST) : Promise.resolve(undefined),
          availableLists.has(PROJECT_PO_DEVICES_LIST) ? getFields(PROJECT_PO_DEVICES_LIST) : Promise.resolve(undefined),
        ]);
        var schema = {};
        schema[PROJECT_POS_LIST] = results[0];
        schema[PROJECT_PO_DEVICES_LIST] = results[1];
        return schema;
      },
      applyOperation: async function applyOperation(operation) {
        if (operation.action === "ensureList") {
          await request(siteUrl + "/_api/web/lists", {
            method: "POST",
            headers: { "Content-Type": "application/json;odata=verbose" },
            body: JSON.stringify({
              __metadata: { type: "SP.List" },
              Title: operation.list,
              BaseTemplate: 100,
              ContentTypesEnabled: true,
            }),
          });
          return;
        }
        if (operation.action === "ensureField") {
          await ensureField(operation);
          return;
        }
        if (operation.action === "backfillProjectPos") {
          await backfillProjectPos();
          return;
        }
        if (operation.action === "ensureFieldSettings") {
          var settings = { Required: operation.required };
          if (operation.indexed !== undefined) settings.Indexed = operation.indexed;
          if (operation.unique !== undefined) settings.EnforceUniqueValues = operation.unique;
          await request(listUrl(operation.list, "/fields/getByInternalNameOrTitle('" + operation.internalName + "')"), {
            method: "POST",
            headers: {
              "Content-Type": "application/json;odata=nometadata",
              "IF-MATCH": "*",
              "X-HTTP-Method": "MERGE",
            },
            body: JSON.stringify(settings),
          });
          return;
        }
        throw new Error("Unsupported migration operation: " + operation.action + ".");
      },
    };
  }

  async function migrateProjectPoDeviceSchema(options) {
    options = options || {};
    var client = options.client || createBrowserClient(options);
    if (typeof client.getSchema !== "function") throw new Error("A schema client with getSchema() is required.");
    var plan = buildProjectPoDeviceSchemaPlan(await client.getSchema());
    if (!options.apply) return { applied: false, plan: plan };
    if (typeof client.applyOperation !== "function") {
      throw new Error("Schema apply requires client.applyOperation(operation).");
    }
    for (var index = 0; index < plan.length; index += 1) {
      console.log("[" + (index + 1) + "/" + plan.length + "]", plan[index]);
      await client.applyOperation(plan[index]);
    }
    return { applied: true, plan: plan, remainingPlan: buildProjectPoDeviceSchemaPlan(await client.getSchema()) };
  }

  var exported = {
    PROJECTS_LIST: PROJECTS_LIST,
    DEVICES_LIST: DEVICES_LIST,
    PROJECT_POS_LIST: PROJECT_POS_LIST,
    PROJECT_PO_DEVICES_LIST: PROJECT_PO_DEVICES_LIST,
    ALLOWED_SITE_PATHS: ALLOWED_SITE_PATHS,
    expectedSchema: expectedSchema,
    buildProjectPoDeviceSchemaPlan: buildProjectPoDeviceSchemaPlan,
    lookupMultiPayload: lookupMultiPayload,
    createBrowserClient: createBrowserClient,
    migrateProjectPoDeviceSchema: migrateProjectPoDeviceSchema,
  };

  globalObject.migrateProjectPoDeviceSchema = migrateProjectPoDeviceSchema;
  if (typeof module !== "undefined" && module.exports) module.exports = exported;

  if (typeof module !== "undefined" && module.exports && require.main === module) {
    var preview = buildProjectPoDeviceSchemaPlan({ TSS_ProjectPOs: [{ InternalName: "POCode", TypeAsString: "Text", Required: true }] });
    console.log(JSON.stringify({ applied: false, note: "Dry-run preview only; use the browser-console client for tenant inspection.", plan: preview }, null, 2));
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
