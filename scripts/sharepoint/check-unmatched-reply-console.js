/* Dán toàn bộ vào Chrome Console sau khi đăng nhập SharePoint.
 * Có thể chạy từ mọi trang; trình duyệt vẫn áp dụng CORS, CSP và chính sách cookie.
 * Sau đó chạy: await checkUnmatchedReply();
 * Chỉ GET; không đọc body email, tải attachment hoặc sửa dữ liệu.
 */
async function checkUnmatchedReply() {
  const site = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";
  const conversationId = "AAQkAGMwMjI3YjgwLTBmOWYtNDg5My1iMTFjLWNmN2M3NDc4OGIxOQAQAKu9fZJ_0d9CgNz5U9_-R10=";
  const keyword = "OME6500";
  const report = { site, conversationId, checkedAt: new Date().toISOString(), errors: [] };
  const literal = value => "'" + value.replace(/'/g, "''") + "'";
  async function read(list, select, filter, expand = "") {
    const params = new URLSearchParams({ $select: select, $filter: filter, $top: "100" });
    if (expand) params.set("$expand", expand);
    let next = `${site}/_api/web/lists/getByTitle('${list}')/items?${params}`;
    const rows = [];
    let pages = 0;
    try {
      while (next) {
        if (++pages > 20) throw new Error("Vượt 20 trang; kết quả chưa đầy đủ.");
        const url = new URL(next, site + "/");
        if (url.origin !== new URL(site).origin ||
            !url.pathname.startsWith("/sites/ho-tro-ky-thuat/_api/")) {
          throw new Error("nextLink nằm ngoài API site được phép.");
        }
        const response = await fetch(url.href, {
          method: "GET", credentials: "include",
          headers: { Accept: "application/json;odata=nometadata" }
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
        const body = await response.json();
        const items = body.value || body.d?.results;
        if (!Array.isArray(items)) throw new Error("Định dạng phản hồi không hợp lệ.");
        rows.push(...items);
        next = body["@odata.nextLink"] || body["odata.nextLink"] || body.d?.__next;
      }
    } catch (error) {
      const message = error.name === "TypeError"
        ? `${error.message}. Có thể do mạng, CORS, CSP hoặc chính sách cookie. Thử chạy trên https://ctinhn.sharepoint.com sau khi đăng nhập.`
        : error.message;
      report.errors.push({ list, filter, message });
    }
    return rows;
  }
  report.messages = await read("TSS_IntakeMessages",
    "Id,Subject,ConversationId,IntakeId/Id,IsPrimary,ReceivedAt",
    `ConversationId eq ${literal(conversationId)}`, "IntakeId");
  report.threads = await read("TSS_TicketCommunicationThreads",
    "Id,ThreadKey,ExternalConversationId,TicketId/Id,Audience,Status",
    `ExternalConversationId eq ${literal(conversationId)}`, "TicketId");
  const parentIds = [...new Set(report.messages.map(row => row.IntakeId?.Id).filter(id => Number.isSafeInteger(id) && id > 0))];
  report.parents = [];
  for (const id of parentIds) {
    report.parents.push(...await read("TSS_IntakeRequests",
      "Id,IntakeCode,Subject,Status,ConfirmedTicketId/Id,MatchedTicketId/Id",
      `Id eq ${id}`, "ConfirmedTicketId,MatchedTicketId"));
  }
  report.intakeCandidates = await read("TSS_IntakeRequests",
    "Id,IntakeCode,Subject,Status,ConfirmedTicketId/Id,MatchedTicketId/Id",
    `substringof(${literal(keyword)},Subject)`, "ConfirmedTicketId,MatchedTicketId");
  report.ticketCandidates = await read("TSS_Tickets", "Id,TicketCode,Subject,Status",
    `substringof(${literal(keyword)},Subject)`);
  report.conclusion = report.errors.length
    ? "Có truy vấn lỗi hoặc chưa đầy đủ; xem errors, chưa kết luận thiếu liên kết."
    : !report.messages.length && !report.threads.length
      ? "Không tìm thấy liên kết conversation trong phạm vi quyền tài khoản hiện tại."
      : "Có liên kết conversation ở dữ liệu hiện tại; cần đối chiếu với thời điểm run bị lỗi.";
  report.note = "Phiếu cùng từ khóa chỉ là gợi ý. Quyền tài khoản Chrome có thể khác tài khoản connection của flow.";
  for (const key of ["messages", "threads", "parents", "intakeCandidates", "ticketCandidates", "errors"]) {
    console.log(key);
    console.table(report[key]);
  }
  window.tssUnmatchedReplyReport = report;
  console.log(report.conclusion, report.note);
  console.log("Copy kết quả: copy(JSON.stringify(window.tssUnmatchedReplyReport, null, 2))");
  return report;
}
