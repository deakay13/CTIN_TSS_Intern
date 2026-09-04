# ADM — Thiết kế không gian chung Nhóm và năng lực

**Ngày:** 2026-09-04  
**Trạng thái:** Thiết kế đã được người dùng phê duyệt trong phiên làm việc ngày 2026-09-04; implementation plan đã được lập tại docs/superpowers/plans/2026-09-04-adm-team-capability-unified-workspace.md.  
**Phạm vi:** Hợp nhất trải nghiệm quản trị Nhóm hỗ trợ và Ma trận năng lực trong ADM. Không hợp nhất domain model hoặc SharePoint List.

## 1. Bối cảnh và quyết định

ADM hiện có hai tab cấp cao riêng:

- `Nhóm Hỗ trợ`, quản lý thông tin nhóm, PrimaryLeader/Member/Backup, routing scope và độ bao phủ;
- `Ma trận năng lực`, quản lý nhiều capability có cấu trúc cho từng nhân sự.

Hai tính năng có ranh giới dữ liệu khác nhau nhưng gặp nhau trong cùng công việc của Điều phối HTKT: chọn đúng nhân sự có chuyên môn phù hợp để phân bổ vào nhóm. Màn Nhóm hỗ trợ hiện đã đọc capability để lọc ứng viên, vì vậy việc buộc người dùng chuyển qua lại giữa hai tab tạo cảm giác trùng và chia cắt workflow.

Thiết kế chốt một tab ADM cấp cao duy nhất có nhãn **`Nhóm và năng lực`**. Bên trong tab có hai chế độ:

1. **Theo nhóm** — chế độ mặc định, tập trung quản lý nhóm, thành viên và độ bao phủ.
2. **Toàn bộ năng lực** — tái sử dụng màn ma trận để quản lý capability xuyên nhóm, kể cả nhân sự chưa thuộc nhóm nào.

Việc hợp nhất chỉ áp dụng cho điều hướng, bố cục và workflow. `SupportTeam`, `TeamMember` và `EmployeeCapability` tiếp tục là các domain model độc lập.

## 2. Nguồn yêu cầu và nguyên tắc bất biến

Thiết kế kế thừa:

- `.docs/documents/tss-srs-v2-ai-context.md`: `ADM-FR-03`, `ADM-FR-04`, `ADM-FL-02`, `ADM-SC-01`, `ADM-SC-02`;
- `.docs/documents/2026-08-24-adm-domain-specialization-srs-change-addendum.md`: `ADM-FR-11`, `ADM-BR-11`, `ADM-FL-06`;
- `.docs/analysis/2026-08-24-adm-domain-specialization-technology-analysis.md`: routing chọn Team trước, sau đó capability lọc nhân sự;
- `docs/superpowers/specs/2026-08-25-adm-employee-capability-phase-1c-design.md`: contract và quản trị capability hiện hành.

Các nguyên tắc không thay đổi:

- `TeamMemberRole` (`PrimaryLeader`, `Member`, `Backup`) khác `CapabilityRole` (`Engineer`, `SeniorEngineer`, `Support`, `DomainLead`). UI phải dùng hai nhãn tiếng Việt rõ nghĩa: **Vai trò trong nhóm** và **Vai trò năng lực**.
- Chuyên môn được chọn trong luồng phân bổ là tiêu chí tìm ứng viên, không được ghi thêm vào `TSS_TeamMembers`.
- Capability thuộc về nhân sự, không thuộc riêng một nhóm. Một nhân sự có thể có nhiều capability và thuộc nhiều nhóm.
- Xóa hoặc ngừng membership không xóa, ngừng hoặc sửa capability.
- Không tự tạo capability ngầm chỉ vì người dùng thêm nhân sự vào nhóm.

## 3. Phạm vi và ngoài phạm vi

### 3.1. Trong phạm vi

- Thay hai tab ADM cấp cao `teams` và `capabilities` bằng một mục điều hướng hiển thị là `Nhóm và năng lực`.
- Cung cấp hai chế độ `Theo nhóm` và `Toàn bộ năng lực` bên trong cùng không gian.
- Cho phép chọn Lĩnh vực → Chuyên môn trước khi chọn thành viên để lọc ứng viên đủ điều kiện.
- Hiển thị capability active, level, khu vực và vai trò năng lực của từng thành viên.
- Cung cấp action rõ ràng để bổ sung capability khi không có ứng viên phù hợp.
- Giữ deep link cũ tới Ma trận năng lực hoạt động qua chuyển hướng tương thích.
- Bao phủ loading, empty, error/retry, validation, partial failure, accessibility và ba breakpoint bắt buộc.

### 3.2. Ngoài phạm vi

- Không tạo field mới trên `TSS_TeamMembers` hoặc `TSS_SupportTeams`.
- Không tạo list liên kết Team–Specialization hoặc TeamMember–Specialization.
- Không thay contract `TSS_EmployeeCapabilities` hoặc `CapabilityKey`.
- Không thay logic Ticket, triage, production routing, assign/reassign hoặc Reporting.
- Không tự động suy diễn rằng Technology là chứng nhận của nhân viên; capability hiện không lưu Technology.
- Không xóa các component/service/repository capability hiện có nếu chúng vẫn là đơn vị tái sử dụng hợp lệ.

## 4. Kiến trúc mục tiêu

Luồng trách nhiệm tiếp tục tuân theo:

`AdmHubPage → Workspace/Component → ViewModel/Policy → Service → Repository`.

### 4.1. Composition và điều hướng

- `AdmHubPage` tiếp tục là composition root, tạo/inject các dependency hiện có.
- Top-level `ADM_TAB_ITEMS` chỉ còn một item cho phạm vi này, dùng route canonical `?tab=teams` để giảm thay đổi và giữ bookmark Nhóm hỗ trợ hiện hữu.
- Chế độ bên trong dùng query parameter `view=teams|capabilities`; thiếu `view` mặc định là `teams`.
- Deep link cũ `?tab=capabilities` được normalize bằng replace navigation thành `?tab=teams&view=capabilities`, không để người dùng rơi vào tab không hợp lệ.
- Không đưa `teamId` vào URL trong phạm vi này; lựa chọn nhóm tiếp tục là UI state để tránh mở rộng deep-link contract chưa cần thiết.

### 4.2. Component boundary

Nên thêm một workspace component mỏng để điều phối bố cục, không chứa business rule:

- `TeamCapabilityWorkspace`: chuyển chế độ, hiển thị loading/error cấp workspace và điều phối focus/navigation;
- `SupportTeamMasterDetailPanel`: tiếp tục quản lý master-detail của nhóm nhưng phần Thành viên được tách thành component tập trung;
- `TeamMemberCapabilitySection`: chọn taxonomy, hiển thị ứng viên, membership draft và capability summary;
- `EmployeeCapabilityManagementPanel`: tái sử dụng nguyên trạng hoặc chỉnh interface tối thiểu để chạy trong chế độ `Toàn bộ năng lực`;
- `EmployeeCapabilityFormDialog`: tái sử dụng cho action `Bổ sung năng lực`, hỗ trợ initial values từ employee/domain/specialization/region đã chọn.

Không khai báo component mới bên trong component khác. Việc tách `TeamMemberCapabilitySection` là thay đổi có chủ đích vì `SupportTeamMasterDetailPanel` hiện đã rất lớn; không refactor các phần không liên quan.

### 4.3. ViewModel, policy và service

- `SupportTeamViewModel` tiếp tục sở hữu team form, membership draft và team save.
- `EmployeeCapabilityViewModel/Service` tiếp tục sở hữu capability CRUD, uniqueness, lineage và effective period.
- `TeamMemberEligibilityPolicy` tiếp tục là policy thuần lọc employee active theo capability active/effective, Region của team, Domain và Specialization.
- Workspace không tạo repository và không ghi SharePoint trực tiếp.
- Không tạo một “service tổng” ghi đồng thời hai aggregate. Hai thao tác capability và membership có lifecycle/audit khác nhau và SharePoint không cung cấp transaction xuyên list.

## 5. Thiết kế giao diện

### 5.1. Header và chuyển chế độ

Tab cấp cao có nhãn `Nhóm và năng lực`. Ngay dưới header là control chuyển hai chế độ:

- `Theo nhóm`;
- `Toàn bộ năng lực`.

Control phải có keyboard navigation, trạng thái selected không chỉ thể hiện bằng màu, và giữ focus hợp lý khi đổi chế độ. Không lặp thêm tiêu đề `<h3>` nếu `PageLayout`/tab header đã cung cấp heading tương ứng.

### 5.2. Chế độ Theo nhóm

Desktop dùng master-detail:

- trái: danh sách Nhóm hỗ trợ, search/filter và action thêm nhóm;
- phải: chi tiết nhóm với ba section nội bộ `Thông tin nhóm`, `Thành viên và năng lực`, `Phạm vi định tuyến`.

`Thành viên và năng lực` gồm:

- Region của nhóm hiển thị read-only;
- selector phụ thuộc `Lĩnh vực → Chuyên môn`;
- số lượng ứng viên phù hợp;
- danh sách gợi ý nhân viên;
- membership draft theo `Trưởng nhóm chính`, `Thành viên chính`, `Thành viên dự phòng`;
- capability summary của từng người: Chuyên môn, cấp hỗ trợ, khu vực, vai trò năng lực và dự án nếu có;
- action phụ `Bổ sung năng lực` khi không có người phù hợp hoặc người dùng cần cập nhật capability.

Technology có thể xuất hiện như thông tin taxonomy phụ thuộc nhưng không được trình bày như chứng nhận năng lực, vì `TSS_EmployeeCapabilities` không lưu Technology.

### 5.3. Chế độ Toàn bộ năng lực

Giữ khả năng quản trị xuyên nhóm của ma trận hiện có:

- tìm kiếm nhân sự;
- bộ lọc Domain → Specialization, Region, CapabilityRole và trạng thái;
- DataTable trên desktop/tablet với `scrollMode="page"`;
- card list trên mobile;
- thêm, sửa, kích hoạt/ngừng và xem lịch sử capability.

Khi có hơn ba tiêu chí ngoài ô tìm kiếm, desktop/tablet chỉ giữ tiêu chí chính và đưa phần còn lại vào `Bộ lọc nâng cao`; mobile dùng một nút `Bộ lọc` mở panel. Bộ lọc đang áp dụng hiển thị bằng chip có thể xóa riêng và action `Xóa tất cả`.

### 5.4. Nút, badge và nhãn

- Nút `Thêm nhóm`, `Thêm thành viên` hoặc `Bổ sung năng lực` dùng affordance của action button, không dùng nền pastel giống status badge.
- Status, TeamMemberRole và CapabilityRole dùng pill badge có text; không dùng màu làm tín hiệu duy nhất.
- Mọi label, placeholder, title và headerText mới dùng tiếng Việt đơn ngữ.
- Tên nhân viên tiếp tục ưu tiên `TSS_Employees.Title` đồng bộ từ `LST_Employees.Title` để giữ họ tên tiếng Việt có dấu.

## 6. Luồng nghiệp vụ

### 6.1. Thêm nhân viên đã có capability phù hợp

1. Người dùng mở nhóm và section `Thành viên và năng lực`.
2. Chọn Lĩnh vực, sau đó chọn Chuyên môn active.
3. Hệ thống lấy Region từ nhóm và lọc employee active có capability active, đang hiệu lực, khớp Region và Chuyên môn.
4. Người dùng chọn nhân viên và Vai trò trong nhóm.
5. Selection được thêm vào membership draft.
6. Khi người dùng lưu nhóm, hệ thống chỉ ghi team/membership qua flow hiện có.
7. Capability không bị tạo, sửa hoặc deactivate.

### 6.2. Không có capability phù hợp

1. Empty state giải thích không có nhân sự đủ điều kiện và cung cấp action `Bổ sung năng lực` nếu actor có quyền.
2. Dialog capability mở với Lĩnh vực, Chuyên môn và Region được prefill; người dùng vẫn phải chọn nhân sự và nhập các field bắt buộc còn lại: Cấp hỗ trợ, Vai trò năng lực, Project tùy chọn và hiệu lực.
3. Người dùng xác nhận lưu capability rõ ràng.
4. Sau khi tạo thành công, workspace refresh capability snapshot, lọc lại ứng viên và cho phép thêm nhân viên vào membership draft.
5. Membership chỉ được ghi khi người dùng lưu nhóm.

Không cung cấp nút “thêm nhanh” bỏ qua các field của `ADM-BR-11`.

### 6.3. Sửa hoặc xóa membership

- Đổi Vai trò trong nhóm chỉ cập nhật membership.
- Gỡ nhân viên khỏi nhóm chỉ gỡ/deactivate membership theo flow hiện có.
- Không tự sửa hoặc ngừng capability khi đổi/gỡ membership.
- Nếu capability của thành viên trở nên inactive/hết hiệu lực, UI đánh dấu người đó không còn phù hợp và yêu cầu Điều phối xử lý; không tự động xóa khỏi nhóm.

## 7. Trình tự lưu và partial failure

Không có transaction xuyên `TSS_EmployeeCapabilities` và `TSS_TeamMembers`. Trình tự bắt buộc:

1. Nếu cần capability mới, lưu capability trước.
2. Chỉ sau khi capability thành công mới refresh snapshot và cho phép đưa nhân viên vào membership draft.
3. Membership được lưu trong thao tác Lưu nhóm riêng.

Hành vi lỗi:

- Capability thất bại: không thay membership draft, giữ dialog và dữ liệu nhập để sửa/thử lại.
- Capability thành công nhưng membership thất bại: giữ capability vì đó là dữ liệu nhân sự hợp lệ độc lập; hiển thị lỗi membership và cho phép thử lại Lưu nhóm.
- Membership thành công nhưng refresh capability thất bại: không rollback membership; hiển thị cảnh báo dữ liệu capability chưa làm mới và action thử lại.
- Conflict/duplicate capability: không tạo row thứ hai; hướng người dùng tới record hiện hữu để sửa hoặc kích hoạt lại.
- Xóa membership thất bại: giữ người trong danh sách và không hiển thị trạng thái thành công giả.

Mỗi mutation hiển thị disabled/loading feedback ngay lập tức và ngăn submit lặp.

## 8. Loading, empty, error và validation

- Lỗi tải danh sách nhóm không làm hỏng chế độ `Toàn bộ năng lực`.
- Lỗi tải capability không ngăn xem thông tin nhóm, nhưng section chọn thành viên phải fail closed: không fallback employee không qua kiểm tra năng lực.
- Lỗi taxonomy khóa selector phụ thuộc và có `Thử lại`.
- Empty state phân biệt: chưa có nhóm, nhóm chưa có thành viên, chưa chọn chuyên môn, không có ứng viên phù hợp và chưa có capability toàn hệ thống.
- Form capability có visible labels, local field error, validation summary khi nhiều field sai, disabled/loading submit và giữ dữ liệu khi server lỗi.
- Form team tiếp tục kiểm tra đúng một Primary Leader, không trùng thành viên giữa ba vai trò và chỉ dùng nhân sự active.
- Error/status thay đổi động được announce phù hợp qua `aria-live` mà không gây đọc lặp không cần thiết.

## 9. Responsive và accessibility

### 9.1. Desktop — `>= 1025px`

- Master list và detail hiển thị hai cột.
- Unified toolbar dùng `flexWrap`, `gap: 12px`; action dạt phải và tự xuống hàng khi thiếu chỗ.
- DataTable capability dùng page scrolling; không tạo scroll container lồng nhau không cần thiết.

### 9.2. Tablet — `769–1024px`

- Danh sách nhóm thu gọn; sau khi chọn nhóm, detail dùng toàn chiều rộng.
- Control chuyển chế độ và filter wrap, không gây horizontal scroll.
- Action quan trọng vẫn có label, không rút gọn thành icon-only nếu làm mất nghĩa.

### 9.3. Mobile — `<= 768px`

- Dùng luồng danh sách nhóm → chi tiết nhóm với nút quay lại dự đoán được.
- Form thêm thành viên/capability mở full-screen panel hoặc dialog phù hợp.
- Ma trận dùng card list, không ép bảng rộng hoặc cuộn ngang.
- Mobile chỉ giữ search và nút `Bộ lọc`; filter panel chứa toàn bộ selector.
- Control tương tác có vùng bấm tối thiểu 44×44 px, focus visible và không phụ thuộc hover.

Checkpoint bắt buộc: 375px, 768px, 900px, 1024px và 1440px.

## 10. RBAC và audit

- Tab/chế độ chỉ hiển thị theo access contract hiện có; React chỉ render action do ViewModel/access contract cung cấp.
- Team và capability tiếp tục dùng quyền `adm.team.manage` hiện hành; không tạo Permission Action mới trong phạm vi này.
- Actor chỉ có quyền đọc thấy summary phù hợp nhưng không thấy action mutation.
- Capability mutation và membership mutation tiếp tục ghi audit/version history độc lập.
- Partial failure không được ghi audit giả cho thao tác chưa thành công.

## 11. Kế hoạch kiểm thử ở mức thiết kế

### 11.1. Domain và service

- `TeamMemberEligibilityPolicy`: employee/capability active, effective period, Region, Domain, Specialization và fail-closed khi snapshot lỗi.
- `EmployeeCapabilityService`: uniqueness, inactive record, required fields, lineage và partial failure message.
- `SupportOrganizationService`: membership role, single leader, duplicate member và không mutation capability.

### 11.2. ViewModel và component

- Điều hướng một tab và hai chế độ; default/deep link/legacy redirect.
- Chế độ này lỗi không làm hỏng chế độ còn lại.
- Filter Domain → Specialization và refresh candidate sau capability create.
- Existing-capability flow chỉ lưu membership.
- Missing-capability flow yêu cầu explicit create và đủ field.
- Capability thành công/membership thất bại giữ capability và cho phép retry.
- Gỡ membership không gọi capability mutation.
- Phân biệt rõ Vai trò trong nhóm và Vai trò năng lực.
- Loading, empty, error/retry, validation summary và focus restoration.

### 11.3. Responsive và accessibility

- Layout checkpoint tại mobile/tablet/desktop theo mục 9.
- Keyboard navigation cho mode switch, master-detail, dialog và action.
- Không có horizontal overflow ngoài vùng được thiết kế có chủ đích.
- Accessible name cho icon-only control, status có text, contrast/focus đạt chuẩn hiện hành.

Focused Jest phải dùng local binary và đúng test path; SharePoint/repository suites chạy `--runInBand`. Sau focused tests, chạy type-check/build theo pipeline hiện có. Implementation task phải gọi GitNexus `detect_changes` trước khi đề xuất commit.

## 12. Rủi ro và biện pháp

- **Nhầm capability với trách nhiệm riêng trong team:** dùng nhãn và helper text rõ; không persist Specialization trên membership.
- **Component tiếp tục phình lớn:** tách đúng `TeamMemberCapabilitySection`, không nhồi thêm logic vào `SupportTeamMasterDetailPanel`.
- **Hai nguồn state không đồng bộ:** sau capability mutation phải refresh snapshot dùng cho eligibility; mutation membership không cache capability mới giả định.
- **Bookmark cũ bị hỏng:** normalize `tab=capabilities` sang route canonical mới.
- **Người dùng hiểu Technology là chứng nhận:** không dùng Technology làm tiêu chí capability nếu contract chưa lưu quan hệ này.
- **Partial failure gây hiểu nhầm:** thông báo rõ thao tác nào đã thành công, thao tác nào cần retry; không rollback capability hợp lệ.

## 13. Tiêu chí nghiệm thu

1. ADM chỉ hiển thị một tab cấp cao `Nhóm và năng lực` cho phạm vi Nhóm hỗ trợ/Ma trận năng lực.
2. Người dùng chuyển được giữa `Theo nhóm` và `Toàn bộ năng lực` trong cùng tab, có deep link và back behavior nhất quán.
3. Trong nhóm, chọn Lĩnh vực → Chuyên môn chỉ gợi ý nhân viên có capability active/effective và khớp Region.
4. Phân bổ nhân viên đã đủ capability chỉ ghi membership.
5. Bổ sung capability là một thao tác xác nhận riêng, đủ field và được refresh trước khi chọn membership.
6. Xóa membership không làm thay đổi capability.
7. Một nhân viên có nhiều capability hoặc thuộc nhiều nhóm vẫn hiển thị đúng.
8. Loading, empty, error/retry, validation và partial failure đúng các mục 7–8.
9. Giao diện đạt checkpoint responsive và accessibility tại mục 9 và 11.
10. Không có migration, field/list mới hoặc thay đổi Ticket/routing production ngoài phạm vi.

## 14. Bàn giao thiết kế

Implementation plan phải chia thay đổi thành các lát review được: điều hướng/workspace, tách section, flow ứng viên, explicit capability creation, error handling, responsive và test. Không stage, commit, push hoặc provision SharePoint nếu người dùng chưa yêu cầu rõ trong một bước riêng.
