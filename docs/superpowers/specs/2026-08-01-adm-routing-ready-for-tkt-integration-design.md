# ADM Routing — Ready for TKT Integration Design

**Date:** 2026-08-01  
**Module:** ADM (`supportOrganization`)  
**Design status:** Hướng thiết kế đã được người dùng phê duyệt; chờ review tài liệu  
**Delivery status:** ADM-only; TKT integration được hoãn cho nhánh do đội TKT sở hữu  
**Related SRS:** [ADM-FR-05/06 và ADM-FL-03](../../../.docs/documents/tss-srs-v2-ai-context.md#module-adm), [TKT-FR-03/04 và TKT-FL-02](../../../.docs/documents/tss-srs-v2-ai-context.md#module-tkt)

## 1. Mục tiêu

Hoàn thiện ranh giới tích hợp của ADM Routing mà không sửa mã nguồn TKT đang được thành viên khác phát triển.

Phase này bàn giao một routing provider chỉ đọc, nhận ngữ cảnh độc lập với model Ticket và trả về Team gợi ý cùng thông tin giải thích, xung đột hoặc yêu cầu điều phối thủ công. Routing Simulator tiếp tục là công cụ kiểm thử cấu hình/thuật toán trong ADM.

Kết quả phase được gọi là **ADM Routing ready for TKT integration**. Không được mô tả là routing Ticket production hoặc TKT triage end-to-end đã hoàn tất.

## 2. Căn cứ nghiệp vụ và phân quyền sở hữu

| Nghiệp vụ | Module sở hữu |
| --- | --- |
| Quản lý Support Team và Routing Scope | ADM |
| Đánh giá scope/priority và đề xuất Team | ADM |
| Trả lý do khớp, xung đột hoặc manual dispatch | ADM |
| Đọc Ticket thật và tạo routing context | TKT |
| Hiển thị gợi ý trong màn hình Triage | TKT |
| Người điều phối xác nhận hoặc chọn Team khác | TKT |
| Lưu `AssignedTeamId`, assignee và collaborator | TKT |
| Ghi Ticket Activity/Audit và notification | TKT |

ADM-FR-06 yêu cầu ADM đánh giá routing scope và đề xuất Support Team khi triage. TKT-FR-03/04 và TKT-FL-02 giao TKT trách nhiệm triage, chọn Team/assignee, assignment, lịch sử và notification.

## 3. Ranh giới an toàn

### 3.1. Được phép thay đổi

- `src/features/supportOrganization/**`
- `test/features/supportOrganization/**`
- Điểm export public hiện có của feature ADM
- Tài liệu thiết kế và implementation plan dưới `docs/superpowers/**`

### 3.2. Không được thay đổi

- `src/features/tickets/**`
- `test/features/tickets/**`
- Ticket model, Ticket SharePoint schema hoặc Ticket repository
- `TicketWorkflowService`, Ticket ViewModel hoặc Ticket UI
- `TSS_Tickets.AssignedTeamId`
- `TSS_TicketActivities`, Ticket Event/Audit hoặc notification workflow
- TKT environment variables và composition code do đội TKT đang sở hữu

Nếu một acceptance criterion cần sửa đường dẫn bị cấm, criterion đó phải chuyển sang mục **Deferred TKT Integration**, không được mở rộng scope âm thầm.

## 4. Hiện trạng được giữ lại

ADM hiện đã có:

- `ITicketRoutingContext` gồm `projectKey`, `customerKey`, `technologyKey`, `region`, `slaKey` và `severity`;
- `ITeamRoutingResult` chứa Team gợi ý, bảng xếp hạng, lý do khớp, trạng thái xung đột và manual dispatch;
- `TeamScopeMatcher` chấm điểm theo Project > Customer > Technology > Region > SLA > Severity > Default;
- `RoutingConflictDetector` xử lý no-match, Default fallback và đồng hạng;
- `RoutingService.suggestTeamForTicket(...)` tải Team/Scope active rồi trả kết quả;
- SharePoint adapters cho `TSS_SupportTeams` và `TSS_TeamScopes`;
- Routing Simulator nhập context thủ công để kiểm thử engine.

Phase này không viết lại thuật toán hoặc tạo thuật toán routing thứ hai.

## 5. Contract ADM chỉ đọc

### 5.1. Provider contract

ADM công bố một interface chỉ chứa use case gợi ý:

```typescript
export interface IRoutingSuggestionProvider {
  suggestTeamForTicket(
    context: ITicketRoutingContext
  ): Promise<ITeamRoutingResult>;
}
```

`RoutingService` triển khai interface này. Interface không công bố các lệnh thêm, sửa hoặc xóa Routing Scope, nhờ đó consumer tích hợp không thể nhầm routing suggestion với API quản trị ADM.

Tên `suggestTeamForTicket` được giữ để tránh rename ngoài phạm vi. Tham số là DTO routing của ADM, không phải `ITicket` và không import bất kỳ type nào từ `src/features/tickets/**`.

### 5.2. Input

```typescript
export interface ITicketRoutingContext {
  region?: string;
  customerKey?: string;
  projectKey?: string;
  technologyKey?: string;
  slaKey?: string;
  severity?: string;
}
```

Quy tắc contract:

- Các giá trị là business key đã được consumer phân giải; ADM không truy vấn Ticket để tìm chúng.
- Field có thể thiếu để hỗ trợ Ticket chưa phân loại đủ và Simulator.
- ADM không validate trạng thái Customer/Project/SLA master data thay cho module sở hữu dữ liệu.
- Cùng context và cùng tập Team/Scope active phải cho kết quả xác định được.

### 5.3. Output

ADM tiếp tục trả `ITeamRoutingResult` hiện có:

- `suggestedTeam`: Team thắng rõ ràng hoặc Default fallback;
- `rankedTeams`: kết quả xếp hạng có `teamId`, `teamCode`, `teamName`, điểm, priority, scope và lý do khớp;
- `isConflict`: hai Team đầu đồng hạng theo rule hiện hành;
- `requiresManualDispatch`: consumer phải yêu cầu người dùng quyết định;
- `conflictReason`: lý do an toàn cho no-match, Default fallback hoặc conflict.

Kết quả chỉ là **advisory**. Provider không assign Team và không ghi dữ liệu Ticket.

## 6. Kiến trúc và luồng dữ liệu

```text
TSS_SupportTeams + TSS_TeamScopes
              │
              ▼
       ADM RoutingService
              │ implements
              ▼
 IRoutingSuggestionProvider (read-only)
              │
              ├──► ADM Routing Simulator
              │
              └──► TKT adapter/composition root trong phase khác
```

Luồng thực thi trong phạm vi ADM:

1. Caller truyền `ITicketRoutingContext`.
2. Provider tải Team active và Scope active từ repository đã được inject.
3. `TeamScopeMatcher` tính và sắp xếp kết quả.
4. `RoutingConflictDetector` xác định Team gợi ý, conflict hoặc manual dispatch.
5. Provider trả DTO; không thực hiện mutation ngoài ADM.

Không cho phép `supportOrganization` import TKT. Khi tích hợp production sau này, TKT định nghĩa port phía mình hoặc adapter ở composition root; TKT không import repository/policy nội bộ của ADM.

## 7. Routing Simulator

Simulator tiếp tục thuộc ADM và dùng cùng provider với runtime ADM. Màn hình phải nói rõ:

> Dùng dữ liệu ngữ cảnh nhập thủ công để thử cấu hình routing hiện tại. Công cụ không đọc, assign hoặc cập nhật Ticket.

Simulator:

- được phép đọc cấu hình Team/Scope SharePoint khi runtime dùng data source `sharepoint`;
- không thêm dropdown chọn Ticket thật;
- không thêm nút xác nhận assignment;
- không ghi `AssignedTeamId`, Activity/Audit hoặc notification;
- tiếp tục hiển thị Team gợi ý, lý do khớp, bảng xếp hạng và cảnh báo conflict/no-match.

Thay đổi nội dung phải giữ ba breakpoint hiện có: mobile `<= 768px`, tablet `769px–1024px`, desktop `>= 1025px`.

## 8. Error handling

| Trường hợp | Hành vi ADM |
| --- | --- |
| Không có Team khớp | `requiresManualDispatch = true`, không tự assign |
| Chỉ có Default fallback | Trả Default Team và yêu cầu điều phối thủ công |
| Hai Team đồng hạng | `isConflict = true`, không chọn bừa Team thắng |
| Team hoặc Scope inactive | Không tham gia kết quả |
| Lỗi tải SharePoint | Reject promise và hiển thị lỗi/retry tại ADM UI; không tự chuyển sang mock trong cùng request |
| Context thiếu một số field | Đánh giá các field hiện có và Default; không tự truy vấn Ticket |

Không log nội dung Ticket hoặc dữ liệu khách hàng. Thông báo lỗi không chứa stack trace hoặc payload repository.

## 9. Kiểm thử và xác minh

### 9.1. Contract và service

- `RoutingService` thỏa `IRoutingSuggestionProvider`.
- Contract chỉ có operation gợi ý, không có mutation Team/Scope.
- Provider nhận DTO độc lập, không import TKT.
- SharePoint repository error được truyền ra an toàn, không fallback mock âm thầm.

### 9.2. Routing behavior

- Một Team thắng rõ ràng.
- Project/Customer/Technology/Region/SLA/Severity và Default dùng đúng precedence hiện hành.
- Team/Scope inactive bị loại.
- No-match, Default-only và conflict trả đúng cờ manual dispatch.
- Kết quả có `matchReasons` để giải thích.
- Cùng input/config cho kết quả ổn định.

### 9.3. Simulator

- Hiển thị thông báo context thủ công và không cập nhật Ticket.
- Dùng provider được inject.
- Hiển thị success, conflict, no-match và repository error.
- Có checkpoint mobile, tablet và desktop cho phần UI thay đổi.

### 9.4. Lệnh xác minh

- Focused Jest cho routing dưới `test/features/supportOrganization/**`.
- `npx tsc --noEmit`.
- Full Jest sau khi focused tests và typecheck đạt yêu cầu, nếu baseline repository cho phép.
- `git diff --name-only` phải xác nhận không có file TKT bị thay đổi bởi phase này.

Không dùng test TKT để chứng minh phase ADM hoàn tất.

## 10. Acceptance criteria — ADM ready for integration

Phase hoàn tất khi:

1. ADM có public routing provider chỉ đọc với input/output typed.
2. `RoutingService` triển khai provider mà không thay thuật toán hiện hành.
3. Provider không phụ thuộc model, repository, service hoặc UI của TKT.
4. Kết quả chứa Team, lý do, conflict và manual-dispatch semantics cần cho consumer.
5. Simulator ghi rõ dữ liệu Ticket đầu vào là thủ công và không có side effect lên Ticket.
6. SharePoint Team/Scope active tiếp tục là data source thật khi môi trường cấu hình `sharepoint`.
7. Focused tests và typecheck đạt yêu cầu; UI có bằng chứng ba breakpoint nếu nội dung/layout thay đổi.
8. Không có file nào dưới `src/features/tickets/**` hoặc `test/features/tickets/**` bị thay đổi.

## 11. Deferred TKT Integration

Đội TKT chịu trách nhiệm ở phase riêng:

1. Map Ticket/classification thật sang `ITicketRoutingContext`.
2. Gọi routing provider qua TKT port hoặc adapter tại composition root.
3. Hiển thị Team gợi ý trong Triage.
4. Cho Điều phối HTKT/Team Lead xác nhận hoặc chọn Team khác theo rule TKT được duyệt.
5. Lưu `AssignedTeamId`, Primary Assignee và Collaborator.
6. Ghi assignment history, Ticket Activity/Audit và notification.
7. Xử lý stale Ticket/concurrent assignment và viết integration tests production.

Chỉ sau khi phần này hoàn tất mới được tuyên bố routing đã tích hợp vào luồng Ticket production.

## 12. Dự kiến file ADM được tác động

Danh sách chính xác sẽ được chốt trong implementation plan. Phạm vi dự kiến:

- `src/features/supportOrganization/services/IRoutingSuggestionProvider.ts` — contract chỉ đọc;
- `src/features/supportOrganization/services/RoutingService.ts` — implements contract;
- `src/features/supportOrganization/services/index.ts` và/hoặc public feature index — export contract;
- `src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx` — thông báo phạm vi Simulator;
- `test/features/supportOrganization/services/RoutingService.test.ts`;
- test Simulator đang được Jest thực thi trong `test/features/supportOrganization/ui/`.

Không thêm dependency, không thay build tool/package manager và không sửa TKT.
