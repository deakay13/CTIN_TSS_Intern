import * as React from 'react';
import { Panel, PanelType, Stack, Text } from '@fluentui/react';
import type { IPermissionPreviewRow } from '../../domain/models';

export interface IPermissionPreviewSourceDrawerProps {
  row: IPermissionPreviewRow | null;
  onDismiss: () => void;
}

export const PermissionPreviewSourceDrawer: React.FC<IPermissionPreviewSourceDrawerProps> = ({ row, onDismiss }) => (
  <Panel
    isOpen={Boolean(row)}
    onDismiss={onDismiss}
    type={PanelType.medium}
    headerText={row ? `Nguồn gán quyền: ${row.actionCode}` : 'Nguồn gán quyền'}
  >
    <Stack tokens={{ childrenGap: 12 }}>
      {row?.sources.length ? row.sources.map((source) => (
        <Stack key={String(source.assignmentId)} styles={{ root: { border: '1px solid #d1d5db', borderRadius: 8, padding: 12 } }}>
          <Text variant="mediumPlus">{source.principalType}: {source.principalKey}</Text>
          <Text>Tập quyền: {source.permissionSetCode}</Text>
          <Text>Phạm vi: {source.grantedScopeType}{source.grantedKeys?.length ? ` (${source.grantedKeys.join(', ')})` : ''}</Text>
        </Stack>
      )) : <Text>Chưa có nguồn gán trực tiếp để hiển thị.</Text>}
      {row?.issues.map((issue) => <Text key={String(issue.assignmentId)} styles={{ root: { color: '#a4262c' } }}>{issue.message}</Text>)}
    </Stack>
  </Panel>
);
