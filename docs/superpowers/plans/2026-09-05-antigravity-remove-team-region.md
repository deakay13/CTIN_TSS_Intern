# Prompt cho Antigravity: bỏ Khu vực nhóm khỏi cấu hình và điều kiện phân công

Bạn đang triển khai trong repository `C:\Users\ASUS\Documents\company-project\ctin-tss`.

Người dùng đã chốt phương án dưới đây. Hãy đọc code hiện tại, trình bày ngắn phạm vi sẽ sửa, rồi triển khai và kiểm chứng đến khi hoàn thành. Kết quả cần là code chạy được và bằng chứng kiểm thử, không dừng ở đề xuất. Không hỏi lại việc có nên bỏ Khu vực nhóm.

**Goal:** Nhóm hỗ trợ không còn một Khu vực cấu hình bắt buộc hay ràng buộc nhận ticket theo `team.region`; khả năng xử lý từng ticket được xác định từ thành viên và bản ghi năng lực phù hợp của họ.

**Architecture:** Giữ `Page/Component → ViewModel → Service → Repository`; đặt quy tắc lựa chọn và định tuyến trong policy/service. Cột Region của nhóm cũ chỉ được giữ để tương thích dữ liệu, không dùng làm điều kiện phân công. Khu vực ticket và Khu vực hỗ trợ trong năng lực nhân viên tiếp tục có hiệu lực.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Gulp, Jest.

**Spec:** Các quy tắc trong mục 1 của prompt này là quyết định mới được phê duyệt. Chúng thay thế riêng những nội dung phụ thuộc Khu vực nhóm trong `docs/superpowers/specs/2026-09-04-adm-team-capability-unified-workspace-design.md`; giữ các hành vi khác theo code hiện tại.

## 1. Quy tắc nghiệp vụ đã chốt

1. Khu vực ticket thể hiện nơi phát sinh nhu cầu hỗ trợ. Tiếp tục dùng nguồn dữ liệu và thứ tự ưu tiên đang có: khu vực dự án, sau đó khu vực khách hàng khi thiếu. Không đổi khu vực ticket theo người hoặc nhóm được chọn.
2. Nơi làm việc/địa bàn HRM của nhân viên chỉ mô tả nhân sự. Người làm ở Miền Bắc vẫn được xử lý ticket Miền Nam khi có năng lực hỗ trợ phù hợp.
3. Khu vực trong bản ghi năng lực vẫn là phạm vi hỗ trợ của năng lực đó. Không xóa trường này, không tự đổi mọi năng lực thành Toàn quốc và không bỏ điều kiện khớp khu vực của ticket.
4. Nhóm quản lý thành viên và chịu trách nhiệm ticket. Tên nhóm, nơi đặt nhóm và Region lịch sử của nhóm không giới hạn nơi nhóm được nhận ticket.
5. Nhóm được xét cho ticket khi đang hoạt động và có ít nhất một thành viên đang hoạt động với bản ghi năng lực còn hiệu lực, đúng Chuyên môn/Lĩnh vực, khớp Khu vực ticket và các ràng buộc Dự án đang áp dụng. Giữ các điều kiện khác của hệ thống hiện tại.
6. Các điều kiện phải cùng thỏa mãn trên một bản ghi năng lực hợp lệ của cùng một nhân viên. Không ghép Khu vực của người/bản ghi này với Chuyên môn hoặc Dự án của người/bản ghi khác để tạo ra một khả năng xử lý không tồn tại.
7. Khi cấu hình thành viên nhóm, bỏ việc so khớp với Khu vực nhóm. Giữ điều kiện nhân viên hoạt động, năng lực hoạt động/còn hiệu lực và các quy tắc thành viên hiện hành; không tự mở rộng sang cho phép mọi nhân viên chưa có năng lực vào nhóm.
8. Khi đã chỉ định một người xử lý, chỉ coi chính người đó hợp lệ nếu họ thuộc nhóm và có năng lực phù hợp ticket. Một người khác trong nhóm có năng lực không làm người được chỉ định tự động hợp lệ.

Ví dụ nghiệm thu: nhóm cũ lưu Region = Miền Bắc, thành viên An làm tại Hà Nội nhưng có năng lực Mạng tại Miền Nam. Nhóm và An phải được xét hợp lệ cho ticket Mạng tại Miền Nam. Nếu An chỉ có năng lực Mạng tại Miền Bắc thì An không hợp lệ cho ticket đó, dù nhóm không còn giới hạn khu vực.

## 2. Phạm vi và ràng buộc

- Đọc `AGENTS.md`, các hướng dẫn áp dụng cho file đích và `.agents/rules/*.md` trước khi sửa.
- Tái sử dụng UI/hook/token hiện có. `src/core` chỉ được đọc. Không thêm thư viện, nâng Node/React/TypeScript, đổi build tool, lockfile, `.gitignore`, cấu hình đóng gói hoặc manifest ngoài yêu cầu.
- Giữ UI tiếng Việt, tên nhân viên có dấu từ HRM, responsive mobile <= 768px, tablet 769–1024px, desktop >= 1025px. Có checkpoint cả ba nhóm kích thước.
- Giữ quyền quản trị, RBAC, DataScope và quyền truy cập ticket. Năng lực xử lý không thay thế quyền xem/sửa ticket.
- Giữ tab chung Nhóm và năng lực, điều hướng URL cũ, hai chế độ Theo nhóm/Toàn bộ năng lực, luồng Bổ sung năng lực và bản nháp thành viên.
- Việc bỏ toàn bộ bộ lọc Lĩnh vực/Chuyên môn/Công nghệ và thiết kế lại form ticket cho hai thứ tự nhập là công việc riêng. Trong task này chỉ gỡ phụ thuộc vào Khu vực nhóm ở các luồng đang tồn tại; không thêm màn hình, chế độ, quyền hoặc quy trình phân công ngoại lệ.
- Không khôi phục các trường Level/Vai trò/Dự án đã được thay đổi hoặc ẩn bởi công việc khác. Kiểm tra code hiện tại, không dùng giao diện cũ trong lịch sử làm yêu cầu mới.
- Đọc `git status --short` trước khi làm, giữ mọi thay đổi có sẵn. Không tự chạy `git add`, `commit`, `push`, reset, tạo PR hoặc triển khai SharePoint.
- Không xóa cột SharePoint, không chạy migration/bulk update, không sửa trực tiếp dữ liệu thật.

## 3. Khám phá và điểm vào đã xác minh

Dùng GitNexus nếu môi trường có công cụ đó: `list_repos` trước, chọn repo đúng đường dẫn và truyền `repo: "ctin-tss"` cho query/context/impact. Kiểm tra upstream trước thay đổi symbol. Nếu không có công cụ, dùng `rg` và đọc caller trực tiếp, ghi rõ giới hạn; không dừng triển khai chỉ vì thiếu GitNexus.

Lúc soạn prompt, index GitNexus cũ hơn HEAD 52 commit và chưa nhận diện `TeamMemberCapabilitySection`. Danh sách dưới đây đã được đối chiếu bằng file thực tế; phải kiểm tra lại với checkout đang thực thi. Không coi kết quả không có caller của index cũ là bằng chứng không có ảnh hưởng.

Các đường dẫn dưới đây tương đối so với repository:

**Cấu hình và thành viên nhóm**

- `src/features/supportOrganization/domain/models/SupportTeam.ts`
- `src/features/supportOrganization/domain/policies/TeamMemberEligibilityPolicy.ts`
- `src/features/supportOrganization/ui/viewModels/SupportTeamViewModel.ts`
- `src/features/supportOrganization/ui/components/SupportTeamMasterDetailPanel.tsx`
- `src/features/supportOrganization/ui/components/TeamMemberCapabilitySection.tsx`
- `src/features/supportOrganization/ui/components/EmployeeCapabilityQuickCreateDialog.tsx`
- `src/features/supportOrganization/ui/components/EmployeeCapabilityFormDialog.tsx`

**Định tuyến và tổng hợp năng lực**

- `src/features/supportOrganization/domain/policies/TeamRoutingProfilePolicy.ts`
- `src/features/supportOrganization/domain/policies/TeamMemberRoutingPolicy.ts`
- `src/features/supportOrganization/domain/policies/TeamRoutingCoveragePolicy.ts`
- `src/features/supportOrganization/domain/models/TeamRoutingProfile.ts`
- `src/features/supportOrganization/services/RoutingService.ts`
- `src/features/supportOrganization/ui/components/TeamRoutingCoveragePanel.tsx`
- `src/features/supportRuntime/modules/AdmTicketRoutingGateway.ts`
- `src/features/tickets/services/policies/TicketRoutingContextPolicy.ts`
- `src/features/tickets/viewmodels/useTicketAssignmentVM.ts`

**Dữ liệu và consumer ngoài ADM cần rà soát**

- `src/features/supportOrganization/repositories/ISupportTeamRepository.ts`
- `src/features/supportOrganization/repositories/SharePointSupportTeamRepository.ts`
- `src/features/supportOrganization/repositories/mocks/SupportTeamRepositoryMock.ts`
- `src/features/supportRuntime/modules/SharePointSlaRecipientResolver.ts`
- `src/features/supportRuntime/modules/SharePointSlaTicketReader.ts`
- `src/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.ts`

Không sửa mọi file chỉ vì có tên trong danh sách. Dùng tìm kiếm toàn repo để xác định consumer thật và chỉ sửa nơi cần thiết.

## 4. Các phần triển khai

### A. Tương thích dữ liệu nhóm

- [ ] Đọc `.docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json` trước khi thay đổi mapping/payload.
- [ ] Schema snapshot hiện tại ghi `TSS_SupportTeams.Region`: Choice, `required: false`, `defaultValue: null`. Vì vậy nhóm mới không cần ghi Region; không bù bằng Miền Bắc hay Toàn quốc. Nếu schema môi trường thực tế khác, báo rõ khác biệt, không tự đổi schema hoặc bịa giá trị mặc định.
- [ ] Cho phép model nhóm không có Region. Có thể giữ thuộc tính optional với chú thích legacy/deprecated để đọc nhóm cũ, tránh thay đổi rộng các contract không liên quan.
- [ ] Khi map nhóm không có Region, bỏ fallback hiện tại sang Miền Bắc. Region cũ nếu có phải đọc được và không bị diễn giải thành quy tắc hiện hành.
- [ ] Create mới và update thông tin/thành viên nhóm qua luồng này không gửi Region trong payload. Edit nhóm cũ không xóa, đặt null hoặc ghi đè Region lịch sử.
- [ ] Đồng bộ mock/service/type contract thực sự liên quan, kiểm thử create không Region và update giữ nguyên dữ liệu cũ.

### B. Eligibility và định tuyến

- [ ] Trong `TeamRoutingProfilePolicy.evaluate`, bỏ điều kiện so sánh `team.region` với `context.region`; giữ chặn nhóm ngừng hoạt động. Không bỏ kiểm tra context/quan hệ Lĩnh vực–Chuyên môn trong `resolveContext`.
- [ ] Trong `RoutingService`, giữ bước `TeamMemberRoutingPolicy.evaluate` và tập `eligibleMemberIds`. Một nhóm vượt qua kiểm tra trạng thái chưa có nghĩa nhóm đủ năng lực nhận ticket.
- [ ] Giữ `TeamMemberRoutingPolicy` so sánh `capability.region` với `context.region`, cùng điều kiện hoạt động, hiệu lực, Chuyên môn và Dự án hiện tại. Không dùng HRM region hay legacy team region thay cho capability region.
- [ ] Trong `SupportTeamViewModel`, bỏ Region khỏi bản nháp và các payload nhóm; bỏ việc tự xóa thành viên vì đổi Region. `getEligibleEmployees`/`saveTeam` không tự truyền Region nhóm vào policy.
- [ ] Khi không có điều kiện khu vực trong ngữ cảnh cấu hình nhóm, policy phải xét năng lực ở mọi khu vực. Nếu policy còn được caller khác truyền một bộ lọc khu vực tường minh, không xóa nghĩa của bộ lọc đó bằng thao tác thay thế hàng loạt.
- [ ] Giữ fail-closed khi chưa tải được năng lực cần để xác minh, giữ bản nháp khi retry, không coi lỗi mạng là không có năng lực hoặc là đủ điều kiện.
- [ ] Sửa các thông báo lỗi/match reason kiểu “Nhóm có cùng Khu vực”, “khớp Khu vực của nhóm”. Thông báo routing phải mô tả năng lực thành viên khớp yêu cầu ticket.
- [ ] Phân biệt `team.region` với rule `TeamScope.scopeType = Region`: task này bỏ thuộc tính nhóm làm ràng buộc, không tự xóa dữ liệu rule hoặc thay đổi chính sách xếp hạng tường minh của quản trị viên. Bảo đảm không còn bước loại nhóm chỉ dựa trên Region lịch sử.

Một test nhỏ có thể thêm vào suite `TeamRoutingProfilePolicy.test.ts` hiện có, sử dụng fixture `team` và `taxonomy` của file đó:

```ts
it.each([
  TEAM_REGIONS.NORTH,
  TEAM_REGIONS.SOUTH,
  TEAM_REGIONS.ALL,
  undefined,
])('does not gate an active team by legacy Region %s', (legacyRegion) => {
  const context = TeamRoutingProfilePolicy.resolveContext({
    region: TEAM_REGIONS.SOUTH,
    domainKey: 'NET',
    specializationKey: 'NET-DCN',
  }, taxonomy).value!;

  expect(TeamRoutingProfilePolicy.evaluate(
    { ...team, region: legacyRegion }, [], taxonomy, context,
  ).eligible).toBe(true);

  expect(TeamRoutingProfilePolicy.evaluate(
    { ...team, region: legacyRegion, status: 'Inactive' }, [], taxonomy, context,
  ).eligible).toBe(false);
});
```

Test này chỉ kiểm tra tầng nhóm. Bắt buộc có thêm test dịch vụ/gateway để chứng minh nhân viên vẫn phải có năng lực phù hợp; không dùng test trên làm bằng chứng mọi nhóm đều được nhận mọi ticket.

### C. UI nhóm và năng lực

- [ ] Bỏ ô Khu vực trên form tạo/sửa/xem nhóm, bộ lọc danh sách nhóm theo legacy Region và badge/cột Region lịch sử của nhóm. Sắp xếp lại layout cho cân đối bằng component/token hiện có.
- [ ] Trong `TeamMemberCapabilitySection`, bỏ chip “Khu vực nhóm”, bỏ truyền region từ form nhóm vào danh sách và summary năng lực. Thành viên có năng lực ở nhiều khu vực không bị ẩn vì Region lịch sử của nhóm.
- [ ] Giữ Khu vực hiển thị trên chính năng lực nhân viên. Có thể dùng nhãn “Khu vực hỗ trợ” để rõ nghĩa, giữ mọi thao tác khác theo UI hiện tại.
- [ ] Dialog Bổ sung năng lực không nhận prefill khu vực từ nhóm, HRM hoặc legacy Region. Giữ field khu vực hỗ trợ có nhãn, bắt buộc chọn rõ; sửa năng lực cũ vẫn giữ region của bản ghi đó. Không tự lưu Toàn quốc để tránh lựa chọn.
- [ ] Giữ refresh năng lực riêng, không reload toàn bộ rồi làm mất bản nháp thành viên. Lưu năng lực thành công nhưng refresh thất bại phải báo “đã lưu, chưa làm mới được” và cho retry; không làm người dùng lưu trùng.
- [ ] Trong `TeamRoutingCoveragePolicy`, ngừng lọc capability bằng Region nhóm và bỏ `coverage.region` mang nghĩa một vùng cấu hình nhóm. UI phạm vi phải dựa vào năng lực còn hiệu lực của các thành viên hoạt động.
- [ ] Nếu hiển thị khu vực suy ra, hiển thị theo Chuyên môn từ các bản ghi thực tế hoặc ghi rõ đây là tổng hợp. Không trình bày danh sách các vùng và danh sách chuyên môn như thể mọi cặp đều hợp lệ. Ví dụ Mạng–Miền Bắc và Bảo mật–Miền Nam không đồng nghĩa Mạng–Miền Nam.

### D. Các consumer liên quan

- [ ] Gateway/form ticket hiện tại vẫn sử dụng khu vực ticket từ nguồn chuẩn trong `TicketRoutingContextPolicy`; không suy ra từ nhóm/người xử lý. Giữ contract routing và tính đúng đắn của `eligibleMemberIds` cho lựa chọn nhân viên.
- [ ] Trong catalog chọn nhóm của DataScope, bỏ description dựa vào legacy Region, có thể dùng mã/tên nhóm đã có. Giữ nguyên key định danh và ngữ nghĩa quyền của DataScope.
- [ ] Rà `SharePointSlaRecipientResolver.matchesScope`: hiện nhánh `Region` lấy vùng từ nhóm được gán. Phải thay nguồn bằng vùng của ticket để SLA không phụ thuộc Region nhóm đã bỏ.
- [ ] Mở rộng projection `SharePointSlaTicketReader` khi cần, lấy khu vực từ Project/Customer snapshot và dùng cùng thứ tự ưu tiên hiện có. Schema snapshot đã xác nhận `TSS_Tickets.ProjectSnapshotJson` và `CustomerSnapshotJson`; chưa có cột Region trực tiếp trong schema này. Đọc mapper/contract snapshot thực tế để xác minh cấu trúc JSON, không đoán trường.
- [ ] Thiếu hoặc hỏng dữ liệu khu vực ticket thì không gửi cảnh báo theo scope Region chưa xác minh; không fallback về Region nhóm và không đổi thành All. Giữ xử lý người nhận Assignee/TeamLead cùng quyền và scope đã cấu hình. Task chỉ sửa code phân giải, không gửi email thật để thử.
- [ ] Không sửa quyền theo Region, bỏ kiểm tra RBAC hay tạo phụ thuộc feature trực tiếp mới để giải quyết việc phân công liên miền. Dùng gateway/contract hoặc composition hiện có.

## 5. Tiêu chí nghiệm thu và kiểm thử

Viết/cập nhật test hành vi trước các thay đổi có ảnh hưởng nghiệp vụ, chạy test chứng minh lỗi hiện tại rồi triển khai tối thiểu. Dùng thời gian cố định trong test hiệu lực năng lực.

- [ ] Tạo, xem, sửa nhóm được mà không nhập Region; UI không còn filter/badge legacy Region.
- [ ] Payload create không có Region; payload update nhóm cũ không sửa Region cũ; map nhóm thiếu Region không tự biến thành Miền Bắc.
- [ ] Nhóm cũ Region Miền Bắc + thành viên có năng lực Mạng tại Miền Nam: được xét nhận ticket Mạng Miền Nam.
- [ ] Cùng ticket đó, thành viên chỉ có năng lực Mạng Miền Bắc: không hợp lệ. Năng lực Toàn quốc hợp lệ theo quy tắc so khớp hiện có.
- [ ] Bản ghi Mạng–Miền Bắc và Bảo mật–Miền Nam không được ghép thành Mạng–Miền Nam, kể cả chúng thuộc cùng người; cũng không được ghép giữa hai người.
- [ ] Nhóm ngừng hoạt động, thành viên ngừng hoạt động, năng lực ngừng hoạt động/chưa hiệu lực/hết hạn, sai Chuyên môn hoặc sai Dự án vẫn bị loại theo quy tắc hiện có.
- [ ] Khi chọn người A không đủ năng lực, người B trong cùng nhóm đủ năng lực không làm A xuất hiện trong `eligibleMemberIds`.
- [ ] Thêm thành viên hoạt động có năng lực ở khu vực khác Region lịch sử của nhóm không bị chặn; quy tắc không trùng vai trò và trưởng nhóm chính vẫn hoạt động.
- [ ] Bổ sung năng lực không tự điền Region từ nhóm, vẫn yêu cầu chọn khu vực; refresh không làm mất bản nháp nhóm.
- [ ] Capability coverage hiển thị được các khu vực thực tế mà không tạo tổ hợp khả năng hỗ trợ sai.
- [ ] Với SLA: ticket Miền Nam gán nhóm legacy Miền Bắc chỉ khớp scope Region Miền Nam theo nguồn ticket; thiếu/hỏng snapshot vùng không mở rộng người nhận. TeamLead vẫn là người phụ trách của nhóm được gán.
- [ ] Quyền truy cập theo Region, rule xếp hạng tường minh, điều hướng tab chung và field khu vực của năng lực không bị thay đổi ngoài yêu cầu.
- [ ] Kiểm tra giao diện ở 375px, 900px, 1440px; không tràn ngang, nhãn/input còn rõ, trạng thái loading/error/retry/empty đầy đủ.

Các suite liên quan đã tồn tại để bắt đầu:

```text
test/features/supportOrganization/domain/TeamMemberEligibilityPolicy.test.ts
test/features/supportOrganization/domain/routing/TeamRoutingProfilePolicy.test.ts
test/features/supportOrganization/domain/routing/TeamMemberRoutingPolicy.test.ts
test/features/supportOrganization/domain/routing/TeamRoutingCoveragePolicy.test.ts
test/features/supportOrganization/services/RoutingService.test.ts
test/features/supportOrganization/repositories/SharePointSupportTeamRepository.test.ts
test/features/supportOrganization/ui/SupportTeamViewModel.test.ts
test/features/supportOrganization/ui/SupportTeamMasterDetailPanel.test.ts
test/features/supportOrganization/ui/TeamMemberCapabilitySection.test.tsx
test/features/supportOrganization/ui/EmployeeCapabilityQuickCreateDialog.test.tsx
test/features/supportOrganization/ui/EmployeeCapabilityFormDialog.test.ts
test/features/supportOrganization/ui/TeamRoutingCoveragePanel.test.ts
test/features/tickets/adapters/AdmTicketRoutingGateway.test.ts
test/features/tickets/viewmodels/useTicketAssignmentVM.test.tsx
test/features/supportRuntime/modules/SharePointSlaRecipientResolver.test.ts
test/features/supportRuntime/modules/SharePointSlaTicketReader.test.ts
test/features/supportAccess/repositories/SharePointDataScopeCatalogSearchProvider.test.ts
```

Chạy Jest theo các file thực sự liên quan với `--runTestsByPath` và đường dẫn dùng dấu `/` trên Windows; chạy TypeScript và kiểm tra diff:

```powershell
.\node_modules\.bin\jest --runTestsByPath test/features/supportOrganization/domain/routing/TeamRoutingProfilePolicy.test.ts test/features/supportOrganization/domain/routing/TeamMemberRoutingPolicy.test.ts test/features/supportOrganization/services/RoutingService.test.ts --runInBand
.\node_modules\.bin\tsc --noEmit --pretty false
git diff --check
```

Mở rộng danh sách Jest sang những suite UI/repository/SLA đã sửa. Ghi lại lỗi có sẵn trước thay đổi, không sửa test nền chỉ để làm xanh. Sau khi các kiểm thử phù hợp đạt thì không lặp vô hạn hoặc chạy thêm toàn repo khi không có lý do.

Build bằng pipeline hiện có nếu môi trường cho phép. Trước khi chạy build có `gulp clean`, kiểm tra có `gulp serve`/watch đang sử dụng output chung hay không; không tự dừng server của người dùng. Nếu vướng môi trường, ghi rõ bước build chưa xác nhận và kết quả `tsc --noEmit`; không gọi TypeScript check là full build.

## 6. Bàn giao

- Báo hành vi sau thay đổi và các file đã sửa theo từng phần.
- Báo test/check đã chạy, kết quả cụ thể, lỗi nền hoặc bước chưa thể xác minh.
- Nêu rõ Region nhóm cũ được bảo toàn ở lưu trữ nhưng không dùng làm ràng buộc; Region ticket/năng lực và quyền theo Region còn nguyên ý nghĩa.
- Tóm tắt nơi đã gỡ phụ thuộc và các tham chiếu legacy còn lại có chủ đích. Nếu có consumer khác ảnh hưởng chính sách/quyền mà không thể xử lý trong phạm vi, giải thích chính xác thay vì âm thầm nới quy tắc.
- Bổ sung ghi chú quyết định vào tài liệu theo quy ước dự án; đừng sửa lại mọi tài liệu lịch sử hoặc đưa yêu cầu chưa được chốt vào code.
- Giữ thay đổi trong worktree để người dùng kiểm tra. Không commit, push, triển khai, xóa dữ liệu hay gửi thông báo thật.

## 7. Ghi nhận triển khai trực tiếp bởi Codex — 2026-09-05

- Đã bỏ Region khỏi form/filter/badge nhóm, bản nháp và payload; giữ thuộc tính model optional/deprecated để đọc dữ liệu cũ. Repository thật và mock không ghi đè Region lịch sử.
- Bỏ điều kiện Region nhóm ở định tuyến và kiểm tra xung đột chuyên môn. Giữ quy tắc xếp hạng Region tường minh, trạng thái hoạt động, năng lực, hiệu lực, dự án và danh sách người thực sự đủ điều kiện.
- Thành viên/năng lực trong nhóm không bị lọc theo Region cũ. Bổ sung năng lực chỉ nhận chuyên môn đã chọn, không prefill Region. Coverage được nhóm theo cặp chuyên môn–khu vực, không ghép chéo các năng lực.
- Điều chỉnh phần D theo code thực tế: `ITicketCustomerSnapshot`/`ITicketProjectSnapshot` hiện chỉ có id/code/name, không có Region. SLA đọc Region từ snapshot nếu có, nếu thiếu thì đọc danh mục dự án/khách hàng của ticket (dự án trước, khách hàng sau). Không dùng Region nhóm. Nếu đọc dự án thất bại thì không fallback sang khách hàng; không xác minh được thì loại người nhận theo scope Region nhưng không ẩn ticket.
- Các đọc danh mục SLA được gom theo lô tối đa 100 ID, select Id/Region và phân trang bằng getAllItems, cache chỉ trong một lần đọc trang. Không thay schema hoặc ghi dữ liệu thật. Reader vẫn phụ trách projection ticket; giữ helper trong reader để không mở rộng refactor/coupling ngoài phạm vi.
- Kiểm tra dữ liệu schema: `TSS_SupportTeams.Region` là Choice optional, không có default; `TSS_Tickets.ProjectSnapshotJson`/`CustomerSnapshotJson` là Note; CustomerId/ProjectId là lookup; Region dự án/khách hàng là Choice.
- Đã chạy 17 suite liên quan: 148 test đạt, bao gồm UI checkpoint 375/900/1440 của phần thành viên; `tsc --noEmit --pretty false` và `git diff --check` đạt. Chưa xác minh giao diện bằng trình duyệt trên SharePoint thật.
- React 17 test renderer để lại MESSAGEPORT khiến Jest chưa tự thoát; đã xác định bằng `--detectOpenHandles`, lần tổng kiểm tra dùng `--forceExit` và exit code 0. Không sửa runner/config chỉ để che cảnh báo.
- GitNexus: đã list/query/context/upstream impact; index cũ 52 commit. Runner local tự gọi npm dưới Node 18 nên analyze thất bại. Không lặp indexing; đối chiếu caller/code bằng rg và TypeScript, không coi index cũ là bằng chứng đầy đủ.
- Giữ nguyên thay đổi có sẵn ở package-solution, manifest và file ảnh đã được người dùng đánh dấu xóa. Không commit/push/deploy hoặc gửi email thật.
- Bundle cuối cùng sau mọi chỉnh sửa UI: `gulp bundle --ship --env staging` đạt, exit code 0. Không đóng gói sppkg hoặc deploy.

### File mã nguồn đã sửa

- supportOrganization/domain/models: `SupportTeam.ts`, `TeamRoutingProfile.ts`.
- supportOrganization/domain/policies: `TeamMemberEligibilityPolicy.ts`, `TeamRoutingCoveragePolicy.ts`, `TeamRoutingProfilePolicy.ts`.
- supportOrganization/repositories: `SharePointSupportTeamRepository.ts`, `mocks/SupportTeamRepositoryMock.ts`.
- supportOrganization/services: `RoutingService.ts`.
- supportOrganization/ui: `viewModels/SupportTeamViewModel.ts`, `components/SupportTeamMasterDetailPanel.tsx`, `components/TeamMemberCapabilitySection.tsx`, `components/TeamRoutingCoveragePanel.tsx`.
- supportAccess/repositories: `SharePointDataScopeCatalogSearchProvider.ts`.
- supportRuntime/modules: `SharePointSlaRecipientResolver.ts`, `SharePointSlaTicketReader.ts`.

Các đường dẫn trên tương đối với `src/features/`; cập nhật thêm 14 file kiểm thử tương ứng trong `test/features/`. Giữ Fluent UI và layout hiện có, bổ sung kiểm tra responsive theo quy tắc UI dự án.
