# Partial Project Import Implementation Plan

> Execution: coding-task-runner, one Antigravity implementation writer; Codex owns verification and progress. No onward delegation or Git mutations. This overrides generic execution/commit examples in planning skills.

**Goal:** Cho nhập nhóm dự án hợp lệ trong tập tin có lỗi ở các nhóm khác, với phần tạm giữ minh bạch và tải lại được.

**Architecture:** Một policy thuần tạo kế hoạch từ toàn bộ nguồn và kết quả đối soát. VM giữ kế hoạch ổn định sau đối soát, service kiểm tra phần được chọn trước ghi; UI chỉ hiển thị contract. Export XLSX là service riêng, snapshot/history giữ thông tin phần tạm giữ.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, ExcelJS 4.4, Jest hiện có.

**Spec:** [Thiết kế](../specs/2026-09-07-partial-project-import-design.md).

## Global Constraints

- Chỉ src/features/supportImport và test/features/supportImport. Giữ baseline tại C:/Users/ASUS/AppData/Local/Temp/ctin-partial-import-20260907/source và test.
- src/core read-only; không thêm dependency, đổi cấu hình, schema, lockfile, Git state, ghi SharePoint thật hoặc deploy.
- Luồng Page/Component → ViewModel → Service → Repository; nhãn tiếng Việt, reuse core UI, xác nhận hành động ghi.
- Giữ lỗi thực thi riêng với tạm giữ; bảo toàn số dòng gốc; không lấy bộ lọc bảng làm đầu vào nhập.

## Task 1 — Kế hoạch nhập nhóm, thực thi và xuất phần tạm giữ

Files: tạo services/ProjectImportPlan.ts và services/ProjectImportHeldWorkbook.ts; sửa viewmodels/useProjectDataImportVM.ts, services/ProjectDataImportService.ts, models/IProjectImportComparison.ts, pages/ProjectDataImportPage.tsx, components/ProjectImportComparisonTable.tsx; các test tương ứng.

Contract dự kiến (worker có thể chọn tên tương đương nhưng giữ nghĩa):

```ts
interface IProjectImportPlan {
  eligibleRecords: IParsedProjectRecord[]; // canonical từ toàn nguồn
  heldRows: Array<{ sourceRow: number; message: string }>;
  eligibleProjectCount: number;
  heldProjectCount: number;
  comparisonRows: IProjectImportComparisonRow[]; // có khả năng nhập và lý do
}
// createProjectImportPlan(records, comparisonRows, auditIssues) -> IProjectImportPlan
// VM giữ plan sau khi parse + audit + preview đều hoàn tất.
// startImport gọi importData(plan.eligibleRecords, progress), tuyệt đối không gọi với toàn file.
```

- [ ] Viết regression test dự án A lỗi 2 ngày + B độc lập: eligible chỉ có B, held có đủ A, tổng hai phần bằng nguồn. Thêm serial mâu thuẫn xuyên nhóm, canonical từ full source, một dòng lỗi kéo theo nhóm, thiếu preview, toàn lỗi, toàn hợp lệ.
- [ ] Triển khai policy tuyến tính theo dòng/issue với Map/Set; không nhân bản danh sách lỗi toàn dự án lên từng dòng. Mã nhóm theo trim/lowercase như repository. Đối soát đủ rồi mới mở nhập; giữ guard RBAC/pending/error/replay.
- [ ] Service từ chối selection có lỗi nguồn hoặc dự án trước ghi; test mock repository không nhận lệnh ghi khi selection không hợp lệ. Giữ nguyên các giai đoạn ghi và chính sách fill-only.
- [ ] Hiển thị đủ điều kiện/tạm giữ cạnh trạng thái đối soát, lý do trong modal; số dòng/dự án trong summary và xác nhận; các nút theo canStartImport của VM. Giữ filter hiện tại để tránh thêm tiêu chí thứ tư làm đổi bố cục ngoài phạm vi.
- [ ] Export XLSX dùng bản gốc của dòng bị giữ, gồm toàn nhóm và cột truy vết; test đọc lại bằng parser thật, nội dung chuỗi có dấu bằng không thành formula. Xuất bất đồng bộ có lỗi và retry, không đổi kết quả nhập.

## Task 2 — Kết quả và lịch sử đúng phạm vi

Files: models/IProjectImportHistory.ts, services/ProjectImportSnapshot.ts, services/ProjectImportHistoryService.ts, repositories/ProjectImportHistoryRepository.ts, components/ProjectImportHistory.tsx, cùng test tương ứng.

Contract: thêm heldRows optional vào save input/snapshot (không đổi result API); snapshot v1 cũ tiếp tục đọc được. Thêm summary optional vào history entry, map từ ErrorSummary đã xác minh là Note. Status Completed nghĩa phần thực thi hoàn tất, ghi chú nói rõ số dòng tạm giữ; Failed/PartiallyFailed giữ đúng nghĩa lỗi thực thi.

- [ ] Test roundtrip snapshot có heldRows và snapshot cũ không có; từ chối heldRows sai cấu trúc. Test ghi lịch sử giữ total toàn nguồn, không gộp held vào failed/skipped và ghi chú hiển thị đúng.
- [ ] Triển khai save/parse/summary và UI; khi import throw vẫn lưu phần tạm giữ cùng errorMessage. Không thay 10 MB snapshot cap; history failure không replay import.
- [ ] Chạy toàn feature: `node node_modules/jest/bin/jest.js test/features/supportImport --runInBand --silent`; chạy `node node_modules/typescript/bin/tsc --noEmit`.

## Task 3 — Codex verification

- [ ] Review toàn bộ diff so baseline, bảo toàn thay đổi cũ và đúng Write Scope.
- [ ] Kiểm tra thật production Page + VM + policy + exporter trong fixture mock biên SharePoint, ở 390/900/1280 px: summary, giữ nhóm, modal, xác nhận, kết quả, lỗi, download.
- [ ] Ghi evidence, các giới hạn còn lại, không commit/deploy.

## Routing

### Thông báo tạm giữ thiếu nguyên nhân — đã xác minh riêng

Theo phản hồi tiếp theo của người dùng về dự án TAVNCBB22260, đã bổ sung nguyên nhân cho dòng bị giữ theo nhóm: phân biệt chưa phát hiện lỗi chặn nhập riêng, nêu số dòng lỗi trong dự án, tối đa hai ví dụ thực tế (trường, serial, giá trị, dòng Excel), số nguyên nhân còn lại. Mỗi ví dụ giới hạn 600 ký tự. Tạo thông báo một lần cho mỗi nhóm; giữ nguyên nguyên nhân của dòng có lỗi riêng và toàn bộ tiêu chí chọn dữ liệu. Modal hiển thị xuống dòng; cùng message đi vào XLSX tạm giữ.

Writer: Antigravity CLI 1.1.27, claude-sonnet-4-6 (Thinking), phiên 4b611cd7-6fe2-4f9e-ae5a-79850cccff91, accept-edits/native file tools, không denied_actions. Đây là sửa thông báo được người dùng yêu cầu tiếp theo, không tiếp tục vòng triển khai lịch sử còn thiếu. CLI báo 243.835 giây, 113426 token input+output, cache read634880, một lượt; không suy ra chi phí. Codex sửa nhỏ việc tái sử dụng chuỗi và hai fixture vô tình tạo lỗi cho mọi dòng; không gọi vòng correction worker.

Files: services/ProjectImportPlan.ts, components/ProjectImportComparisonTable.tsx và hai test tương ứng. Baseline/prompt/log/fixture: C:/Users/ASUS/AppData/Local/Temp/ctin-held-reason-20260907/. Kiểm thử ba suite Plan/ComparisonTable/Snapshot đạt 35/35. `tsc --noEmit` trực tiếp bị thiếu các module.scss.ts đã sinh trong workspace, không có lỗi loại khác; build SPFx trên bản sao tạm (Sass + TypeScript4.7.4, Node18.17.1) thành công,47 giây. Không sinh/sửa core hoặc cấu hình của workspace chính.

Đối chiếu lại file Only-Project-DB.xlsx bằng parser/policy thật: giữ nguyên8723 dòng đủ điều kiện/36537 dòng tạm giữ,17/44 dự án; dự án TAVNCBB22260 vẫn74 dòng lỗi trong191 dòng. Dòng44961 nay hiển thị hai mâu thuẫn mã linh kiện với dòng44658/44945 và44659/44946, cùng72 nguyên nhân còn lại. Không ghi dữ liệu SharePoint hoặc sửa workbook. Browser fixture dùng Page/VM/exporter thật, mock biên SharePoint/file download: thông báo đủ trường/giá trị/dòng, white-space pre-line, không tràn vùng note ở390/900/1280px (324/810/942px). File XLSX xuất thử có sheet Tổng hợp và lý do mới trên cả dòng bị giữ theo nhóm. Tab/server/junction tạm đã đóng/gỡ. Phần còn thiếu của kế hoạch import tổng thể vẫn theo checkpoint trước.

### Sửa lỗi biên dịch theo phản hồi tiếp theo của người dùng

Codex sửa trực tiếp contract bị thiếu theo phạm vi lỗi TS2322/TS2345 được người dùng gửi: ComparisonTable nhận optional heldRows, hiển thị khả năng nhập riêng với trạng thái đối chiếu ở ba layout và lý do trong modal; SaveInput/snapshot nhận optional heldRows, snapshot sao chép/lưu/đọc và kiểm tra cấu trúc, log ghi số dòng tạm giữ riêng khỏi lỗi thực thi. Lịch sử v1 cũ tiếp tục tương thích. Không đổi worker/model hoặc gọi thêm vòng Antigravity.

Đã xác minh: `tsc --noEmit` exit 0; ba suite ComparisonTable/ProjectImportSnapshot/ProjectImportHistoryService đạt 28/28 test. Fixture dùng Page/VM thật với biên SharePoint giả lập được build thành công; trình duyệt 390/900/1280 px không tràn ngang trang (scrollWidth 375/885/1265), hiển thị nhãn đủ điều kiện/tạm giữ và modal giải thích dòng dữ liệu mới bị giữ do lỗi ở dòng khác cùng dự án. Server/tab fixture đã đóng. Các kiểm thử thất bại và phần nghiệm thu toàn tính năng từ checkpoint trước chưa được giải quyết trong lượt sửa hai lỗi biên dịch này; không đánh dấu toàn bộ kế hoạch hoàn thành.

Người dùng chỉ định Antigravity. Chọn gemini-3.1-pro-high do tính nhất quán dữ liệu và workflow nhiều bước. CLI 1.1.27, accept-edits cho nhiệm vụ đã được giao. Quota Gemini trước dispatch: tuần còn 47.92%, 5 giờ còn 89.19%. Phiên worker: `75d742fc-dcbd-45ad-84b0-0cb4f12a0b29`.

Hai lần chạy đầu dừng bởi RunCommand cần xác nhận trong headless mode. Không thay quyền. Lần đầu chưa sửa source; lần sau có bản nháp 7 file. Diagnostic trong cùng phiên xác nhận worker muốn Copy-Item để khôi phục Page bị cắt JSX. Codex xác minh lỗi TS17008/TS17014, lưu Page bị lỗi rồi khôi phục riêng Page từ baseline trước nhiệm vụ; các thay đổi cũ được giữ nguyên. Đây là phục hồi phần chỉnh sửa của nhiệm vụ, không dùng git restore.

Vòng sửa code 1: yêu cầu xử lý thiếu/trùng preview, dùng canonical nguồn đầy đủ, chỉ chặn đúng source issue, export đúng 16 English headers và hỗ trợ nguồn CSV, lỗi export độc lập với lỗi import, preflight service đầy đủ, hoàn tất UI/lịch sử/tests. Evidence và prompt nằm trong thư mục baseline TEMP; không coi exit0/SUCCESS có denied_actions là hoàn tất.

Vòng sửa code 2 đã dừng; vẫn dùng đúng phiên Antigravity và Gemini 3.1 Pro high. Codex sửa riêng phần ghép Page sau hai lần worker làm thiếu JSX, giữ baseline trước nhiệm vụ. Worker sửa policy nhận diện preview, sheet Tổng hợp và khóa thao tác export, nhưng chưa hoàn tất contract của ComparisonTable/lịch sử và các test. Headless RunCommand tiếp tục bị auto-denied; không thay quyền hoặc bypass. Dừng theo giới hạn hai vòng sửa của coding-task-runner, chưa bàn giao tính năng hoạt động.

Codex verification ngày 2026-09-07: bộ kiểm tra policy độc lập đạt 12/12; toàn feature Jest có 24/28 suite qua, 185 test qua và 10 test thất bại (46.619 giây). TypeScript còn hai lỗi: Page truyền heldRows khi ComparisonTable chưa có prop; VM truyền heldRows khi IProjectImportSaveInput chưa có field. Không chạy browser/build tiếp vì prerequisite chưa qua. Chưa xác minh roundtrip workbook, history hoặc ba breakpoint. Không commit/deploy/ghi SharePoint. Bản nháp giữ trong worktree, chưa sẵn sàng sử dụng.

Checkpoint tiếp tục: hoàn tất optional heldRows cho bảng/modal và snapshot/save history; ghi summary tạm giữ; cập nhật fixture/test theo preview đầy đủ, thêm regression test vào repository; review diff với baseline TEMP rồi chạy lại typecheck/Jest, workbook roundtrip và fixture browser ở 390/900/1280 px. Baseline, prompts, logs và fixture: C:/Users/ASUS/AppData/Local/Temp/ctin-partial-import-20260907/. Worker báo usage tích lũy 912016 token (cache read 3284638) và duration_seconds 1615.4346746; đây là số báo của CLI, không phải phép đo chi phí hoặc riêng vòng cuối.
