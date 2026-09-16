export const MDM_PERMISSION_ACTION_CODES = {
  MDM_CUSTOMER_VIEW: 'mdm.customer.view',
  MDM_CUSTOMER_MANAGE: 'mdm.customer.manage',
  MDM_PROJECT_VIEW: 'mdm.project.view',
  MDM_PROJECT_MANAGE: 'mdm.project.manage',
  MDM_DEVICE_VIEW: 'mdm.device.view',
  MDM_DEVICE_MANAGE: 'mdm.device.manage',
  MDM_SERIAL_SEARCH: 'mdm.serial.search',
  MDM_SERIAL_REPLACE: 'mdm.serial.replace',
  MDM_IMPORT_EXECUTE: 'mdm.import.execute',
  MDM_TICKET_CHANNEL_VIEW: 'mdm.ticket_channel.view',
  MDM_TICKET_CHANNEL_MANAGE: 'mdm.ticket_channel.manage',
} as const;

export type MdmPermissionActionCode = typeof MDM_PERMISSION_ACTION_CODES[keyof typeof MDM_PERMISSION_ACTION_CODES];

export const MDM_PERMISSION_ACTION_CODE_LIST: readonly MdmPermissionActionCode[] = Object.freeze(
  Object.keys(MDM_PERMISSION_ACTION_CODES).map((key) =>
    MDM_PERMISSION_ACTION_CODES[key as keyof typeof MDM_PERMISSION_ACTION_CODES],
  ),
);
