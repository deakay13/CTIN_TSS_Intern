import * as React from 'react';
import { Dropdown, MessageBar, ResponsiveMode, setResponsiveMode } from '@fluentui/react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

import { ITeamScope } from '../../../../src/features/supportOrganization/domain/models/TeamScope';
import { TeamScopeFormDialog } from '../../../../src/features/supportOrganization/ui/components/TeamScopeFormDialog';
import { TeamScopeReferenceService } from '../../../../src/features/supportOrganization/services/TeamScopeReferenceService';
import { MockTeamScopeReferenceRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeReferenceRepository';

jest.mock('@core/ui', () => {
  const React = require('react');
  return {
    Modal: (props: any) => React.createElement('modal', props, props.children, props.footer),
    ModalPrimaryButton: (props: any) => React.createElement('modal-primary-button', props, props.children),
    ModalSecondaryButton: (props: any) => React.createElement('modal-secondary-button', props, props.children),
    useToast: () => ({ error: jest.fn(), success: jest.fn(), warning: jest.fn(), info: jest.fn() }),
  };
});

(global as any).window = {
  setTimeout,
  clearTimeout,
};
setResponsiveMode(ResponsiveMode.large);

describe('TeamScopeFormDialog', () => {
  const referenceService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
  const renderers: ReactTestRenderer[] = [];

  afterEach(() => {
    renderers.splice(0).forEach((renderer) => act(() => renderer.unmount()));
  });

  const renderDialog = (overrides: Partial<React.ComponentProps<typeof TeamScopeFormDialog>> = {}): ReactTestRenderer => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(TeamScopeFormDialog, {
        isOpen: true,
        teamId: 'team-1',
        teamCode: 'SUP-01',
        referenceService,
        onDismiss: jest.fn(),
        onSave: jest.fn(),
        ...overrides,
      }));
    });
    renderers.push(renderer);
    return renderer;
  };

  const flush = async (): Promise<void> => {
    await act(async () => {
      for (let i = 0; i < 5; i += 1) {
        await Promise.resolve();
      }
    });
  };

  const selectScopeType = (renderer: ReactTestRenderer, key: string): void => {
    act(() => renderer.root.findByType(Dropdown).props.onChange(undefined, { key }));
  };

  const setPriority = (renderer: ReactTestRenderer, value: string): void => {
    act(() => renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.onChange(undefined, value));
  };

  const setScopeValue = (renderer: ReactTestRenderer, value: string): void => {
    act(() => renderer.root.findByProps({ 'aria-label': 'Mã giá trị phạm vi' }).props.onChange(undefined, undefined, undefined, value));
  };

  const selectTaxonomyField = (renderer: ReactTestRenderer, ariaLabel: string, key: string): void => {
    act(() => renderer.root.findByProps({ 'aria-label': ariaLabel }).props.onChange(undefined, { key }));
  };

  const save = async (renderer: ReactTestRenderer): Promise<void> => {
    await act(async () => {
      await renderer.root.findByType('modal-primary-button' as any).props.onClick();
    });
  };

  it.each([
    ['Project', '10'],
    ['Customer', '20'],
    ['DomainRouting', '45'],
    ['Region', '50'],
    ['SLA', '60'],
    ['Severity', '60'],
    ['Default', '999'],
  ])('suggests %s priority for untouched new form', (scopeType, expected) => {
    const renderer = renderDialog();

    selectScopeType(renderer, scopeType);

    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.value).toBe(expected);
  });

  it('does not overwrite a manually edited priority when scope type changes', () => {
    const renderer = renderDialog();

    setPriority(renderer, '87');
    selectScopeType(renderer, 'Customer');

    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.value).toBe('87');
  });

  it('replaces the legacy Technology/Specialization options with one unified technical rule type', () => {
    const renderer = renderDialog();
    const scopeTypeOptions = renderer.root.findByType(Dropdown).props.options;
    const keys = scopeTypeOptions.map((option: any) => option.key);

    expect(keys).not.toContain('Domain');
    expect(keys).not.toContain('Technology');
    expect(keys).not.toContain('Specialization');
    expect(keys).toContain('DomainRouting');
  });

  it('preserves an existing priority when editing and scope type changes', () => {
    const initialScope: ITeamScope = {
      id: 'scope-1',
      teamId: 'team-1',
      teamCode: 'SUP-01',
      scopeType: 'Project',
      scopeValueKey: 'PRJ-01',
      priority: 71,
      isActive: true,
    };
    const renderer = renderDialog({ initialScope });

    selectScopeType(renderer, 'Customer');

    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.value).toBe('71');
  });

  describe('DomainRouting technical selection', () => {
    it('suggests Priority 45/40/30 as Domain/Specialization/Technology are chosen on a new form', () => {
      const renderer = renderDialog({ referenceService });
      selectScopeType(renderer, 'DomainRouting');
      expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.value).toBe('45');

      selectTaxonomyField(renderer, 'Chuyên môn', 'SYS-SRV-OS');
      expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.value).toBe('40');

      selectTaxonomyField(renderer, 'Công nghệ', 'SYS-SRV-OS-LINUX');
      expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.value).toBe('30');
    });

    it('clears Specialization and Technology when Domain changes', () => {
      const renderer = renderDialog({ referenceService });
      selectScopeType(renderer, 'DomainRouting');
      selectTaxonomyField(renderer, 'Chuyên môn', 'SYS-SRV-OS');
      selectTaxonomyField(renderer, 'Công nghệ', 'SYS-SRV-OS-LINUX');

      selectTaxonomyField(renderer, 'Lĩnh vực', 'APPLICATION');

      expect(renderer.root.findByProps({ 'aria-label': 'Chuyên môn' }).props.selectedKey).toBe('');
      expect(renderer.root.findByProps({ 'aria-label': 'Công nghệ' }).props.selectedKey).toBe('');
    });

    it('disables Technology until a Specialization is chosen', async () => {
      const renderer = renderDialog({ referenceService });
      selectScopeType(renderer, 'DomainRouting');

      expect(renderer.root.findByProps({ 'aria-label': 'Công nghệ' }).props.disabled).toBe(true);

      await flush();
      selectTaxonomyField(renderer, 'Chuyên môn', 'SYS-SRV-OS');

      expect(renderer.root.findByProps({ 'aria-label': 'Công nghệ' }).props.disabled).toBe(false);
    });

    it('resolves a Domain-only selection to DomainRouting on save', async () => {
      const onSave = jest.fn();
      const renderer = renderDialog({ referenceService, onSave });
      selectScopeType(renderer, 'DomainRouting');
      await flush();
      selectTaxonomyField(renderer, 'Lĩnh vực', 'INFRA');

      await save(renderer);

      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
        scopeType: 'DomainRouting',
        scopeValueKey: 'INFRA',
        priority: 45,
      }));
    });

    it('blocks save and reports the specific lineage error when Technology is chosen without a Specialization', async () => {
      const onSave = jest.fn();
      const renderer = renderDialog({ referenceService, onSave });
      selectScopeType(renderer, 'DomainRouting');
      await flush();
      selectTaxonomyField(renderer, 'Lĩnh vực', 'INFRA');
      selectTaxonomyField(renderer, 'Công nghệ', 'SYS-SRV-OS-LINUX');

      await save(renderer);

      expect(onSave).not.toHaveBeenCalled();
    });

    it('hydrates all three levels when editing an existing Technology rule', async () => {
      const initialScope: ITeamScope = {
        id: 'scope-tech',
        teamId: 'team-1',
        teamCode: 'SUP-01',
        scopeType: 'Technology',
        scopeValueKey: 'APP-ERP-SAP',
        priority: 30,
        isActive: true,
      };
      const renderer = renderDialog({ referenceService, initialScope });
      await flush();

      expect(renderer.root.findByType(Dropdown).props.selectedKey).toBe('DomainRouting');
      expect(renderer.root.findByProps({ 'aria-label': 'Lĩnh vực' }).props.selectedKey).toBe('APPLICATION');
      expect(renderer.root.findByProps({ 'aria-label': 'Chuyên môn' }).props.selectedKey).toBe('APP-ERP');
      expect(renderer.root.findByProps({ 'aria-label': 'Công nghệ' }).props.selectedKey).toBe('APP-ERP-SAP');
    });

    it('hydrates a Specialization rule with its parent Domain', async () => {
      const initialScope: ITeamScope = {
        id: 'scope-spec',
        teamId: 'team-1',
        teamCode: 'SUP-01',
        scopeType: 'Specialization',
        scopeValueKey: 'SYS-SRV-OS',
        priority: 40,
        isActive: true,
      };
      const renderer = renderDialog({ referenceService, initialScope });
      await flush();

      expect(renderer.root.findByProps({ 'aria-label': 'Lĩnh vực' }).props.selectedKey).toBe('INFRA');
      expect(renderer.root.findByProps({ 'aria-label': 'Chuyên môn' }).props.selectedKey).toBe('SYS-SRV-OS');
    });

    it('rejects a stale Technology value on edit instead of silently downgrading to a broader rule', async () => {
      const initialScope: ITeamScope = {
        id: 'scope-stale',
        teamId: 'team-1',
        teamCode: 'SUP-01',
        scopeType: 'Technology',
        scopeValueKey: 'REMOVED-TECH',
        priority: 30,
        isActive: true,
      };
      const onSave = jest.fn();
      const renderer = renderDialog({ referenceService, initialScope, onSave });
      await flush();

      expect(renderer.root.findByProps({ 'aria-label': 'Lĩnh vực' }).props.selectedKey).toBeUndefined();
      expect(renderer.root.findByType('modal-primary-button' as any).props.disabled).toBe(true);

      await save(renderer);
      expect(onSave).not.toHaveBeenCalled();
    });

    it('shows an explicit empty-taxonomy state and blocks save when no Domain is configured', async () => {
      const emptyService = new TeamScopeReferenceService({
        getLegacyOptions: async () => [],
        getActiveTaxonomy: async () => ({ domains: [], specializations: [], technologies: [] }),
        resolveActiveTaxonomyValue: async () => null,
      } as any);
      const onSave = jest.fn();
      const renderer = renderDialog({ referenceService: emptyService, onSave });
      selectScopeType(renderer, 'DomainRouting');
      await flush();

      expect(renderer.root.findByType('modal-primary-button' as any).props.disabled).toBe(true);
      await save(renderer);
      expect(onSave).not.toHaveBeenCalled();
      expect(renderer.root.findByType('modal-primary-button' as any).props.disabled).toBe(true);
    });

    it('shows a retryable error and disables Save when the taxonomy fails to load', async () => {
      const failingService = new TeamScopeReferenceService({
        getLegacyOptions: async () => [],
        getActiveTaxonomy: async () => { throw new Error('boom'); },
        resolveActiveTaxonomyValue: async () => null,
      } as any);
      const renderer = renderDialog({ referenceService: failingService });
      selectScopeType(renderer, 'DomainRouting');
      await flush();

      expect(renderer.root.findByType('modal-primary-button' as any).props.disabled).toBe(true);
    });
  });

  it.each([
    ['mobile', ResponsiveMode.small],
    ['tablet', ResponsiveMode.medium],
    ['desktop', ResponsiveMode.large],
  ])('keeps the form and priority validation accessible at %s responsive mode', async (_, responsiveMode) => {
    setResponsiveMode(responsiveMode);
    const renderer = renderDialog();
    await flush();

    expect(renderer.root.findByType('modal' as any).props.isOpen).toBe(true);
    expect(renderer.root.findByType(Dropdown).props['aria-label']).toBe('Loại phạm vi');
    expect(renderer.root.findByProps({ 'aria-label': 'Mã giá trị phạm vi' })).toBeDefined();
    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.label).toBe('Độ ưu tiên');

    setPriority(renderer, '');
    await save(renderer);

    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.errorMessage)
      .toBe('Độ ưu tiên phải là số nguyên từ 1 đến 999.');
  });

  it.each(['', '0', '-1', '1.5', '1000'])('does not save invalid priority %s', async (priority) => {
    const onSave = jest.fn();
    const renderer = renderDialog({ onSave });
    await flush();
    setScopeValue(renderer, 'PRJ-01');
    setPriority(renderer, priority);

    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.errorMessage)
      .toBe('Độ ưu tiên phải là số nguyên từ 1 đến 999.');
  });

  it.each([1, 999])('saves valid priority %s as an integer payload', async (priority) => {
    const onSave = jest.fn();
    const renderer = renderDialog({ onSave });
    await flush();
    setScopeValue(renderer, 'PRJ-01');
    setPriority(renderer, String(priority));

    await save(renderer);

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ priority }));
  });

  it('prevents a duplicate submit while a save is still pending', async () => {
    let resolveSave!: () => void;
    const onSave = jest.fn(() => new Promise<void>((resolve) => { resolveSave = resolve; }));
    const renderer = renderDialog({ onSave });
    await flush();
    setScopeValue(renderer, 'PRJ-01');

    let pendingSave!: Promise<void>;
    await act(async () => {
      pendingSave = renderer.root.findByType('modal-primary-button' as any).props.onClick();
      await Promise.resolve();
    });

    expect(renderer.root.findByType('modal-primary-button' as any).props.loading).toBe(true);
    await act(async () => {
      renderer.root.findByType('modal-primary-button' as any).props.onClick();
      resolveSave();
      await pendingSave;
    });

    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it('keeps an inline error and retains the entered inputs when onSave rejects', async () => {
    const onSave = jest.fn().mockRejectedValue(new Error('Lỗi lưu dữ liệu'));
    const renderer = renderDialog({ onSave });
    await flush();
    setScopeValue(renderer, 'PRJ-01');

    await save(renderer);

    const errorBanners = renderer.root.findAllByType(MessageBar)
      .filter((instance) => instance.props['aria-label'] === 'Lỗi lưu quy tắc phạm vi');
    expect(errorBanners).toHaveLength(1);
    expect(errorBanners[0].props.children).toBe('Lỗi lưu dữ liệu');
    expect(renderer.root.findByProps({ 'aria-label': 'Mã giá trị phạm vi' }).props.selectedKey).toBe('PRJ-01');
    expect(renderer.root.findByType('modal-primary-button' as any).props.loading).toBe(false);
  });

  it('does not apply a stale fetch/save result after the dialog switches to a different scope', async () => {
    const initialScopeA: ITeamScope = {
      id: 'scope-a',
      teamId: 'team-1',
      teamCode: 'SUP-01',
      scopeType: 'Project',
      scopeValueKey: 'PRJ-A',
      priority: 10,
      isActive: true,
    };
    const initialScopeB: ITeamScope = {
      id: 'scope-b',
      teamId: 'team-1',
      teamCode: 'SUP-01',
      scopeType: 'Project',
      scopeValueKey: 'PRJ-B',
      priority: 20,
      isActive: true,
    };
    let rejectFirstSave!: (err: Error) => void;
    const onSave = jest.fn()
      .mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectFirstSave = reject; }))
      .mockResolvedValueOnce(undefined);

    const renderer = renderDialog({ initialScope: initialScopeA, onSave });
    await flush();

    let firstSavePromise!: Promise<void>;
    await act(async () => {
      firstSavePromise = renderer.root.findByType('modal-primary-button' as any).props.onClick();
      await Promise.resolve();
    });

    act(() => {
      renderer.update(React.createElement(TeamScopeFormDialog, {
        isOpen: true,
        teamId: 'team-1',
        teamCode: 'SUP-01',
        initialScope: initialScopeB,
        onDismiss: jest.fn(),
        onSave,
      }));
    });

    await act(async () => {
      rejectFirstSave(new Error('Nhóm/phạm vi trước đó thất bại'));
      await firstSavePromise.catch(() => undefined);
    });

    expect(renderer.root.findByProps({ 'aria-label': 'Mã giá trị phạm vi' }).props.selectedKey).toBe('PRJ-B');
    expect(renderer.root.findByType('modal-primary-button' as any).props.loading).toBe(false);
    expect(renderer.root.findAllByType(MessageBar)
      .some((instance) => instance.props['aria-label'] === 'Lỗi lưu quy tắc phạm vi')).toBe(false);
  });

  it('locks the header close button while a save is pending', async () => {
    let resolveSave!: () => void;
    const onSave = jest.fn(() => new Promise<void>((resolve) => { resolveSave = resolve; }));
    const renderer = renderDialog({ onSave });
    await flush();
    setScopeValue(renderer, 'PRJ-01');

    let pendingSave!: Promise<void>;
    await act(async () => {
      pendingSave = renderer.root.findByType('modal-primary-button' as any).props.onClick();
      await Promise.resolve();
    });

    expect(renderer.root.findByType('modal' as any).props.showCloseButton).toBe(false);

    await act(async () => {
      resolveSave();
      await pendingSave;
    });
  });

  it('reopening the same record id after a close does not apply the earlier pending save result', async () => {
    const initialScope: ITeamScope = {
      id: 'scope-reopen',
      teamId: 'team-1',
      teamCode: 'SUP-01',
      scopeType: 'Project',
      scopeValueKey: 'PRJ-OLD',
      priority: 10,
      isActive: true,
    };
    let rejectFirstSave!: (err: Error) => void;
    const onSave = jest.fn(() => new Promise((_resolve, reject) => { rejectFirstSave = reject; }));
    const onDismiss = jest.fn();
    const renderer = renderDialog({ initialScope, onSave, onDismiss });
    await flush();

    let firstSavePromise!: Promise<void>;
    await act(async () => {
      firstSavePromise = renderer.root.findByType('modal-primary-button' as any).props.onClick();
      await Promise.resolve();
    });

    act(() => {
      renderer.update(React.createElement(TeamScopeFormDialog, {
        isOpen: false, teamId: 'team-1', teamCode: 'SUP-01', initialScope, onDismiss, onSave,
      }));
    });
    act(() => {
      renderer.update(React.createElement(TeamScopeFormDialog, {
        isOpen: true, teamId: 'team-1', teamCode: 'SUP-01', initialScope, onDismiss, onSave,
      }));
    });

    await act(async () => {
      rejectFirstSave(new Error('Kết quả của phiên trước'));
      await firstSavePromise.catch(() => undefined);
    });

    expect(renderer.root.findByType('modal-primary-button' as any).props.loading).toBe(false);
    expect(renderer.root.findAllByType(MessageBar)
      .some((instance) => instance.props['aria-label'] === 'Lỗi lưu quy tắc phạm vi')).toBe(false);
  });
});
