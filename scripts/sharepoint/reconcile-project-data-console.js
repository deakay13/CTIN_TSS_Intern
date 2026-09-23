/**
 * Read-only Project data reconciliation for the SharePoint browser console.
 *
 * Usage:
 *   1. Open https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat (or TestSite).
 *   2. Paste this whole file into DevTools Console.
 *   3. Use the self-contained reconcile-project-data-console.bundle.js file, then run:
 *      await reconcileProjectDataFromExcel()
 *   4. Select the source .xlsx file. A JSON report is downloaded automatically.
 *
 * The script performs GET requests only. It never changes SharePoint data.
 */
(function (root) {
  "use strict";

  var FIELD_ALIASES = {
    projectCode: ["projectcode"], projectName: ["projectname"], po: ["po"],
    deviceName: ["devicename"], partNumber: ["partnumbet", "partnumber"], serialNumber: ["serialnumber"],
    customer: ["customer"], startDate: ["startdate"], endDate: ["enddate"], supplier: ["supplier"],
    startDateSup: ["startdatesup"], endDateSup: ["enddatesup"], customerWarning: ["customerwarning"],
    vendorWarning: ["vendorwarning"], snWarranty: ["snwarranty"],
    updatedDate: ["updateddate", "updatedate", "lastupdated", "ngaycapnhat", "ngycpnht"]
  };
  var DATE_FIELDS = new Set(["startDate", "endDate", "startDateSup", "endDateSup", "updatedDate"]);

  function text(value) { return value === undefined || value === null ? "" : String(value).trim(); }
  function key(value) { return text(value).toLocaleLowerCase(); }
  function idOf(value) { return Number(value && value.Id !== undefined ? value.Id : value) || 0; }
  function date(value) {
    if (!value) return "";
    if (value instanceof Date && !isNaN(value.getTime())) {
      return value.getFullYear() + "-" + String(value.getMonth() + 1).padStart(2, "0") + "-" + String(value.getDate()).padStart(2, "0");
    }
    if (typeof value === "number" && value > 25569) return date(new Date((value - 25569) * 86400000));
    var raw = text(value), iso = /^(\d{4}-\d{2}-\d{2})/.exec(raw), vietnamese = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
    if (iso) return iso[1];
    if (vietnamese) return vietnamese[3] + "-" + vietnamese[2].padStart(2, "0") + "-" + vietnamese[1].padStart(2, "0");
    return raw;
  }
  function lookupCode(value, field) { return text(value && value[field]); }

  function issue(row, code, field, expected, actual, message, ids) {
    return Object.assign({
      sourceRow: Number(row.sourceRow) || 0,
      projectCode: text(row.projectCode), po: text(row.po), serialNumber: text(row.serialNumber),
      code: code, field: field, excelValue: text(expected), sharePointValue: text(actual), message: message
    }, ids || {});
  }

  function compareValue(issues, row, field, expected, actual, label, ids, kind) {
    var left = kind === "date" ? date(expected) : key(expected);
    var right = kind === "date" ? date(actual) : key(actual);
    if (left && left !== right) issues.push(issue(row, "VALUE_MISMATCH", field, left, right,
      label + " khác nhau. Excel: “" + left + "”; SharePoint: “" + (right || "Trống") + "”.", ids));
  }

  function reconcileProjectData(rows, snapshot) {
    rows = rows || [];
    snapshot = snapshot || {};
    var projectsByCode = new Map(), devicesBySerial = new Map(), posByProjectAndCode = new Map();
    var assignmentsByPo = new Map(), assignmentsWithoutPo = new Map();
    (snapshot.projects || []).forEach(function (item) {
      var itemKey = key(item.ProjectCode);
      if (!projectsByCode.has(itemKey)) projectsByCode.set(itemKey, []);
      projectsByCode.get(itemKey).push(item);
    });
    (snapshot.devices || []).forEach(function (item) {
      var itemKey = key(item.SerialNumberNormalized || item.DeviceCode);
      if (!devicesBySerial.has(itemKey)) devicesBySerial.set(itemKey, []);
      devicesBySerial.get(itemKey).push(item);
    });
    (snapshot.projectPos || []).forEach(function (item) {
      var itemKey = idOf(item.ProjectId) + "|" + key(item.POCode);
      if (!posByProjectAndCode.has(itemKey)) posByProjectAndCode.set(itemKey, []);
      posByProjectAndCode.get(itemKey).push(item);
    });
    (snapshot.assignments || []).forEach(function (item) {
      if (item.IsActive === false) return;
      var projectId = idOf(item.ProjectId), deviceId = idOf(item.DeviceId), projectPoId = idOf(item.ProjectPOId);
      var itemKey = projectPoId
        ? projectId + "|" + projectPoId + "|" + deviceId
        : projectId + "|" + deviceId + "|" + date(item.SupportStartAt) + "|" + date(item.SupportEndAt);
      var index = projectPoId ? assignmentsByPo : assignmentsWithoutPo;
      if (!index.has(itemKey)) index.set(itemKey, []);
      index.get(itemKey).push(item);
    });

    var allIssues = [], matchedRows = 0, issueRows = new Set();
    var used = { projects: new Set(), projectPos: new Set(), devices: new Set(), assignments: new Set() };
    rows.forEach(function (row) {
      var rowIssues = [], projects = projectsByCode.get(key(row.projectCode)) || [];
      var devices = devicesBySerial.get(key(row.serialNumber)) || [];
      var project = projects[0], device = devices[0], projectPo;
      if (!text(row.projectCode) || !project) rowIssues.push(issue(row, "PROJECT_NOT_FOUND", "ProjectCode", row.projectCode, "", "Không tìm thấy dự án trên SharePoint."));
      else {
        used.projects.add(Number(project.Id));
        if (projects.length > 1) rowIssues.push(issue(row, "DUPLICATE_PROJECT", "ProjectCode", row.projectCode, projects.map(function (x) { return x.Id; }).join(", "), "Mã dự án trùng trên SharePoint."));
        compareValue(rowIssues, row, "ProjectName", row.projectName, project.ProjectName, "Tên dự án", { projectId: Number(project.Id) });
        compareValue(rowIssues, row, "Customer", row.customer, lookupCode(project.CustomerId, "CustomerCode"), "Khách hàng", { projectId: Number(project.Id) });
      }
      if (!text(row.serialNumber)) rowIssues.push(issue(row, "SOURCE_SERIAL_MISSING", "SerialNumber", "", "", "Dòng Excel chưa có số serial."));
      else if (!device) rowIssues.push(issue(row, "DEVICE_NOT_FOUND", "SerialNumber", row.serialNumber, "", "Không tìm thấy thiết bị trên SharePoint."));
      else {
        used.devices.add(Number(device.Id));
        if (devices.length > 1) rowIssues.push(issue(row, "DUPLICATE_DEVICE", "SerialNumber", row.serialNumber, devices.map(function (x) { return x.Id; }).join(", "), "Số serial trùng trên SharePoint."));
        compareValue(rowIssues, row, "DeviceName", row.deviceName, device.DeviceName, "Tên thiết bị", { deviceId: Number(device.Id) });
        compareValue(rowIssues, row, "PartNumber", row.partNumber, device.PartNumber, "Mã linh kiện", { deviceId: Number(device.Id) });
        compareValue(rowIssues, row, "Supplier", row.supplier, lookupCode(device.VendorId, "VendorID"), "Nhà cung cấp", { deviceId: Number(device.Id) });
      }

      if (project && text(row.po)) {
        var pos = posByProjectAndCode.get(Number(project.Id) + "|" + key(row.po)) || [];
        projectPo = pos[0];
        if (!projectPo) rowIssues.push(issue(row, "PO_NOT_FOUND", "PO", row.po, "", "Không tìm thấy PO thuộc đúng dự án.", { projectId: Number(project.Id) }));
        else {
          used.projectPos.add(Number(projectPo.Id));
          if (pos.length > 1) rowIssues.push(issue(row, "DUPLICATE_PO", "PO", row.po, pos.map(function (x) { return x.Id; }).join(", "), "PO bị trùng trong cùng dự án."));
          compareValue(rowIssues, row, "POStartDate", row.startDate, projectPo.ServiceStartDate, "Ngày bắt đầu PO", { projectId: Number(project.Id), projectPoId: Number(projectPo.Id) }, "date");
          compareValue(rowIssues, row, "POEndDate", row.endDate, projectPo.ServiceEndDate, "Ngày kết thúc PO", { projectId: Number(project.Id), projectPoId: Number(projectPo.Id) }, "date");
        }
      }

      if (project && device) {
        var assignmentKey = text(row.po)
          ? Number(project.Id) + "|" + (projectPo ? Number(projectPo.Id) : 0) + "|" + Number(device.Id)
          : Number(project.Id) + "|" + Number(device.Id) + "|" + date(row.startDateSup) + "|" + date(row.endDateSup);
        var assignments = (text(row.po) ? assignmentsByPo : assignmentsWithoutPo).get(assignmentKey) || [];
        var assignment = assignments[0];
        if (!assignment) rowIssues.push(issue(row, "ASSIGNMENT_NOT_FOUND", "ProjectPODevice", row.po || "Chưa xác định PO", "", "Không tìm thấy liên kết Project–PO–Device tương ứng.", { projectId: Number(project.Id), projectPoId: projectPo && Number(projectPo.Id), deviceId: Number(device.Id) }));
        else {
          used.assignments.add(Number(assignment.Id));
          if (assignments.length > 1) rowIssues.push(issue(row, "DUPLICATE_ASSIGNMENT", "ProjectPODevice", row.po || "Chưa xác định PO", assignments.map(function (x) { return x.Id; }).join(", "), "Có nhiều liên kết cùng khóa đối soát."));
          if (text(row.po)) {
            compareValue(rowIssues, row, "SupportStartAt", row.startDateSup, assignment.SupportStartAt, "Ngày bắt đầu hỗ trợ", { assignmentId: Number(assignment.Id) }, "date");
            compareValue(rowIssues, row, "SupportEndAt", row.endDateSup, assignment.SupportEndAt, "Ngày kết thúc hỗ trợ", { assignmentId: Number(assignment.Id) }, "date");
          }
        }
      }
      if (rowIssues.length) { issueRows.add(Number(row.sourceRow) || 0); allIssues.push.apply(allIssues, rowIssues); }
      else matchedRows++;
    });

    function unused(items, usedSet) { return (items || []).filter(function (item) { return !usedSet.has(Number(item.Id)); }).map(function (item) { return Number(item.Id); }); }
    return {
      summary: {
        sourceRows: rows.length, matchedRows: matchedRows, issueRows: issueRows.size, issueCount: allIssues.length,
        sharePointProjects: (snapshot.projects || []).length, sharePointProjectPos: (snapshot.projectPos || []).length,
        sharePointDevices: (snapshot.devices || []).length, sharePointAssignments: (snapshot.assignments || []).length
      },
      issues: allIssues,
      sharePointOnlyIds: {
        projects: unused(snapshot.projects, used.projects), projectPos: unused(snapshot.projectPos, used.projectPos),
        devices: unused(snapshot.devices, used.devices), assignments: unused(snapshot.assignments, used.assignments)
      }
    };
  }

  function validateSite(input) {
    var url = new URL(input);
    var match = /^\/sites\/(testsite|ho-tro-ky-thuat)(?:\/|$)/i.exec(url.pathname);
    if (url.protocol !== "https:" || url.hostname !== "ctinhn.sharepoint.com" || !match) throw new Error("Sai site SharePoint. Chỉ cho phép TestSite hoặc ho-tro-ky-thuat.");
    return url.origin + match[0].replace(/\/$/, "");
  }

  function resolveTargetSite(options) {
    return validateSite(options && options.siteUrl || "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
  }

  async function getAll(siteUrl, relativeUrl, fetchImpl) {
    var url = siteUrl + relativeUrl, rows = [];
    while (url) {
      if (!url.startsWith(siteUrl + "/_api/")) throw new Error("SharePoint trả về địa chỉ phân trang ngoài site dự kiến.");
      var response = await fetchImpl(url, { credentials: "same-origin", headers: { Accept: "application/json;odata=nometadata" } });
      if (!response.ok) throw new Error("Không thể đọc SharePoint (" + response.status + "): " + await response.text());
      var body = await response.json();
      rows = rows.concat(body.value || body.d && body.d.results || []);
      url = body["@odata.nextLink"] || body["odata.nextLink"] || body.d && body.d.__next || "";
    }
    return rows;
  }

  async function readSnapshot(siteUrl, fetchImpl) {
    function list(name) { return "/_api/web/lists/getByTitle('" + name + "')/items"; }
    return Promise.all([
      getAll(siteUrl, list("TSS_Projects") + "?$select=Id,ProjectCode,ProjectName,CustomerId/Id,CustomerId/CustomerCode&$expand=CustomerId&$top=500", fetchImpl),
      getAll(siteUrl, list("TSS_ProjectPOs") + "?$select=Id,ProjectId/Id,POCode,ServiceStartDate,ServiceEndDate,Status&$expand=ProjectId&$top=500", fetchImpl),
      getAll(siteUrl, list("TSS_Devices") + "?$select=Id,DeviceCode,SerialNumberNormalized,DeviceName,PartNumber,VendorId/Id,VendorId/VendorID&$expand=VendorId&$top=500", fetchImpl),
      getAll(siteUrl, list("TSS_ProjectPODevices") + "?$select=Id,ProjectId/Id,ProjectPOId/Id,DeviceId/Id,IsActive,SupportStartAt,SupportEndAt,ProjectPODeviceKey&$expand=ProjectId,ProjectPOId,DeviceId&$top=500", fetchImpl)
    ]).then(function (values) { return { projects: values[0], projectPos: values[1], devices: values[2], assignments: values[3] }; });
  }

  function chooseFile(documentObject) {
    return new Promise(function (resolve, reject) {
      var input = documentObject.createElement("input");
      input.type = "file"; input.accept = ".xlsx";
      input.onchange = function () { input.files && input.files[0] ? resolve(input.files[0]) : reject(new Error("Chưa chọn tập tin Excel.")); };
      input.click();
    });
  }

  async function parseWorkbook(file, exceljs) {
    if (!exceljs || !exceljs.Workbook) throw new Error("Thiếu ExcelJS. Hãy dán file reconcile-project-data-console.bundle.js thay vì file nguồn.");
    var workbook = new exceljs.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    var worksheet = workbook.getWorksheet("Tổng hợp") || workbook.worksheets[0];
    if (!worksheet) throw new Error("Tập tin Excel không có worksheet.");
    function rowValues(values) { return Array.isArray(values) ? values.slice(1) : []; }
    var headers = rowValues(worksheet.getRow(1).values), indexes = {};
    headers.forEach(function (header, index) { var normalized = key(header).replace(/[^a-z0-9]/g, ""); if (normalized) indexes[normalized] = index; });
    var sourceRows = [];
    worksheet.eachRow({ includeEmpty: false }, function (worksheetRow, rowNumber) {
      if (rowNumber > 1) sourceRows.push({ row: rowValues(worksheetRow.values), sourceRow: rowNumber });
    });
    if (!sourceRows.length) throw new Error("Worksheet “" + worksheet.name + "” không có dữ liệu.");
    return sourceRows.filter(function (entry) { return entry.row.some(function (cell) { return text(cell); }); }).map(function (entry) {
      var row = entry.row, record = { sourceRow: entry.sourceRow };
      Object.keys(FIELD_ALIASES).forEach(function (field) {
        var column = FIELD_ALIASES[field].map(function (alias) { return indexes[alias]; }).find(function (value) { return value !== undefined; });
        var value = column === undefined ? "" : row[column];
        record[field] = DATE_FIELDS.has(field) ? date(value) : text(value);
      });
      return record;
    });
  }

  function downloadJson(documentObject, siteUrl, fileName, report) {
    var payload = { siteUrl: siteUrl, sourceFile: fileName, capturedAt: new Date().toISOString(), summary: report.summary, issues: report.issues, sharePointOnlyIds: report.sharePointOnlyIds };
    var url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    var anchor = documentObject.createElement("a"); anchor.href = url;
    anchor.download = "doi-soat-project-data-" + siteUrl.split("/").pop() + "-" + payload.capturedAt.replace(/[:.]/g, "-") + ".json";
    anchor.click(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  async function reconcileProjectDataFromExcel(options) {
    options = options || {};
    var documentObject = options.document || root.document;
    var siteUrl = resolveTargetSite(options);
    var fetchImpl = options.fetchImpl || root.fetch.bind(root);
    var file = options.file || await chooseFile(documentObject);
    console.log("Đang đọc " + file.name + " và đối soát với " + siteUrl + "...");
    var exceljs = options.exceljs || root.ExcelJS;
    var values = await Promise.all([parseWorkbook(file, exceljs), readSnapshot(siteUrl, fetchImpl)]);
    var report = reconcileProjectData(values[0], values[1]);
    report.siteUrl = siteUrl; report.sourceFile = file.name;
    console.log("Kết quả đối soát chỉ đọc:", report.summary);
    console.table(report.issues.slice(0, 200));
    if (report.issues.length > 200) console.log("Console chỉ hiển thị 200 lỗi đầu; báo cáo JSON chứa toàn bộ " + report.issues.length + " lỗi.");
    if (options.download !== false) downloadJson(documentObject, siteUrl, file.name, report);
    return report;
  }

  root.reconcileProjectDataFromExcel = reconcileProjectDataFromExcel;
  if (typeof module !== "undefined" && module.exports) module.exports = {
    reconcileProjectData: reconcileProjectData,
    resolveTargetSite: resolveTargetSite,
    validateSite: validateSite,
    parseWorkbook: parseWorkbook,
    readSnapshot: readSnapshot
  };
})(typeof globalThis !== "undefined" ? globalThis : window);
