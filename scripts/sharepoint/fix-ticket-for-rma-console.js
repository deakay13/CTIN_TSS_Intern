/* Paste the whole file into Console on the logged-in SharePoint site.
 * Preview: await fixTicketForRma({ ticketCode: "TSS-202609-0026" })
 * Apply:   await fixTicketForRma({ ticketCode: "TSS-202609-0026", apply: true })
 * Targeted repair: only TicketType and DeviceIdId on ticket 3059.
 * Scope/SLA and history are preserved. Application RMA permissions are still required.
 */
(function (root) {
  "use strict";
  var SITE = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  var CODE = "TSS-202609-0026";
  var SERIAL = "FIC293504CH";

  function assert(condition, message) {
    if (!condition) throw new Error(message);
  }

  function createBrowserClient(options) {
    var fetchImpl = options.fetchImpl || root.fetch.bind(root);
    async function request(url, init) {
      var response = await fetchImpl(url, Object.assign({
        credentials: "same-origin",
        headers: { Accept: "application/json;odata=verbose" },
      }, init));
      var text = await response.text();
      assert(response.ok, "SharePoint HTTP " + response.status + ": " + text);
      var body = text ? JSON.parse(text) : {};
      return body.d || body;
    }
    function listUrl(list) {
      return SITE + "/_api/web/lists/getByTitle('" + list + "')";
    }
    async function rows(list, select, filter, expand) {
      var url = listUrl(list) + "/items?$select=" + encodeURIComponent(select) +
        "&$filter=" + encodeURIComponent(filter) + "&$top=200" +
        (expand ? "&$expand=" + encodeURIComponent(expand) : "");
      var items = [];
      while (url) {
        var page = await request(url);
        items = items.concat(page.results || page.value || []);
        url = page.__next || page["@odata.nextLink"] || page["odata.nextLink"];
      }
      return items;
    }
    return {
      getTicket: function () {
        return request(listUrl("TSS_Tickets") + "/items(3059)?$select=Id,TicketCode,TicketType,Status,SerialNumber,CustomerId/Id,ProjectId/Id,DeviceId/Id&$expand=CustomerId,ProjectId,DeviceId");
      },
      getDevices: function () {
        return rows("TSS_Devices", "Id,DeviceCode,SerialNumberNormalized,Status,VendorId/Id",
          "SerialNumberNormalized eq '" + SERIAL + "'", "VendorId");
      },
      getProject: function () {
        return request(listUrl("TSS_Projects") + "/items(143)?$select=Id,ProjectCode,CustomerId/Id,DeviceId/Id&$expand=CustomerId,DeviceId");
      },
      getVendor: function (id) {
        assert(Number.isInteger(id) && id > 0, "Vendor ID không hợp lệ.");
        return request(listUrl("TSS_Vendor") + "/items(" + id + ")?$select=Id,VendorID,VendorName,IsActive");
      },
      getActiveCases: function (id) {
        return rows("TSS_RMACases", "Id,Title,Status,ActiveDeviceKey,OldDeviceId/Id",
          "OldDeviceIdId eq " + id, "OldDeviceId");
      },
      update: async function (etag, changes) {
        assert(etag && etag !== "*", "Không đọc được ETag; dừng để tránh ghi đè dữ liệu.");
        var digest = await request(SITE + "/_api/contextinfo", { method: "POST" });
        var value = digest.GetContextWebInformation && digest.GetContextWebInformation.FormDigestValue;
        assert(value, "Không lấy được request digest.");
        await request(listUrl("TSS_Tickets") + "/items(3059)", {
          method: "POST",
          headers: {
            Accept: "application/json;odata=nometadata",
            "Content-Type": "application/json;odata=nometadata",
            "X-RequestDigest": value,
            "X-HTTP-Method": "MERGE",
            "IF-MATCH": etag,
          },
          body: JSON.stringify(changes),
        });
      },
    };
  }

  async function inspect(client) {
    var ticket = await client.getTicket();
    assert(ticket.Id === 3059 && ticket.TicketCode === CODE, "Ticket không khớp mục tiêu sửa.");
    assert(["Assigned", "InProgress", "Waiting", "Resolved", "PendingApproval"].includes(ticket.Status), "Trạng thái ticket không cho tạo RMA.");
    assert(["Service Request", "Incident"].includes(ticket.TicketType), "Loại ticket đã thay đổi; cần kiểm tra lại.");
    assert(ticket.SerialNumber === SERIAL, "Serial ticket đã thay đổi; cần kiểm tra lại.");
    assert(ticket.CustomerId && ticket.CustomerId.Id === 2147 && ticket.ProjectId && ticket.ProjectId.Id === 143,
      "Khách hàng/dự án ticket không khớp dữ liệu đã xác nhận.");
    var devices = await client.getDevices();
    assert(devices.length === 1, "Cần đúng một thiết bị có serial " + SERIAL + "; tìm thấy " + devices.length + ".");
    var device = devices[0];
    assert(Number.isInteger(device.Id) && device.Id > 0 && device.DeviceCode, "Thiết bị thiếu ID hoặc mã.");
    assert(device.SerialNumberNormalized === SERIAL, "Serial thiết bị không khớp.");
    assert(["Operating", "Đang hoạt động"].includes(device.Status), "Thiết bị không ở trạng thái hoạt động.");
    assert(!ticket.DeviceId || !ticket.DeviceId.Id || ticket.DeviceId.Id === device.Id, "Ticket đang gắn thiết bị khác; dừng cập nhật.");
    var project = await client.getProject();
    var linked = project.DeviceId && (project.DeviceId.results || project.DeviceId);
    assert(project.Id === 143 && project.ProjectCode === "LIVNCBB24161" && project.CustomerId && project.CustomerId.Id === 2147,
      "Dự án không khớp khách hàng/mã dự án.");
    assert(Array.isArray(linked) && linked.some(function (item) { return item.Id === device.Id; }), "Thiết bị chưa thuộc dự án LIVNCBB24161.");
    assert(device.VendorId && device.VendorId.Id, "Thiết bị chưa có hãng.");
    var vendor = await client.getVendor(device.VendorId.Id);
    assert(vendor.IsActive === true && vendor.VendorID && vendor.VendorName, "Hãng không hoạt động hoặc thiếu mã/tên.");
    var cases = await client.getActiveCases(device.Id);
    assert(!cases.some(function (item) {
      return item.ActiveDeviceKey || !["Closed", "Cancelled", "VendorRejected"].includes(item.Status);
    }), "Thiết bị có RMA đang hoạt động hoặc trạng thái cần kiểm tra.");
    return { ticket: ticket, device: device, project: project, vendor: vendor };
  }

  async function fixTicketForRma(options) {
    options = options || {};
    assert(options.ticketCode === CODE, "Script chỉ hỗ trợ ticket " + CODE + ".");
    assert(options.apply === undefined || typeof options.apply === "boolean", "apply phải là true hoặc false.");
    var client = options.client || createBrowserClient(options);
    var before = await inspect(client);
    var changes = {};
    if (before.ticket.TicketType !== "Incident") changes.TicketType = "Incident";
    if (!before.ticket.DeviceId || before.ticket.DeviceId.Id !== before.device.Id) changes.DeviceIdId = before.device.Id;
    var report = { applied: false, before: before, changes: changes, permissionCheck: "Kiểm tra rma.create trong ứng dụng sau khi tải lại." };
    console.log("Kiểm tra ticket và thay đổi dự kiến:", report);
    if (!options.apply || !Object.keys(changes).length) return report;
    await client.update(before.ticket.__metadata && before.ticket.__metadata.etag, changes);
    // Mark the write before readback: a verification failure must not imply no write occurred.
    report.applied = true;
    try {
      report.after = await inspect(client);
      assert(report.after.ticket.TicketType === "Incident" && report.after.ticket.DeviceId.Id === before.device.Id,
        "Đọc lại chưa khớp thay đổi yêu cầu.");
      report.verified = true;
    } catch (error) {
      report.verified = false;
      report.verificationError = error.message;
      console.error("Đã cập nhật ticket nhưng kiểm tra sau ghi chưa thành công:", report);
      return report;
    }
    console.log("Đã cập nhật và kiểm tra dữ liệu. Tải lại ticket để tạo RMA:", report);
    return report;
  }

  root.fixTicketForRma = fixTicketForRma;
  if (typeof module !== "undefined" && module.exports) module.exports = { fixTicketForRma: fixTicketForRma, createBrowserClient: createBrowserClient };
})(typeof globalThis !== "undefined" ? globalThis : window);
