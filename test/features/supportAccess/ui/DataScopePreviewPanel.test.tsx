import * as React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    DetailsList: ({ items }: any) => React.createElement('details-list', { items }),
    Dropdown: component('dropdown'), Icon: component('icon'), IconButton: component('icon-button'),
    MessageBar: component('message-bar'), Panel: component('panel'), PrimaryButton: (props: any) => React.createElement('primary-button', props, props.text),
    Spinner: component('spinner'), Stack: component('stack'), Text: component('text'), TextField: component('text-field'),
    MessageBarType: { info: 0, warning: 1, error: 2 }, PanelType: { custom: 0 }, SelectionMode: { none: 0 }, SpinnerSize: { small: 0 },
  };
});
jest.mock('@core/hooks', () => ({ useIsMobile: () => false }));

import { DataScopePreviewPanel } from '../../../../src/features/supportAccess/ui/components/DataScopePreviewPanel';
import DataScopePreviewService from '../../../../src/features/supportAccess/services/DataScopePreviewService';
import type { IDataScopePreviewDataSource } from '../../../../src/features/supportAccess/services/IDataScopePreviewDataSource';
import type { PermissionAssignment } from '../../../../src/features/supportAccess/domain/models';

const assignment: PermissionAssignment = {
  id: 1, principalKey: 'viewer@ctin.vn', principalType: 'User', permissionSetId: 1,
  permissionSetCode: 'ADM_SYS_ADMIN', dataScopeJson: '{"scopeType":"All"}', isActive: true,
};

const flush = async (): Promise<void> => { await Promise.resolve(); await Promise.resolve(); };

const render = async (previewService?: DataScopePreviewService): Promise<ReactTestRenderer> => {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(DataScopePreviewPanel, {
      isOpen: true, onDismiss: jest.fn(), assignments: [assignment], initialAssignmentId: 1,
      defaultTestUserEmail: 'viewer@ctin.vn', previewService,
    }));
    await flush();
  });
  return renderer;
};

describe('DataScopePreviewPanel', () => {
  it('shows the SharePoint banner, loaded count and load-more action', async () => {
    const source: jest.Mocked<IDataScopePreviewDataSource> = {
      loadPage: jest.fn().mockResolvedValue({ tickets: [{ id: 1, ticketNumber: 'TKT-001', participantEmails: [] }], continuationToken: 'next' }),
    };
    const renderer = await render(new DataScopePreviewService(source));
    const text = JSON.stringify(renderer.toJSON());
    expect(text).toContain('được truy vấn trực tiếp từ SharePoint');
    expect(text).toContain('Đã tải ');
    expect(text).toContain('Ticket phù hợp');
    expect(renderer.root.find((node) => (node.type as any) === 'primary-button').props.text).toBe('Tải thêm');
  });

  it('shows unavailable state instead of a mock data fallback outside SharePoint', async () => {
    const renderer = await render(undefined);
    const text = JSON.stringify(renderer.toJSON());
    expect(text).toContain('Dữ liệu Ticket thật chỉ khả dụng khi hệ thống đang kết nối SharePoint.');
    expect(text).not.toContain('TKT-MP-');
  });
});
