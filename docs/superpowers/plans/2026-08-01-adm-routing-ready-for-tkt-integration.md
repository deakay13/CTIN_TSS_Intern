# ADM Routing Ready for TKT Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Công bố một routing suggestion provider chỉ đọc trong ADM và làm rõ Routing Simulator chỉ dùng ngữ cảnh nhập thủ công, không đọc hoặc cập nhật Ticket.

**Architecture:** Giữ nguyên `RoutingService`, `TeamScopeMatcher`, `RoutingConflictDetector` và các SharePoint repository hiện có. Bổ sung một interface use-case chỉ chứa `suggestTeamForTicket(...)`; `RoutingService` triển khai interface này, còn Simulator tiếp tục dùng cùng service được inject. Không tạo dependency ADM → TKT, không đưa contract vào `src/core`, và không triển khai assignment/persistence/audit của Ticket.

**Tech Stack:** SPFx 1.20, React 17.0.1, TypeScript 4.7.4, Fluent UI v8, Jest 29 + ts-jest, react-test-renderer 17.

## Global Constraints

- Chỉ sửa `src/features/supportOrganization/**`, `test/features/supportOrganization/**` và tài liệu `docs/superpowers/**` của task này.
- Không sửa `src/features/tickets/**`, `test/features/tickets/**`, Ticket schema, `AssignedTeamId`, Ticket Activity/Audit hoặc notification.
- Không sửa `src/core/**`; contract chỉ thuộc ADM để tránh shared-file conflict với đội TKT.
- Không import model, service, repository, ViewModel hoặc UI của TKT vào ADM.
- `IRoutingSuggestionProvider` chỉ có operation đọc `suggestTeamForTicket(context): Promise<ITeamRoutingResult>`; không có create/update/delete/assign.
- Giữ nguyên thuật toán Project > Customer > Technology > Region > SLA > Severity > Default và semantics conflict/manual dispatch hiện hành.
- Không thêm dependency, không sửa `package.json`, lockfile, build tool, Node version, `.env` hoặc `.env.staging`.
- Trước khi sửa code/UI, đọc và áp dụng skill `check-rule` cùng các file `.agents/rules/*.md` mà skill yêu cầu.
- GitNexus phải được gọi `list_repos` lại khi bắt đầu thực thi. Nếu `ctin-tss` vẫn chưa được index, ghi nhận giới hạn và dùng direct source inspection; không tự chạy indexing/repair.
- Worktree đang có thay đổi người dùng tại `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx`; không sửa, format hoặc đưa file đó vào diff của task.
- UI giữ ba breakpoint: mobile `<= 768px`, tablet `769px–1024px`, desktop `>= 1025px`.
- Không chạy `git add`, `git commit`, `git push` hoặc tạo PR nếu người dùng chưa yêu cầu rõ ràng. Mỗi task kết thúc bằng review checkpoint trong worktree thay vì commit.

---

## File Map

| File | Trách nhiệm sau thay đổi |
| --- | --- |
| `src/features/supportOrganization/services/IRoutingSuggestionProvider.ts` | Public read-only use-case contract của ADM Routing. |
| `src/features/supportOrganization/services/RoutingService.ts` | Triển khai provider bằng Team/Scope repository và routing policies hiện có. |
| `src/features/supportOrganization/services/index.ts` | Export contract từ service barrel. |
| `src/features/supportOrganization/index.ts` | Export contract từ public feature entry point. |
| `src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx` | Hiển thị rõ context là thủ công và Simulator không tác động Ticket. |
| `test/features/supportOrganization/services/RoutingService.test.ts` | Type-contract usage, routing behavior và repository-error propagation. |
| `test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts` | Copy phạm vi Simulator và checkpoint CSS cho ba breakpoint. |

## Task 1: Công bố routing suggestion provider chỉ đọc

**Files:**

- Create: `src/features/supportOrganization/services/IRoutingSuggestionProvider.ts`
- Modify: `src/features/supportOrganization/services/RoutingService.ts:1-14`
- Modify: `src/features/supportOrganization/services/index.ts:1-3`
- Modify: `src/features/supportOrganization/index.ts:12-15`
- Test: `test/features/supportOrganization/services/RoutingService.test.ts:1-103`

**Interfaces:**

- Consumes: `ITicketRoutingContext`, `ITeamRoutingResult`, `RoutingService.suggestTeamForTicket(...)` hiện có.
- Produces: `IRoutingSuggestionProvider.suggestTeamForTicket(context: ITicketRoutingContext): Promise<ITeamRoutingResult>` được export từ service barrel và public feature entry point.

- [ ] **Step 1: Chạy preflight rule và scope checks**

Đọc `check-rule` trước khi code, sau đó xác nhận các file TKT không có thay đổi sẵn:

```powershell
$tktStatus = @(git status --porcelain --untracked-files=all -- `
  src/features/tickets test/features/tickets)
if ($tktStatus.Count -gt 0) {
  throw "TKT đang có thay đổi; dừng để tránh conflict: $($tktStatus -join ', ')"
}

rg -n "@features/tickets|features/tickets|src/features/tickets" `
  src/features/supportOrganization
if ($LASTEXITCODE -eq 0) {
  throw "ADM đang có import trực tiếp TKT; cần review trước khi tiếp tục."
}
if ($LASTEXITCODE -ne 1) {
  throw "Không thể kiểm tra import boundary."
}
```

Expected: không có TKT status và `rg` trả exit code `1` vì không tìm thấy import TKT.

- [ ] **Step 2: Viết type-contract test trước khi tạo interface**

Thêm type import vào đầu `RoutingService.test.ts`:

```typescript
import type { IRoutingSuggestionProvider } from '../../../../src/features/supportOrganization/services/IRoutingSuggestionProvider';
```

Thêm test vào `describe('suggestTeamForTicket', ...)`:

```typescript
it('exposes suggestion through the read-only provider contract', async () => {
  const provider: IRoutingSuggestionProvider = routingService;

  const result = await provider.suggestTeamForTicket({
    projectKey: 'NON_EXISTENT_PROJECT'
  });

  expect(result.requiresManualDispatch).toBe(true);
});
```

- [ ] **Step 3: Chạy test typecheck để xác nhận RED**

Run:

```powershell
npx tsc -p test/tsconfig.json --noEmit
```

Expected: FAIL với `TS2307` vì chưa tồn tại module `IRoutingSuggestionProvider`.

- [ ] **Step 4: Tạo provider interface tối thiểu**

Tạo `src/features/supportOrganization/services/IRoutingSuggestionProvider.ts`:

```typescript
import type {
  ITicketRoutingContext,
  ITeamRoutingResult,
} from '../domain/models/RoutingContext';

export interface IRoutingSuggestionProvider {
  suggestTeamForTicket(
    context: ITicketRoutingContext
  ): Promise<ITeamRoutingResult>;
}
```

Không thêm method quản trị scope hoặc assignment vào interface.

- [ ] **Step 5: Cho `RoutingService` triển khai contract**

Thêm import type vào `RoutingService.ts`:

```typescript
import type { IRoutingSuggestionProvider } from './IRoutingSuggestionProvider';
```

Đổi khai báo class:

```typescript
export class RoutingService implements IRoutingSuggestionProvider {
```

Không sửa body của `suggestTeamForTicket`, scoring, conflict detector hoặc các method quản trị scope.

- [ ] **Step 6: Export contract qua hai public entry point**

Thêm vào `src/features/supportOrganization/services/index.ts`:

```typescript
export * from './IRoutingSuggestionProvider';
```

Thêm vào `src/features/supportOrganization/index.ts` cạnh export `RoutingService`:

```typescript
export * from './services/IRoutingSuggestionProvider';
```

- [ ] **Step 7: Bổ sung characterization test cho lỗi repository**

Thêm vào `describe('suggestTeamForTicket', ...)`:

```typescript
it('propagates repository errors without falling back to mock data', async () => {
  const repositoryError = new Error('SharePoint team load failed');
  jest.spyOn(teamRepo, 'getAllTeams').mockRejectedValueOnce(repositoryError);

  await expect(
    routingService.suggestTeamForTicket({ projectKey: 'PROJ-01' })
  ).rejects.toBe(repositoryError);
});
```

Test này khóa hành vi hiện tại: request SharePoint lỗi phải reject, không thay bằng mock trong cùng request.

- [ ] **Step 8: Chạy typecheck và focused service test để xác nhận GREEN**

Run:

```powershell
npx tsc -p test/tsconfig.json --noEmit
npx jest test/features/supportOrganization/services/RoutingService.test.ts `
  --runInBand --forceExit
```

Expected: cả hai lệnh exit code `0`; suite `RoutingService.test.ts` PASS.

- [ ] **Step 9: Review checkpoint, không commit**

Run:

```powershell
git diff --check -- `
  src/features/supportOrganization/services/IRoutingSuggestionProvider.ts `
  src/features/supportOrganization/services/RoutingService.ts `
  src/features/supportOrganization/services/index.ts `
  src/features/supportOrganization/index.ts `
  test/features/supportOrganization/services/RoutingService.test.ts

git diff -- `
  src/features/supportOrganization/services/RoutingService.ts `
  src/features/supportOrganization/services/index.ts `
  src/features/supportOrganization/index.ts `
  test/features/supportOrganization/services/RoutingService.test.ts
```

Expected: không có whitespace error; diff chỉ chứa contract, implements, exports và hai test nêu trên. Dùng `git status --short` để review file mới vì `git diff` không hiển thị nội dung untracked.

## Task 2: Làm rõ Simulator không thao tác Ticket

**Files:**

- Modify: `src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx:244-277`
- Test: `test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts:91-123,224-259`

**Interfaces:**

- Consumes: `RoutingSimulatorViewModel` và `IRoutingSuggestionProvider` thông qua `RoutingService` được inject; không thêm Ticket input.
- Produces: Copy hiển thị `Ngữ cảnh nhập thủ công; không đọc, phân công hay cập nhật Ticket.` và render ổn định ở ba `ResponsiveMode` đại diện mobile/tablet/desktop.

- [ ] **Step 1: Cho Panel test mock render custom header**

Trong mock `Panel`, thay phần return hiện tại bằng:

```typescript
Panel: (props: any) => {
  if (!props.isOpen) return null;
  const renderedHeader = props.onRenderHeader
    ? props.onRenderHeader()
    : null;

  return React.createElement(
    'div',
    { 'aria-label': 'panel-mock', isOpen: props.isOpen, headerText: props.headerText },
    renderedHeader,
    props.children
  );
},
```

Việc này cho test quan sát đúng header thật của component thay vì bỏ qua `onRenderHeader`.

- [ ] **Step 2: Viết failing test table-driven cho copy và ba responsive checkpoint**

Thêm vào `describe('RoutingSimulatorPanel', ...)`:

```typescript
it.each([
  ['mobile', ResponsiveMode.small],
  ['tablet', ResponsiveMode.medium],
  ['desktop', ResponsiveMode.large],
])(
  'states the manual-context boundary at the %s checkpoint',
  (_checkpoint, responsiveMode) => {
    setResponsiveMode(responsiveMode);
    const component = create(
      React.createElement(RoutingSimulatorPanel, {
        isOpen: true,
        onDismiss: jest.fn(),
        viewModel,
      })
    );

    const rendered = JSON.stringify(component.toJSON());
    expect(rendered).toContain(
      'Ngữ cảnh nhập thủ công; không đọc, phân công hay cập nhật Ticket.'
    );
    expect(component.root.findByType('h2').children).toContain('Mô phỏng Gợi ý Team');
    component.unmount();
  }
);
```

Thêm `afterEach(() => setResponsiveMode(ResponsiveMode.large));` trong `describe` để không rò trạng thái responsive sang test kế tiếp.

- [ ] **Step 3: Chạy UI test để xác nhận RED**

Run:

```powershell
npx jest test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts `
  --runInBand --forceExit
```

Expected: FAIL tại test mới vì component vẫn hiển thị copy cũ `Thử nghiệm thuật toán định tuyến tự động...`.

- [ ] **Step 4: Thay copy subtitle trong Simulator**

Trong `RoutingSimulatorPanel.tsx`, thay nội dung subtitle bằng đúng một câu:

```tsx
<span style={{ fontSize: '12px', color: '#64748b' }}>
  Ngữ cảnh nhập thủ công; không đọc, phân công hay cập nhật Ticket.
</span>
```

Không thêm Ticket picker, assignment button, Ticket repository hoặc persistence call.

- [ ] **Step 5: Chạy focused UI test để xác nhận GREEN**

Run:

```powershell
npx jest test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts `
  --runInBand --forceExit
```

Expected: suite PASS, bao gồm test copy và breakpoint mới.

- [ ] **Step 6: Review checkpoint, không commit**

Run:

```powershell
git diff --check -- `
  src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx `
  test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts

git diff -- `
  src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx `
  test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts
```

Expected: production diff chỉ thay subtitle; test diff chỉ render header và thêm hai test. Không refactor style/component ngoài phạm vi.

## Task 3: Xác minh tổng thể và bàn giao ADM-only

**Files:**

- Verify only: toàn bộ file trong Task 1 và Task 2
- Do not modify: `src/features/tickets/**`, `test/features/tickets/**`, `src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx`

**Interfaces:**

- Consumes: public `IRoutingSuggestionProvider`, `RoutingService`, Simulator copy và tests từ hai task trước.
- Produces: bằng chứng focused tests/typecheck/full regression và danh sách diff chỉ thuộc ADM.

- [ ] **Step 1: Chạy toàn bộ focused routing tests**

Run:

```powershell
npx jest `
  test/features/supportOrganization/services/RoutingService.test.ts `
  test/features/supportOrganization/domain/routing/TeamScopeMatcher.test.ts `
  test/features/supportOrganization/domain/routing/RoutingConflictDetector.test.ts `
  test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts `
  --runInBand --forceExit
```

Expected: bốn suites PASS, exit code `0`.

- [ ] **Step 2: Chạy source và test typecheck**

Run:

```powershell
npx tsc --noEmit
npx tsc -p test/tsconfig.json --noEmit
```

Expected: cả hai lệnh exit code `0`. Nếu lỗi nằm trong file người dùng đang sửa ngoài phạm vi, lưu nguyên output làm baseline và không sửa file ngoài ADM; không tuyên bố typecheck toàn repo PASS.

- [ ] **Step 3: Chạy full Jest regression**

Run:

```powershell
npm test -- --runInBand --forceExit
```

Expected: exit code `0`. Nếu baseline có suite ngoài ADM fail, chạy lại riêng suite đó để xác nhận tái hiện, báo rõ tên suite và không sửa ngoài scope.

- [ ] **Step 4: Xác minh boundary bằng source search**

Run:

```powershell
rg -n "@features/tickets|features/tickets|src/features/tickets" `
  src/features/supportOrganization
if ($LASTEXITCODE -eq 0) {
  throw "Phát hiện ADM import TKT."
}
if ($LASTEXITCODE -ne 1) {
  throw "Không thể xác minh ADM/TKT import boundary."
}
```

Expected: exit code logic hoàn tất mà không throw; không có ADM → TKT import.

- [ ] **Step 5: Xác minh không có file TKT bị sửa, kể cả untracked**

Run:

```powershell
$tktStatus = @(git status --porcelain --untracked-files=all -- `
  src/features/tickets test/features/tickets)
if ($tktStatus.Count -gt 0) {
  throw "Phase ADM đã chạm TKT: $($tktStatus -join ', ')"
}
'TKT_STATUS=clean'
```

Expected: in `TKT_STATUS=clean` và exit code `0`.

- [ ] **Step 6: Review final diff và danh sách file**

Run:

```powershell
git diff --check -- `
  src/features/supportOrganization/services/RoutingService.ts `
  src/features/supportOrganization/services/index.ts `
  src/features/supportOrganization/index.ts `
  src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx `
  test/features/supportOrganization/services/RoutingService.test.ts `
  test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts
git status --short
git diff --name-only
```

Expected task files:

```text
src/features/supportOrganization/services/IRoutingSuggestionProvider.ts
src/features/supportOrganization/services/RoutingService.ts
src/features/supportOrganization/services/index.ts
src/features/supportOrganization/index.ts
src/features/supportOrganization/ui/components/RoutingSimulatorPanel.tsx
test/features/supportOrganization/services/RoutingService.test.ts
test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts
docs/superpowers/specs/2026-08-01-adm-routing-ready-for-tkt-integration-design.md
docs/superpowers/plans/2026-08-01-adm-routing-ready-for-tkt-integration.md
```

`src/features/supportAccess/ui/components/CreateAssignmentDialog.tsx` có thể vẫn xuất hiện trong `git status` do thay đổi người dùng có sẵn; không đưa nó vào kết luận hoặc chỉnh sửa của task.

- [ ] **Step 7: Bàn giao không commit**

Báo cáo:

- provider contract và export đã thêm;
- Simulator đã ghi rõ không thao tác Ticket;
- số suites/tests focused và full đã pass, hoặc lỗi baseline chính xác;
- kết quả hai typecheck;
- `TKT_STATUS=clean`;
- file thay đổi thuộc task và thay đổi người dùng có sẵn được giữ nguyên;
- rủi ro còn lại: TKT production integration vẫn deferred cho đội TKT.

Không stage/commit/push nếu người dùng chưa đưa ra yêu cầu Git mới.
