# ADM Routing Priority and Default Fallback Implementation Plan

> **For Codex:** REQUIRED SUB-SKILL: Use `superpowers:executing-plans` to implement this plan task by task. If the user chooses same-session agent execution, use `superpowers:subagent-driven-development` instead.

**Goal:** Đồng bộ logic ADM Routing với quyết định đã chốt: số Priority nhỏ hơn xếp trước và có thể ghi đè thứ tự loại phạm vi; `Default` chỉ được xét khi không có Team nào khớp scope cụ thể; form tự điền Priority gợi ý nhưng không ghi đè giá trị người dùng.

**Architecture:** Giữ luồng `UI → ViewModel → RoutingService → Repository` hiện có. Quy tắc thuần được đặt trong `domain/policies`; hằng số dùng chung nằm tại `supportOrganization/constants`. `TeamScopeMatcher` trả về đúng một trong hai tập kết quả: các Team khớp scope cụ thể, hoặc các Team `Default` fallback. `RoutingConflictDetector` quyết định conflict/manual dựa trên loại tập kết quả, không dựa vào “magic score” 1.

**Tech Stack:** SPFx 1.20, React 17, TypeScript 4.7, Fluent UI v8, Jest 29, `react-test-renderer`.

---

## Nguồn quyết định và giới hạn

- Quyết định chuẩn: `.docs/knowledge/decisions/adm-routing-priority-default-fallback.md`.
- Không thay đổi SRS gốc; chỉ đồng bộ implementation và các design spec cũ đang mâu thuẫn.
- Worktree hiện có thay đổi của người dùng. Chỉ sửa đúng các file nêu trong từng task, không ghi đè hoặc refactor ngoài phạm vi.
- Không chạy `git add`, `git commit`, `git push` nếu người dùng chưa yêu cầu rõ ràng ở turn hiện tại.
- Jest chỉ chạy `**/*.test.ts`; file mới phải có đuôi `.test.ts`, không phải `.test.tsx`.
- GitNexus hiện chưa index repository `ctin-tss`. Trước khi triển khai, gọi lại `mcp__gitnexus__list_repos`; nếu repo đã xuất hiện thì thực hiện `query/context/impact` theo `AGENTS.md`, nếu vẫn chưa có thì ghi nhận giới hạn và kiểm tra phụ thuộc bằng `rg` trước khi sửa.

## Hợp đồng nghiệp vụ sau triển khai

| Trường hợp | Kết quả |
|---|---|
| Có ít nhất một Team khớp scope cụ thể | Bỏ toàn bộ `Default`; xếp Priority tăng dần, rồi tổng điểm giảm dần |
| Top 2 scope cụ thể cùng Priority và cùng tổng điểm | Conflict, không tự chọn Team, yêu cầu điều phối thủ công |
| Không có scope cụ thể khớp, có một/nhiều `Default` | Xếp `Default` theo Priority tăng dần; gợi ý Top 1 nhưng vẫn yêu cầu xác nhận thủ công |
| Top 2 `Default` cùng Priority | Conflict, không tự chọn Team |
| Không có scope cụ thể và không có `Default` | Không có `suggestedTeam`, yêu cầu điều phối thủ công |
| Priority không phải số nguyên trong `1..999` | UI và Service cùng từ chối lưu |

Priority gợi ý: `Project=10`, `Customer=20`, `Technology=30`, `Region=40`, `SLA=50`, `Severity=50`, `Default=999`.

---

### Task 1: Tạo nguồn sự thật duy nhất cho Priority và trọng số

**Files:**

- Create: `test/features/supportOrganization/domain/routing/RoutingPriorityPolicy.test.ts`
- Create: `src/features/supportOrganization/domain/policies/RoutingPriorityPolicy.ts`
- Modify: `src/features/supportOrganization/constants/index.ts`
- Modify: `src/features/supportOrganization/domain/policies/index.ts`

**Depends on:** Không có.

**Produces:** Hằng số gợi ý/giới hạn dùng chung và validation thuần để UI lẫn Service sử dụng.

- [ ] **Step 1: Viết test đỏ cho bảng gợi ý và validation**

```ts
describe('RoutingPriorityPolicy', () => {
  it('publishes the approved suggested priorities', () => {
    expect(ROUTING_PRIORITY_SUGGESTIONS).toEqual({
      Project: 10,
      Customer: 20,
      Technology: 30,
      Region: 40,
      SLA: 50,
      Severity: 50,
      Default: 999,
    });
  });

  it.each([1, 10, 999])('accepts integer priority %s', (priority) => {
    expect(RoutingPriorityPolicy.getError(priority)).toBeUndefined();
  });

  it.each([0, -1, 1.5, 1000, Number.NaN, Number.POSITIVE_INFINITY])(
    'rejects invalid priority %s',
    (priority) => {
      expect(RoutingPriorityPolicy.getError(priority)).toBe(
        'Độ ưu tiên phải là số nguyên từ 1 đến 999.'
      );
    }
  );
});
```

- [ ] **Step 2: Chạy test và xác nhận thất bại vì policy/constants chưa tồn tại**

Run:

```powershell
npm test -- --runInBand test/features/supportOrganization/domain/routing/RoutingPriorityPolicy.test.ts
```

Expected: FAIL do module hoặc export chưa tồn tại.

- [ ] **Step 3: Thêm constants đã duyệt**

Trong `src/features/supportOrganization/constants/index.ts`:

```ts
import type { ScopeType } from '../domain/models/TeamScope';

export const ROUTING_PRIORITY_MIN = 1;
export const ROUTING_PRIORITY_MAX = 999;

export const ROUTING_PRIORITY_SUGGESTIONS: Readonly<Record<ScopeType, number>> = {
  Project: 10,
  Customer: 20,
  Technology: 30,
  Region: 40,
  SLA: 50,
  Severity: 50,
  Default: 999,
};

export const ROUTING_SCOPE_WEIGHTS: Readonly<
  Record<Exclude<ScopeType, 'Default'>, number>
> = {
  Project: 100,
  Customer: 90,
  Technology: 70,
  Region: 50,
  SLA: 40,
  Severity: 40,
};
```

- [ ] **Step 4: Tạo policy validation thuần và export**

Trong `RoutingPriorityPolicy.ts`:

```ts
import { ROUTING_PRIORITY_MAX, ROUTING_PRIORITY_MIN } from '../../constants';

export const ROUTING_PRIORITY_ERROR = 'Độ ưu tiên phải là số nguyên từ 1 đến 999.';

export class RoutingPriorityPolicy {
  public static getError(priority: number): string | undefined {
    return Number.isInteger(priority) &&
      priority >= ROUTING_PRIORITY_MIN &&
      priority <= ROUTING_PRIORITY_MAX
      ? undefined
      : ROUTING_PRIORITY_ERROR;
  }

  public static assertValid(priority: number): void {
    const error = this.getError(priority);
    if (error) throw new Error(error);
  }
}
```

Export policy từ `src/features/supportOrganization/domain/policies/index.ts`.

- [ ] **Step 5: Chạy lại test và tự review dependency direction**

Expected: PASS. Xác nhận `constants` chỉ dùng `import type`, không tạo runtime circular dependency.

- [ ] **Step 6: Review checkpoint**

Run:

```powershell
git diff --check -- src/features/supportOrganization/constants/index.ts src/features/supportOrganization/domain/policies/RoutingPriorityPolicy.ts src/features/supportOrganization/domain/policies/index.ts test/features/supportOrganization/domain/routing/RoutingPriorityPolicy.test.ts
```

Không commit nếu chưa được người dùng cho phép.

---

### Task 2: Chuyển TeamScopeMatcher sang hai giai đoạn và Priority-first

**Files:**

- Modify: `test/features/supportOrganization/domain/routing/TeamScopeMatcher.test.ts`
- Modify: `src/features/supportOrganization/domain/policies/TeamScopeMatcher.ts`

**Depends on:** Task 1.

**Produces:** Danh sách xếp hạng chỉ gồm scope cụ thể hoặc chỉ gồm fallback, không trộn hai loại.

- [ ] **Step 1: Viết/sửa test đỏ cho các invariant chính**

Bao phủ tối thiểu:

```ts
it('lets a smaller priority override scope-type weight', () => {
  // Customer priority 5 phải đứng trước Project priority 10,
  // dù Project có score 100 và Customer có score 90.
});

it('uses score descending only after effective priority is equal', () => {
  // Cùng priority 10: Team Project 100 đứng trước Team Customer 90.
});

it('does not include or score Default when any specific scope matches', () => {
  // Team A: Project P1 + Default; Team B: Project P1.
  // Cả hai vẫn 100 điểm, Default không có reason và không có trong matchedScopes.
});

it('returns only active Default candidates when no specific scope matches', () => {
  // totalScore = 0; xếp priority 100 trước 999; matchedScopes chỉ chứa Default.
});

it('assigns equal score 40 to SLA and Severity', () => {});
```

Cập nhật các test cũ:

- Kỳ vọng 6 kết quả cụ thể thay vì 7 khi context khớp đủ loại.
- `Severity` từ 30 thành 40.
- Bỏ `Default` khỏi test aggregation và danh sách Vietnamese reasons khi có specific match.
- Giữ test bỏ Team/scope inactive.

- [ ] **Step 2: Chạy test matcher và xác nhận thất bại đúng hành vi cũ**

```powershell
npm test -- --runInBand test/features/supportOrganization/domain/routing/TeamScopeMatcher.test.ts
```

Expected: FAIL vì code cũ luôn cộng `Default=1` và sort score trước Priority.

- [ ] **Step 3: Tách vòng match scope cụ thể khỏi vòng fallback**

Implementation shape trong `TeamScopeMatcher.ts`:

```ts
const specificResults = this.matchSpecificScopes(activeTeams, activeScopes, context);
if (specificResults.length > 0) {
  return specificResults.sort(this.compareMatches);
}

return this.buildDefaultFallbacks(activeTeams, activeScopes)
  .sort(this.compareMatches);
```

Mỗi specific result phải giữ hợp đồng DTO hiện tại:

```ts
{
  totalScore: sumOfMatchedSpecificWeights,
  highestPriority: Math.min(...matchedSpecificScopes.map(scope => scope.priority)),
  matchedScopes: matchedSpecificScopes,
  matchReasons: specificReasons,
}
```

`highestPriority` được giữ tên để không phá DTO/UI hiện có, nhưng về nghĩa là **effective Priority = số nhỏ nhất**.

Fallback result:

```ts
{
  totalScore: 0,
  highestPriority: Math.min(...defaultScopes.map(scope => scope.priority)),
  matchedScopes: defaultScopes,
  matchReasons: ['Quy tắc điều hướng Mặc định (Default Fallback)'],
}
```

- [ ] **Step 4: Đổi comparator thành Priority tăng, score giảm, teamCode ổn định**

```ts
private static compareMatches(a: ITeamMatchScore, b: ITeamMatchScore): number {
  if (a.highestPriority !== b.highestPriority) {
    return a.highestPriority - b.highestPriority;
  }
  if (a.totalScore !== b.totalScore) {
    return b.totalScore - a.totalScore;
  }
  return a.teamCode.localeCompare(b.teamCode);
}
```

- [ ] **Step 5: Chạy lại matcher tests**

Expected: PASS toàn bộ test matcher mới và cũ đã cập nhật.

- [ ] **Step 6: Review checkpoint**

Xác nhận không còn `Default: 1`, không còn `Severity: 30`, và không còn nhánh `Default` trong vòng specific matching.

---

### Task 3: Phân biệt conflict specific và Default fallback bằng dữ liệu scope

**Files:**

- Modify: `test/features/supportOrganization/domain/routing/RoutingConflictDetector.test.ts`
- Modify: `src/features/supportOrganization/domain/policies/RoutingConflictDetector.ts`

**Depends on:** Task 2.

**Produces:** `requiresManualDispatch` đúng cho mọi fallback; không dùng điều kiện `totalScore <= 1`.

- [ ] **Step 1: Bổ sung fixture Default đúng cấu trúc**

Mỗi `ITeamMatchScore` fallback trong test phải có `matchedScopes` chứa scope `Default` thật, thay vì mảng rỗng.

- [ ] **Step 2: Viết test đỏ cho ba trường hợp fallback**

```ts
it('suggests a unique top Default but still requires manual confirmation', () => {
  // priority 100 đứng trước 999; suggestedTeam là priority 100;
  // isConflict=false, requiresManualDispatch=true.
});

it('returns conflict when top Default priorities are equal', () => {
  // Không suggestedTeam; isConflict=true; requiresManualDispatch=true.
});

it('does not classify a zero-score non-Default fixture as fallback', () => {
  // Phân loại bằng matchedScopes/scopeType, không bằng điểm.
});
```

- [ ] **Step 3: Chạy test và xác nhận code cũ thất bại**

```powershell
npm test -- --runInBand test/features/supportOrganization/domain/routing/RoutingConflictDetector.test.ts
```

- [ ] **Step 4: Thay magic score bằng kiểm tra loại matched scope**

```ts
const isDefaultFallback = rankedTeams.every(
  team => team.matchedScopes.length > 0 &&
    team.matchedScopes.every(scope => scope.scopeType === 'Default')
);
```

Thứ tự đánh giá:

1. Empty → manual, không suggested Team.
2. Default fallback và Top 2 cùng Priority → conflict/manual.
3. Default fallback có Top 1 duy nhất → suggested Top 1 nhưng manual.
4. Specific Top 2 cùng Priority và score → conflict/manual.
5. Specific clear winner → suggested Top 1, không manual.

- [ ] **Step 5: Chạy lại detector tests và review thông báo tiếng Việt**

Expected: PASS; thông báo Default không nói rằng Default đã “khớp mọi Ticket”.

---

### Task 4: Chặn Priority không hợp lệ tại Service và cho phép nhiều Default Team

**Files:**

- Modify: `test/features/supportOrganization/services/RoutingService.test.ts`
- Modify: `src/features/supportOrganization/services/RoutingService.ts`
- Modify: `src/features/supportOrganization/repositories/MockTeamScopeRepository.ts`

**Depends on:** Tasks 1–3.

**Produces:** Persistence boundary an toàn và mock data thống nhất với quyết định.

- [ ] **Step 1: Viết test đỏ cho validation add/update**

```ts
it.each([0, -1, 1.5, 1000])('rejects invalid add priority %s', async (priority) => {
  await expect(routingService.addTeamScope({
    teamId: 'team-net-hn',
    teamCode: 'TEAM_NET_HN',
    scopeType: 'Project',
    scopeValueKey: `P-${priority}`,
    priority,
    isActive: true,
  })).rejects.toThrow('Độ ưu tiên phải là số nguyên từ 1 đến 999.');
});

it.each([0, -1, 1.5, 1000])('rejects invalid update priority %s', async (priority) => {
  await expect(routingService.updateTeamScope('scope-1', { priority }))
    .rejects.toThrow('Độ ưu tiên phải là số nguyên từ 1 đến 999.');
});
```

- [ ] **Step 2: Viết test đỏ cho nhiều Default Team**

```ts
it('allows active Default scopes on different teams', async () => {
  const check = await routingService.validateScopeConflict({
    teamId: 'team-net-hn',
    teamCode: 'TEAM_NET_HN',
    scopeType: 'Default',
    priority: 100,
    isActive: true,
  });
  expect(check.hasConflict).toBe(false);
});
```

Thêm integration tests cho `suggestTeamForTicket`:

- Project priority 10 thua Customer priority 5.
- Có specific match thì Default không xuất hiện trong `rankedTeams`.
- Không có specific; hai Default priority 100/999 → gợi ý 100 và manual.
- Hai Default cùng Priority → conflict/manual.

- [ ] **Step 3: Chạy service test và xác nhận thất bại**

```powershell
npm test -- --runInBand test/features/supportOrganization/services/RoutingService.test.ts
```

- [ ] **Step 4: Gọi policy trước mọi ghi dữ liệu**

```ts
public async addTeamScope(scope: Omit<ITeamScope, 'id'>): Promise<ITeamScope> {
  RoutingPriorityPolicy.assertValid(scope.priority);
  // conflict check, then repository write
}

public async updateTeamScope(id: string, scope: Partial<ITeamScope>): Promise<ITeamScope> {
  if (scope.priority !== undefined) {
    RoutingPriorityPolicy.assertValid(scope.priority);
  }
  // existing update flow
}
```

Không dùng `scope.priority || 1`; nếu cần dựng object để kiểm tra conflict, dùng `scope.priority ?? existingPriority` hoặc chỉ kiểm tra các trường thực sự có trong request. `0` phải bị từ chối, không được âm thầm đổi thành `1`.

- [ ] **Step 5: Nới conflict validation riêng cho Default**

Trong `validateScopeConflict`, giữ logic chống trùng specific scope giữa các Team, nhưng `Default` không còn là conflict xuyên Team:

```ts
if (scope.scopeType === 'Default') {
  return { hasConflict: false };
}
```

Đặt nhánh này sau kiểm tra inactive và trước truy vấn/tìm conflicting specific scope.

- [ ] **Step 6: Đồng bộ mock Default Priority**

Đổi `MockTeamScopeRepository` từ `priority: 1` thành `priority: 999`.

- [ ] **Step 7: Chạy lại service/repository tests**

```powershell
npm test -- --runInBand test/features/supportOrganization/services/RoutingService.test.ts test/features/supportOrganization/repositories/MockTeamScopeRepository.test.ts
```

Expected: PASS.

---

### Task 5: Tự điền gợi ý trên TeamScopeFormDialog mà không ghi đè người dùng

**Files:**

- Create: `test/features/supportOrganization/ui/TeamScopeFormDialog.test.ts`
- Modify: `src/features/supportOrganization/ui/components/TeamScopeFormDialog.tsx`

**Depends on:** Task 1.

**Produces:** UX gợi ý theo scope type, edit-safe, và validation inline.

- [ ] **Step 1: Dựng test harness React 17 cho form**

Mock `@core/ui` Modal/Button thành component đơn giản có render `children` và `footer`; dùng `react-test-renderer` để gọi props của Fluent UI `Dropdown`/`TextField`. File phải là `.test.ts` vì `jest.config.js` không chạy `.test.tsx`.

- [ ] **Step 2: Viết test đỏ cho auto-suggestion**

Bao phủ:

```ts
it.each([
  ['Project', '10'],
  ['Customer', '20'],
  ['Technology', '30'],
  ['Region', '40'],
  ['SLA', '50'],
  ['Severity', '50'],
  ['Default', '999'],
])('suggests %s priority for untouched new form', async (scopeType, expected) => {});

it('does not overwrite a manually edited priority when scope type changes', async () => {});
it('preserves an existing priority when editing and scope type changes', async () => {});
```

- [ ] **Step 3: Viết test đỏ cho validation và payload**

Bao phủ blank, `0`, số âm, số thập phân, `1000`; `onSave` không được gọi. Với `1` và `999`, payload gửi đi phải là number nguyên tương ứng.

- [ ] **Step 4: Chạy form tests và xác nhận thất bại**

```powershell
npm test -- --runInBand test/features/supportOrganization/ui/TeamScopeFormDialog.test.ts
```

- [ ] **Step 5: Đổi state Priority sang raw string và theo dõi quyền sở hữu giá trị**

Implementation shape:

```ts
const [priorityInput, setPriorityInput] = React.useState<string>('10');
const [priorityError, setPriorityError] = React.useState<string | undefined>();
const priorityWasEditedRef = React.useRef<boolean>(false);

// New form
priorityWasEditedRef.current = false;
setPriorityInput(String(ROUTING_PRIORITY_SUGGESTIONS.Project));

// Edit form: coi giá trị đã có là do người dùng/dữ liệu sở hữu
priorityWasEditedRef.current = true;
setPriorityInput(String(initialScope.priority));
```

Khi đổi loại:

```ts
if (!priorityWasEditedRef.current) {
  setPriorityInput(String(ROUTING_PRIORITY_SUGGESTIONS[newType]));
}
```

Khi người dùng gõ:

```ts
priorityWasEditedRef.current = true;
setPriorityInput(val || '');
setPriorityError(undefined);
```

- [ ] **Step 6: Validate trước submit, không fallback ngầm về 1**

```ts
const parsedPriority = Number(priorityInput);
const nextPriorityError = RoutingPriorityPolicy.getError(parsedPriority);
if (nextPriorityError) {
  setPriorityError(nextPriorityError);
  return;
}
```

Gắn `min={1}`, `max={999}`, `step={1}` và `errorMessage={priorityError}` vào `TextField`. Payload dùng `priority: parsedPriority`, không dùng `Number(priority) || 1`.

- [ ] **Step 7: Chuẩn hóa helper text**

Hiển thị đúng nội dung đã chốt:

> Số nhỏ hơn có ưu tiên cao hơn. Giá trị này có thể ghi đè thứ tự mặc định của loại phạm vi.

Giữ mô tả Default hiện có vì đã đúng: chỉ áp dụng khi không có phạm vi cụ thể khớp.

- [ ] **Step 8: Chạy lại form tests**

Expected: PASS.

---

### Task 6: Bỏ mã màu Priority đang diễn giải ngược trong danh sách

**Files:**

- Modify: `src/features/supportOrganization/ui/components/TeamScopeListPanel.tsx`
- Modify: `test/features/supportOrganization/ui/TeamScopeListPanel.test.ts`

**Depends on:** Task 5.

**Produces:** Badge Priority trung tính, không ám chỉ số lớn hơn là ưu tiên cao hơn.

- [ ] **Step 1: Viết test đỏ cho ngữ nghĩa badge**

Thêm assertion rằng badge có title giải thích chiều ưu tiên:

```ts
expect(root.findByProps({
  title: 'Độ ưu tiên 10. Số nhỏ hơn có ưu tiên cao hơn.',
})).toBeDefined();
```

- [ ] **Step 2: Xóa điều kiện đảo nghĩa `priority >= 10`**

Thay badge phân màu `isHigh` bằng một style trung tính duy nhất:

```tsx
<span
  title={`Độ ưu tiên ${item.priority}. Số nhỏ hơn có ưu tiên cao hơn.`}
  style={{
    fontSize: '11px',
    padding: '2px 6px',
    borderRadius: '4px',
    fontWeight: 600,
    backgroundColor: '#f3f2f1',
    color: '#323130',
    border: '1px solid #e1dfdd',
    display: 'inline-block',
  }}
>
  Ưu tiên {item.priority}
</span>
```

Không tạo các nhãn “cao/trung bình/thấp” theo ngưỡng tùy ý, vì Priority là thứ tự tương đối và cho phép admin ghi đè.

- [ ] **Step 3: Chạy test UI đang được Jest nhận diện**

```powershell
npm test -- --runInBand test/features/supportOrganization/ui/TeamScopeListPanel.test.ts test/features/supportOrganization/ui/TeamScopeFormDialog.test.ts
```

Expected: PASS. Không sửa file `TeamScopeListPanel.test.tsx` vì file đó hiện không thuộc `testMatch`.

---

### Task 7: Đồng bộ design docs cũ với quyết định đã duyệt

**Files:**

- Modify: `.docs/superpowers/specs/2026-07-30-adm-phase-3-routing-design.md`
- Modify: `.docs/superpowers/specs/2026-08-01-routing-scope-table-ui-design.md`
- Verify only: `.docs/knowledge/decisions/adm-routing-priority-default-fallback.md`

**Depends on:** Tasks 2–6.

**Produces:** Không còn tài liệu nội bộ mô tả Default luôn cộng 1 hoặc số lớn là ưu tiên cao.

- [ ] **Step 1: Sửa spec Routing Phase 3**

Cập nhật bảng/quy trình:

- `Severity` bằng 40, cùng cấp `SLA`.
- `Default` không có score trong vòng specific.
- Comparator là Priority tăng trước, score giảm sau.
- Default chỉ chạy ở vòng fallback, nhiều Default được xếp theo Priority.
- Unique Default vẫn `requiresManualDispatch=true`; Default đồng hạng là conflict.

- [ ] **Step 2: Sửa spec bảng UI**

Xóa quy ước sai “mức cao >= 10 / mức thấp < 5”; thay bằng badge trung tính và helper “số nhỏ hơn ưu tiên cao hơn”. Thêm bảng suggested Priority đã duyệt.

- [ ] **Step 3: Đối chiếu decision record**

Chạy:

```powershell
rg -n "Default.*1 điểm|Severity.*30|>= 10|số lớn.*ưu tiên cao" .docs/superpowers/specs .docs/knowledge/decisions
```

Expected: Không còn mô tả mâu thuẫn trong hai spec vừa cập nhật; decision record giữ nguyên nội dung đã chốt.

---

### Task 8: Verification tích hợp và checkpoint responsive

**Files:** Không tạo file mới trừ khi test phát hiện regression cần sửa đúng phạm vi.

**Depends on:** Tasks 1–7.

**Produces:** Bằng chứng test/build và kiểm tra giao diện trên ba breakpoint bắt buộc.

- [ ] **Step 1: Chạy toàn bộ focused test ADM routing**

```powershell
npm test -- --runInBand test/features/supportOrganization/domain/routing test/features/supportOrganization/services/RoutingService.test.ts test/features/supportOrganization/repositories/MockTeamScopeRepository.test.ts test/features/supportOrganization/ui/TeamScopeFormDialog.test.ts test/features/supportOrganization/ui/TeamScopeListPanel.test.ts test/features/supportOrganization/ui/RoutingSimulatorPanel.test.ts
```

Expected: PASS, không snapshot/update test để che lỗi.

- [ ] **Step 2: Chạy toàn bộ supportOrganization tests**

```powershell
npm test -- --runInBand test/features/supportOrganization
```

Expected: PASS.

- [ ] **Step 3: Build production SPFx**

```powershell
npm run build
```

Expected: exit code 0, không có TypeScript/bundle/package error.

- [ ] **Step 4: Kiểm tra UI tại ba breakpoint**

Mở màn ADM → Nhóm hỗ trợ → Phạm vi nhận Ticket → Thêm quy tắc, kiểm tra:

| Checkpoint | Kích thước tham chiếu | Tiêu chí |
|---|---:|---|
| Mobile | `390 × 844` (`<=768`) | Modal không tràn ngang; dropdown, Priority, lỗi inline và hai nút thao tác đều nhìn/chạm được |
| Tablet | `820 × 1180` (`769–1024`) | Nội dung không bị che; helper text wrap đúng; dropdown mở không vượt viewport |
| Desktop | `1440 × 900` (`>=1025`) | Modal medium cân đối; bảng hiển thị badge Priority và tooltip đúng |

Tại mỗi breakpoint thực hiện nhanh bốn kịch bản: đổi `Project → Customer`, sửa Priority rồi đổi loại, chọn `Default`, nhập `0`/`1000` và thử lưu.

- [ ] **Step 5: Review diff có mục tiêu**

```powershell
git diff --check -- src/features/supportOrganization test/features/supportOrganization
git status --short
```

Phân biệt rõ thay đổi của implementation này với thay đổi đã có sẵn của người dùng. Không stage/commit.

- [ ] **Step 6: Recheck dependency/impact trước khi bàn giao**

Nếu GitNexus đã có repo `ctin-tss`, chạy `mcp__gitnexus__detect_changes` với scope các file đã sửa. Nếu vẫn chưa được index, dùng `rg` xác nhận mọi consumer của `highestPriority`, `RoutingService`, `TeamScopeMatcher`, `RoutingConflictDetector`, `ROUTING_PRIORITY_SUGGESTIONS` và ghi hạn chế này trong bàn giao.

---

## Tiêu chí hoàn tất

- Priority số nhỏ hơn luôn xếp trước, score chỉ phân xử khi Priority bằng nhau.
- `Default` không xuất hiện, không cộng điểm và không thêm reason khi có specific match.
- Nhiều Default Team hợp lệ; unique top fallback được gợi ý nhưng vẫn manual; đồng hạng trả conflict.
- UI tự điền đúng `10/20/30/40/50/50/999`, không ghi đè số đã sửa hoặc dữ liệu edit.
- UI và Service cùng từ chối Priority ngoài số nguyên `1..999`.
- Badge danh sách không còn diễn giải ngược bằng `priority >= 10`.
- Focused tests, toàn bộ supportOrganization tests, SPFx production build và ba checkpoint responsive đều đạt.
- Không thay đổi SRS, không commit/push, không làm mất thay đổi có sẵn trong worktree.
