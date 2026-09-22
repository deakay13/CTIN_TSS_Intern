# Project Device Support Periods Implementation Plan

**Goal:** Nhập và đọc đúng các khoảng hỗ trợ thiết bị theo Project/PO, kể cả nhiều khoảng lịch sử thiếu PO lâu dài.

**Architecture:** Mở rộng `TSS_ProjectPODevices` thành nơi lưu liên kết và khoảng hỗ trợ. Policy thuần quyết định định danh và cập nhật; repository chỉ đọc/ghi; service điều phối import; ViewModel cung cấp dữ liệu cho UI. Giữ Device dùng chung theo serial nhưng ngừng ghi ngày toàn cục từ import.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Jest, SharePoint REST và script Chrome Console.

**Spec:** [Ngày hỗ trợ theo Project, PO và khoảng lịch sử](../specs/2026-09-21-project-device-support-periods-design.md).

**Tiến độ 21/09/2026:** Đã triển khai code local cho schema script, policy/upsert, import, preview/audit, Project detail và nguồn khoảng hỗ trợ trên Ticket form. Bộ regression mục tiêu: 739 tests / 112 suites đạt; SPFx build và TypeScript đạt. [Runbook và các cổng còn lại](2026-09-21-project-device-support-periods-rollout.md). Chưa đánh dấu toàn bộ checklist hoàn tất: chưa apply/deploy/import trên TestSite hoặc production, chưa kiểm tra giao diện thật và chưa đối soát lại báo cáo live sau import. File DB 4 có 44 dòng ngày hỗ trợ đảo cần xử lý riêng.

Thực hiện từng task theo checkbox, đọc spec trước khi triển khai. Plan không cấp quyền commit, deploy hoặc ghi SharePoint production. Giữ thay đổi trong worktree để kiểm tra; không bắt buộc dùng subagent.

## Ràng buộc chung

- Đọc `AGENTS.md`, `coding-task-runner`, quy tắc dự án và schema tham chiếu trước triển khai.
- Giữ thay đổi đang có của người dùng; ghi nhận baseline test/build trước sửa.
- Không sửa `src/core`, thêm dependency, sửa lockfile, `.gitignore`, cấu hình đóng gói hoặc SRS ngoài phạm vi.
- PO có thể trống lâu dài. Không tạo PO giả, ghép các khoảng hoặc lấy ngày lớn nhất đại diện.
- Có PO: khóa hiện tại `<ProjectPOId>|<DeviceId>`. Không PO: `legacy|<ProjectId>|<DeviceId>|<start hoặc none>|<end hoặc none>`.
- Bảo toàn ngày trống và khoảng riêng; chỉ ghi đè ngày khi xác định đúng liên kết có PO.
- ProjectPO giữ ngày PO riêng; Vendor vẫn thuộc Device.
- Truy vấn trang 500 item, theo nextLink, lookup expand một cấp; giữ retry 429 và concurrency giới hạn.
- UI kiểm tra tại 600px, 900px, 1280px; giữ loading/error/retry/empty và accessible names.

## Điểm cần kiểm tra kỹ

1. Ngày trống ở hai dòng khác nhau không được ghép thành một khoảng giả — task 2 và 4.
2. Chạy lại sau lỗi giữa chừng hoặc hai lần ghi đồng thời không nhân bản khoảng — task 3 và 8.
3. PO được bổ sung sau không tự xóa lịch sử thiếu PO — task 4 và 5.
4. Đã có liên kết nhưng ngày trống không fallback ngày toàn cục — task 6 và 7.
5. Schema chuyển đổi dở dang hoặc client cũ không được ghi dữ liệu sai — task 1 và 8.

## Thứ tự và bản đồ thay đổi

Thứ tự: 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8. Task 1 chỉ chuẩn bị script/test local; apply trên tenant nằm ở task 8.

| Task | Trách nhiệm chính |
| --- | --- |
| 1 | Script migration và kiểm tra schema |
| 2 | Contract, khóa, chuẩn hóa và validation khoảng ngày |
| 3 | Persistence liên kết có/không PO |
| 4 | Điều phối import, bỏ ngày chuẩn toàn cục theo serial |
| 5 | Preview, đối soát, báo cáo và lịch sử import |
| 6 | Đọc và hiển thị khoảng hỗ trợ trong Project |
| 7 | Rà soát consumer ngày, đặc biệt Ticket |
| 8 | Regression, dữ liệu thực, TestSite và runbook production |

## Task 1: Migration bổ sung ngày và Project trên liên kết

**Files:** sửa `scripts/sharepoint/migrate-project-po-device-schema.js`, `test/scripts/sharepoint/ProjectPoDeviceSchemaMigration.test.ts`; tạo `scripts/sharepoint/migrate-project-device-support-periods.js` và `test/scripts/sharepoint/ProjectDeviceSupportPeriodMigration.test.ts`.

Script mới dành cho nâng cấp dữ liệu đã chạy giai đoạn 1. Script cũ phải được cập nhật target schema để không bật lại required PO hoặc tạo schema cũ trong lần chạy sau.

- [ ] Ghi baseline `git status --short`; đọc cả hai schema list liên quan và pattern script console đã hoạt động.
- [ ] Viết test cho: list trống; có liên kết có PO; Project thiếu; PO mồ côi; Project sai; field sai kiểu; apply một phần; chạy lại.
- [ ] Expose `migrateProjectDeviceSupportPeriods({ siteUrl, apply: false })`; kết quả có siteUrl, plan, blockers, snapshot và applied. Apply từ chối nếu blockers còn hoặc site ngoài allowlist.
- [ ] Dry-run đọc toàn bộ dữ liệu cần kiểm tra trước ghi. Snapshot chứa field settings và giá trị/ID liên kết bị tác động; cung cấp tải JSON trước apply.
- [ ] Plan thêm ProjectId optional, hai ngày optional, đổi ProjectPOId optional; backfill Project từ PO xác định; xác minh rồi bật required ProjectId. Giữ ID/khóa có PO; không sao chép ngày Device.
- [ ] Test payload lookup đơn và ngày null; test không có nested expand và không ghi gì khi dry-run.
- [ ] Chạy `npm test -- --runInBand test/scripts/sharepoint/ProjectPoDeviceSchemaMigration.test.ts test/scripts/sharepoint/ProjectDeviceSupportPeriodMigration.test.ts`.

## Task 2: Contract và policy khoảng hỗ trợ

**Files:** sửa `src/features/supportImport/models/IProjectPoImport.ts`, `services/ProjectPoImportPolicy.ts`; tạo `services/ProjectDeviceSupportPeriodPolicy.ts` và `test/features/supportImport/services/ProjectDeviceSupportPeriodPolicy.test.ts` (đường dẫn services thuộc supportImport).

Contract dùng chung trong feature:

```ts
export interface IProjectDeviceSupportPeriodInput {
  projectId: number;
  projectPoId?: number;
  deviceId: number;
  supportStartAt?: string;
  supportEndAt?: string;
}
// Thêm vào assignment hiện có: projectPoId optional, hai ngày optional, key.
// Policy mới:
// projectDeviceSupportPeriodKey(input: IProjectDeviceSupportPeriodInput): string
```

- [ ] Test khóa với PO không đổi khi ngày đổi; legacy khác cặp ngày sinh khóa khác; ngày tương đương UTC/Vietnam sinh cùng khóa; reject ID không hợp lệ.
- [ ] Tái sử dụng `ProjectSharePointDate.ts` để chuẩn hóa; ngày đầu sau ngày cuối là lỗi, một đầu trống được phép.
- [ ] Test có PO: gom theo Project–PO–serial, nhiều giá trị không trống khác nhau của cùng trường bị conflict. Không PO: giữ từng cặp nguyên bản, không ghép hai dòng thiếu ngày.
- [ ] Bỏ luật `DeviceAssignedToAnotherPo` trong validation đang áp giới hạn một PO mỗi Device/Project; giữ kiểm tra PO thuộc Project.
- [ ] Chạy `npm test -- --runInBand test/features/supportImport/services/ProjectDeviceSupportPeriodPolicy.test.ts test/features/supportImport/services/ProjectPoImportPolicy.test.ts`.

## Task 3: Repository upsert khoảng hỗ trợ

**Files:** sửa `src/features/supportImport/repositories/ProjectPoDeviceImportRepository.ts`, `ProjectImportPreviewRepository.ts` và hai test repository tương ứng.

Đổi `ensureAssignment` nhận `IProjectDeviceSupportPeriodInput`, trả `{ id: number; created: boolean; updated: boolean }`; `getAssignments(projectId)` trả đầy đủ key, Project, PO optional, Device, hai ngày và IsActive.

- [ ] Test query lấy `ProjectId/Id`, `ProjectPOId/Id`, `DeviceId/Id` với expand một cấp, filter Project trực tiếp; phân trang gồm cả dòng PO null.
- [ ] Test create legacy ghi `ProjectIdId`, `DeviceIdId`, `ProjectPOIdId: null`, ngày hoặc null và khóa legacy.
- [ ] Test existing PO link: Excel khác ghi patch đúng ngày; Excel trống không xóa; ngày tương đương không patch; mismatch Project/Device/PO báo lỗi.
- [ ] Test existing legacy key không sửa các khoảng khác; quy tắc tái kích hoạt bản ghi giữ hành vi hiện hữu và báo kết quả chính xác.
- [ ] Khóa nội bộ theo key; nếu SharePoint báo unique collision thì đọc lại xác minh đúng identity, không nuốt lỗi 400 khác. Ghi ngày dùng optimistic concurrency hoặc đối soát lại khi ETag đổi để tránh cập nhật mù dữ liệu vừa thay đổi.
- [ ] Chạy `npm test -- --runInBand test/features/supportImport/repositories/ProjectPoDeviceImportRepository.test.ts test/features/supportImport/repositories/ProjectImportPreviewRepository.test.ts`.

## Task 4: Import theo khoảng và ngừng ghi ngày Device

**Files:** sửa `src/features/supportImport/services/ProjectDataImportService.ts`, `ProjectDeviceSourcePolicy.ts`, `ProjectImportPlan.ts`, `repositories/ProjectDataImportRepository.ts`, `models/IProjectDataImportDependencies.ts`, `src/webparts/tss/composition/modules/createProjectDataImportDependencies.ts`; test các service/repository tương ứng.

- [ ] Test repository Device không gửi SupportStartAt/SupportEndAt ở cả create/update, không ảnh hưởng Vendor và định danh Device.
- [ ] Bỏ chuẩn hóa ngày hỗ trợ toàn cục theo serial trong source policy; giữ nguyên cặp ngày mỗi dòng tới policy task 2.
- [ ] Sau resolve Project/Device, luôn gọi ensureAssignment; chỉ resolve PO nếu có. Truyền Project và hai ngày từ đúng dòng/kết quả canonical trong phạm vi PO.
- [ ] Test hai khoảng legacy, hai Project cùng serial, hai PO cùng Device, dòng trùng và đổi thứ tự; Device tạo một lần nhưng liên kết đúng số lượng.
- [ ] Test bổ sung PO sau tạo liên kết mới, không chuyển/xóa legacy. Test thất bại sau một số ghi thành công rồi retry không tạo trùng.
- [ ] Giữ lỗi Project/PO độc lập; không mặc định toàn bộ 3.298 dòng được nhập nếu còn lỗi khác.
- [ ] Chạy `npm test -- --runInBand test/features/supportImport/services/ProjectDataImportService.test.ts test/features/supportImport/services/ProjectDeviceSourcePolicy.test.ts test/features/supportImport/services/ProjectImportPlan.test.ts test/features/supportImport/repositories/ProjectDataImportRepository.test.ts`.

## Task 5: Preview, đối soát và báo cáo cùng nguồn dữ liệu

**Files:** sửa `src/features/supportImport/services/ProjectImportComparison.ts`, `ProjectImportPreviewService.ts`, `ProjectDeviceAuditService.ts`, `ProjectDeviceAuditReportGroups.ts`, `ProjectDeviceAuditWorkbook.ts`, `ProjectPoImportSummary.ts`, `ProjectImportHistoryService.ts`, `models/IProjectImportComparison.ts`, `components/ProjectImportComparisonTable.tsx`, `pages/ProjectDataImportPage.tsx`, `viewmodels/useProjectDataImportVM.ts`; test tương ứng.

- [ ] Preview dùng assignment của đúng Project/PO/khoảng, không so với ngày Device để kết luận ghi đè.
- [ ] Test nhãn thêm khoảng legacy, đã tồn tại, cập nhật PO, thiếu ngày và PO bổ sung trong khi còn legacy; confirmation nói đúng đích cập nhật.
- [ ] Test audit không đưa khoảng hợp lệ vào Cần xử lý; conflict thật có đủ tất cả dòng và giá trị; số thiết bị unique tách số khoảng.
- [ ] Cập nhật tổng hợp lịch sử có số khoảng tạo/cập nhật/đã tồn tại/thất bại, giữ khả năng đọc lịch sử cũ không có các field mới.
- [ ] Test parser/preview không hợp nhất hai dòng legacy chỉ vì cùng Project–serial; bảng và báo cáo giữ nhận diện khoảng.
- [ ] Điều chỉnh fixture Page sang importPlan thực tế; xác định lại các test lỗi đã ghi nhận ở lượt trước, không xóa assertion để làm xanh test.
- [ ] Kiểm tra UI 600/900/1280px, keyboard và message không hiển thị payload SharePoint thô.
- [ ] Chạy `npm test -- --runInBand test/features/supportImport`.

## Task 6: Hiển thị khoảng hỗ trợ trong Project

**Files:** sửa `src/features/supportCatalog/models/IProjectPo.ts`, `repositories/ProjectPoRepository.ts`, `services/ProjectPoService.ts`, `components/ProjectManager/ProjectPoList.tsx`, `ProjectDetailPanel.tsx`; tạo `components/ProjectManager/ProjectDeviceSupportPeriodList.tsx` và test cùng tên dưới `test/features/supportCatalog/components/`.

- [ ] Repository đọc tất cả liên kết theo Project, bao gồm PO null; domain trả mảng khoảng có ID, Device, PO optional, hai ngày, nguồn dữ liệu.
- [ ] Service trả nguồn `relation` nếu có bản ghi; chỉ trả `legacy-device` khi không có bản ghi cho đúng ngữ cảnh. Test relation có ngày null không fallback.
- [ ] Hiển thị nhóm theo thiết bị/PO và tất cả khoảng; nhãn Không có PO — dữ liệu lịch sử; số thiết bị đếm unique.
- [ ] Không suy ra còn hạn từ IsActive; không gộp khoảng chồng lấn. Fallback hiển thị rõ dữ liệu cũ chưa phân bổ.
- [ ] Test loading/error/retry/empty, nhiều khoảng và 3 breakpoint. Chạy `npm test -- --runInBand test/features/supportCatalog`.

## Task 7: Consumer ngày và cổng kiểm tra trước production

**Files đã xác định cần kiểm tra:** `src/features/tickets/adapters/sharepointAdapter/SharePointTicketCatalogGateway.ts`, `contracts/ITicketDependencyGateways.ts`, `adapters/TicketUiAdapters.ts`, `viewmodels/useTicketFormVM.ts`; `src/features/supportCatalog/repositories/ProjectDeviceLookupRepository.ts`, `AssetRepository.ts`, `helpers/AssetMapper.ts`, `helpers/VendorSupportStatus.ts`.

- [ ] Chạy tìm kiếm `SupportStartAt|SupportEndAt|supportStartAt|supportEndAt|warrantyEndAt` trong src, truy vết tất cả consumer và ghi bảng file → mục đích → nguồn/ngữ cảnh → thay đổi → test trong runbook task 8.
- [ ] Phân biệt màn hình dữ liệu Device cũ với consumer quyết định hạn hỗ trợ. Màn hình cũ phải ghi rõ nguồn cũ; không được tiếp tục tuyên bố ngày đó đại diện mọi Project.
- [ ] Với consumer cần ngày chính xác, chuyển contract sang tập khoảng theo Project/Device và PO nếu có; dùng composition để nối gateway, không import chéo feature.
- [ ] Test Ticket không lấy ngày toàn cục khi đã có quan hệ ngày trống; không chọn `.find()`/phần tử đầu hay max ngày khi có nhiều khoảng.
- [ ] Nếu consumer chưa có ngữ cảnh đủ để chọn khoảng cho quyết định nghiệp vụ, trả trạng thái chưa xác định kèm các khoảng cho hiển thị; giữ nguyên các quy tắc phân quyền/workflow khác. Nếu việc đưa trạng thái này vào luồng quyết định đòi hỏi quy tắc nghiệp vụ ngoài spec, ghi rõ quyết định còn thiếu và giữ production bị chặn cho consumer đó; không tự chọn hạn hỗ trợ.
- [ ] Chạy test gateway, adapters, ViewModel và policy đã thay đổi. Cổng hoàn thành: không còn consumer quyết định hạn hỗ trợ âm thầm dùng ngày toàn cục/đầu tiên khi có nguồn quan hệ mới.

## Task 8: Kiểm chứng dữ liệu thực và runbook rollout

**Files:** sửa `scripts/sharepoint/check-project-po-device-import.js`, test checker hiện có; tạo `docs/superpowers/plans/2026-09-21-project-device-support-periods-rollout.md`; cập nhật `.docs/knowledge/features/project-data-import-behavior.md` khi code đạt.

- [ ] Checker chỉ đọc, đối soát ID/key/Project/PO/Device/ngày, số thiết bị unique và số khoảng; hỗ trợ cả schema mới và báo rõ schema chưa đủ.
- [ ] Chạy test supportImport, supportCatalog, migration/checker và consumer bị tác động; chạy `.\node_modules\.bin\gulp build` và `git diff --check`. Lưu kết quả thật, không dùng số test lịch sử làm bằng chứng.
- [ ] Theo quy trình spreadsheet dự án, phân tích file thực dưới `.docs/spreadsheets/tasks/2026-09-21-support-period-validation/`; chỉ đọc workbook gốc. Tính số khóa dự kiến và phân loại lại 3.298 dòng, kiểm tra ba serial TUEPCTS21010 và hai lỗi CustomerWarning độc lập.
- [ ] Runbook ghi rõ script cần paste, lệnh dry-run/apply với siteUrl đầy đủ, snapshot path, thứ tự version triển khai, kiểm tra sau mỗi bước và cách tiếp tục sau lỗi.
- [ ] Khi được phép chạy TestSite: lưu snapshot, dry-run, apply migration, kiểm tra schema, triển khai bản mới, nhập fixture và file thực theo phạm vi được phép. Nhập lần hai, đối chiếu tổng bản ghi và Item ID không tăng ngoài kỳ vọng.
- [ ] Test 429, unique race, lỗi giữa chừng, PO null, ngày null và không nested expand bằng repository tests; TestSite kiểm chứng payload thực SharePoint.
- [ ] Runbook production: tạm ngừng import cũ trong cửa sổ triển khai; snapshot/preflight → migration → writer/reader mới → kiểm tra client dùng bản mới → import → đối soát. Chỉ apply production khi người dùng cho phép đúng site và TestSite đạt.
- [ ] Ghi giới hạn khôi phục: giữ snapshot và log; không hạ writer cũ khi đã có legacy rows; không xóa hàng loạt dữ liệu để rollback. Chỉ khôi phục bản ghi xác định sau đối chiếu thay đổi phát sinh.
- [ ] Bàn giao file thay đổi, bằng chứng test/build, số liệu trước/sau, consumer còn hạn chế và trạng thái từng tenant. Không đánh dấu production hoàn tất khi mới xong code.

## Điều kiện hoàn tất plan khi triển khai

- [ ] Tất cả tiêu chí nghiệm thu trong spec có bằng chứng test hoặc đối soát trực tiếp.
- [ ] Các khoảng hỗ trợ lịch sử hợp lệ nhập được và re-import không tạo trùng.
- [ ] Ngày trên liên kết được đọc đúng ngữ cảnh; ngày Device không bị import mới ghi đè.
- [ ] TestSite đạt; rollout production và giới hạn consumer được báo riêng, không lẫn với trạng thái hoàn tất code.
