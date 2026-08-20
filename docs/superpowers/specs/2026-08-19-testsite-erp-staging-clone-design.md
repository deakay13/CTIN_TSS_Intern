# TestSite Erp-Staging Clone Design Spec

> **Date:** 2026-08-19  
> **Design status:** Approved  
> **Execution status:** Chờ người dùng review written spec  
> **Scope:** Provision và đồng bộ dữ liệu `TSS_*` từ Erp-Staging sang TestSite

## 1. Mục tiêu

Tạo helper JavaScript chạy trong Chrome DevTools để dựng một môi trường TestSite có cùng SharePoint List schema và dữ liệu với site Erp-Staging `https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat`.

Script phải:

- Lấy schema và dữ liệu trực tiếp từ source tại thời điểm chạy.
- Chỉ xử lý các generic list có title `TSS_*`; không đụng document library.
- Giữ nguyên `LST_Employees` và `LST_Departments` hiện có trên TestSite.
- Tạo list, field, choice, index, constraint, lookup và list item còn thiếu.
- Copy attachment của các item được đồng bộ.
- Có thể chạy lại mà chỉ bổ sung dữ liệu source chưa có, không ghi đè hoặc xóa dữ liệu hiện hữu tại TestSite.
- Mặc định chỉ dry-run; chỉ có thao tác ghi khi gọi với `apply: true`.

Snapshot schema hiện có ghi nhận 36 list `TSS_*` ở source. Script không hard-code số này: scope cuối cùng là registry source đọc được trong preflight.

## 2. Nguồn và ràng buộc

- [Schema snapshot đầy đủ](../../../.docs/knowledge/sharepoint/ho-tro-ky-thuat-sharepoint-schema-full.json) chỉ là bằng chứng và dữ liệu hỗ trợ; runtime schema phải đọc từ source.
- [SharePoint knowledge README](../../../.docs/knowledge/sharepoint/README.md) và [current state](../../../.docs/knowledge/sharepoint/tss-sharepoint-current-state.md) là hướng dẫn local đã kiểm chứng.
- `AGENTS.md`: lookup/user phải dùng internal name xác minh; khi ghi Person phải phân giải email/UPN bằng `ensureUser`; pagination phải nhỏ hơn 5.000 và theo `nextLink`.
- [Microsoft Learn: List REST](https://learn.microsoft.com/en-us/sharepoint/dev/sp-add-ins/working-with-lists-and-list-items-with-rest) mô tả tạo list, custom field và list item bằng REST.
- [Microsoft Learn: request digest](https://learn.microsoft.com/en-us/sharepoint/dev/spfx/web-parts/basics/working-with-requestdigest) yêu cầu digest hợp lệ cho REST mutation.

## 3. Deliverables

- `.docs/knowledge/sharepoint/TestSite/clone-erp-staging-to-testsite.js`
- Test đơn vị cho planner, schema transform, dependency ordering, remap lookup/user, ledger và retry.
- Bổ sung hướng dẫn chạy vào `.docs/knowledge/sharepoint/README.md`.

Không thêm package, secret, token hoặc thay đổi source application/`.env` trong task này.

## 4. Runtime contract

Script export global function, không tự chạy khi paste:

```js
await cloneErpStagingToTestSite();
await cloneErpStagingToTestSite({ apply: true });
```

Runtime constants:

```text
source: https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat
target: https://ctinhn.sharepoint.com/sites/TestSite
```

Script chỉ chạy khi browser đang mở một trang thuộc tenant `ctinhn.sharepoint.com`, đã đăng nhập cùng tài khoản có quyền đọc source và quyền Manage Lists + Add Items trên target. Nếu origin khác tenant hoặc preflight không đủ quyền, script dừng trước mọi mutation.

`apply` mặc định `false`. Script phải log summary, trả object kết quả có thể serialize JSON, và tải report JSON khi apply hoặc khi có error.

## 5. Schema provisioning

1. Đọc source list registry theo pagination; lọc `BaseTemplate = 100`, không hidden, title `TSS_*`.
2. Đọc source fields gồm `SchemaXml`, metadata required/indexed/unique/default/choice và lookup target.
3. Đọc registry target; tạo missing list với `POST /_api/web/lists`.
4. Thêm field nghiệp vụ còn thiếu qua `fields/createFieldAsXml`; bỏ qua field base, hidden, computed và read-only system field.
5. Với lookup/lookup multi, thay source list ID trong schema XML bằng ID list target đã provisioned. Lưu các field không thể dựng ngay vào deferred queue.
6. Áp dụng index/unique/required chỉ khi metadata source hỗ trợ và operation được SharePoint chấp nhận.
7. Reinspect schema target. Mismatch về field type, lookup target hoặc constraint là conflict: dừng riêng list đó, không tự đổi/xóa schema đã tồn tại.

Field creation theo schema XML giữ được display/internal name, choice/default và các thuộc tính hơn hẳn khi suy ra từ snapshot. Quy trình tạo list và field dùng REST `POST` với request digest hợp lệ.

## 6. Migration ledger

Script tạo/reuse list kỹ thuật `TSS_ErpStagingMigrationMap`; đây không phải list application contract.

Required fields:

```text
SourceKey            Text, required, indexed, unique
SourceListId         Guid/Text, required, indexed
SourceItemId         Number, required, indexed
TargetListId         Guid/Text, required, indexed
TargetItemId         Number, required, indexed
Status               Choice: Created | Linked | AttachmentsComplete | Failed
AttachmentFingerprint Text, optional
LastError            Note, optional
```

`SourceKey = sourceListId + ':' + sourceItemId` là identity bất biến. Ledger được tạo trước tất cả data copy và ghi ngay sau khi target item tạo thành công, để rerun tiếp tục được sau partial failure.

## 7. Data and attachment flow

1. Preflight schema, quyền, source registry và ledger. Xác nhận source không trả list/field lỗi trước mọi write.
2. Tạo toàn bộ list và field còn thiếu.
3. Xây dependency graph từ lookup fields. Tạo record chưa có trước bằng scalar field và text/choice/date/number/boolean/URL/GUID hợp lệ.
4. Với lookup cycle hoặc required lookup, tạo theo phase đủ điều kiện rồi update phase liên kết sau khi ledger có target IDs.
5. Với Person/User hoặc multi-user: source read phải `$select` email property và `$expand`; target gọi `ensureUser(email)` để ghi numeric `FieldNameId`, tuyệt đối không copy source user ID.
6. Hydrate lookup/lookup multi từ ledger target IDs; missing referenced source item là error có context, không tự tạo placeholder.
7. Copy attachment source từng item sang attachment endpoint target. Attachment chỉ đánh dấu hoàn tất sau khi toàn bộ file đã transfer và fingerprint được ghi vào ledger.
8. Re-run chỉ xử lý record không có ledger hoặc có `Status` chưa hoàn tất. Record đã có mapping giữ nguyên; script không update business data từ source.

Requests đọc dùng `$top` nhỏ hơn 5.000 và theo `@odata.nextLink`. Mutation chạy với concurrency giới hạn, retry `429`/`503` theo `Retry-After` hoặc exponential backoff; lỗi khác fail một operation nhưng không rollback các operation trước đó.

## 8. Error handling và safety

- Dry-run chỉ đọc và trả plan: list/field/item/attachment sẽ tạo, record sẽ skip, conflict, dependency không giải được và warning.
- `apply: true` không chấp nhận flag reset, delete, overwrite hay prune.
- Mỗi operation lỗi ghi source/target list, source item ID, phase, HTTP status và response rút gọn; không log cookie, request digest hay dữ liệu secret.
- Missing permission, invalid schema XML, duplicate ledger source key, target schema conflict hoặc unresolved reference được phân loại trong report.
- Không có cross-list transaction; rerun dựa trên ledger là recovery path chính thức.

## 9. Verification and tests

Unit tests với injected `fetchImpl` phải cover:

- Filter source registry chỉ chọn generic list `TSS_*`.
- Schema XML lookup source được transform đúng sang ID target.
- Dependency graph, cycle/deferred pass và unknown reference.
- Ledger idempotency: mapping tồn tại skip; partial status resume đúng phase.
- Person payload dùng `ensureUser` target thay vì source numeric user ID.
- Attachment copy và retry state.
- Dry-run không gửi HTTP method mutation.
- `429`/`503` retry; HTTP error khác không retry vô hạn.
- Schema conflict và source read error không tạo mutation ngoài phạm vi cho phép.

Sau apply, script reinspect target và report số list/field/item/attachment create, skip, incomplete và failed; test không chạy mutation SharePoint thật.

## 10. Hướng dẫn vận hành

1. Đăng nhập TestSite bằng tài khoản có quyền yêu cầu.
2. Mở Chrome DevTools → Console, paste script.
3. Chạy dry-run và review report:

```js
const plan = await cloneErpStagingToTestSite();
```

4. Chỉ sau khi review warning/conflict, chạy:

```js
const result = await cloneErpStagingToTestSite({ apply: true });
```

5. Lưu JSON report. Nếu có partial failure, xử lý permission/schema/reference rồi chạy lại cùng lệnh; script sẽ resume qua ledger.

## 11. Out of scope

- Không copy document library/folder/file ngoài attachment list item.
- Không copy SharePoint permission, role assignment, version history, list view, content type đặc thù, workflow/Power Automate, retention policy hay site column.
- Không ghi đè, sửa hoặc xóa bất kỳ record/schema có sẵn tại TestSite.
- Không sửa hai list HRM `LST_Employees`, `LST_Departments`.
- Không chạy `apply: true` thay người dùng từ Codex.
- Không cập nhật `TSS_TARGET_SITE_URL`; thay đổi environment đã có là một worktree change độc lập.

## 12. Handoff gate

Sau khi người dùng review và duyệt spec này, dùng `superpowers:writing-plans` để tạo implementation plan. Không commit tự động; tất cả thay đổi giữ trong worktree theo quy tắc repository.
