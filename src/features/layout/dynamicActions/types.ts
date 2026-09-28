/**
 * Visual intent / priority level for mobile dynamic actions
 */
export type MobileActionIntent = "primary" | "neutral" | "danger";

/**
 * Single mobile action definition
 */
export interface IMobileActionItem {
  /**
   * Unique identifier of the action within an owner's action set.
   */
  readonly id: string;

  /**
   * Text label displayed alongside the action icon.
   */
  readonly label: string;

  /**
   * Fluent UI v8 icon name string (e.g. 'Add', 'Refresh', 'Filter').
   */
  readonly iconName: string;

  /**
   * Callback invoked when the user taps or clicks the action.
   */
  readonly onInvoke: () => void | Promise<void>;

  /**
   * Whether the action is visible. Defaults to true.
   * If false, the action is omitted from host state.
   */
  readonly visible?: boolean;

  /**
   * Whether the action is disabled. Defaults to false.
   */
  readonly disabled?: boolean;

  /**
   * Whether the action is in a loading/executing state. Defaults to false.
   */
  readonly loading?: boolean;

  /**
   * Semantic visual intent. Defaults to 'neutral'.
   */
  readonly intent?: MobileActionIntent;

  /**
   * Optional badge text or counter (e.g. active filter count).
   */
  readonly badgeText?: string | number;

  /**
   * Optional accessible aria-label override.
   */
  readonly ariaLabel?: string;

  /**
   * Optional test identifier for automated testing.
   */
  readonly testId?: string;

}

/**
 * Key identifying the owner component or route of an action set.
 */
export type MobileActionOwnerKey = string;

/**
 * State shape for mobile dynamic actions host.
 */
export interface IMobileActionState {
  /**
   * Current active owner key, or null if no actions are registered.
   */
  readonly activeOwnerKey: MobileActionOwnerKey | null;

  /**
   * List of visible, de-duplicated actions for the active owner.
   */
  readonly actions: readonly IMobileActionItem[];

  /**
   * Whether the dynamic action menu is currently open/expanded.
   */
  readonly isMenuOpen: boolean;
}

/**
 * Action types for the mobile action pure reducer.
 */
export type MobileActionHostAction =
  | {
      type: "REGISTER_ACTIONS";
      payload: {
        ownerKey: MobileActionOwnerKey;
        actions: readonly IMobileActionItem[];
      };
    }
  | {
      type: "UPDATE_ACTIONS";
      payload: {
        ownerKey: MobileActionOwnerKey;
        actions: readonly IMobileActionItem[];
      };
    }
  | {
      type: "UNREGISTER_ACTIONS";
      payload: {
        ownerKey: MobileActionOwnerKey;
      };
    }
  | {
      type: "SET_MENU_OPEN";
      payload: {
        isOpen: boolean;
      };
    }
  | {
      type: "TOGGLE_MENU";
    };

/**
 * Context port exposed to React components and hooks.
 */
export interface IMobileActionHostPort {
  readonly state: IMobileActionState;
  registerActions(
    ownerKey: MobileActionOwnerKey,
    actions: readonly IMobileActionItem[],
  ): void;
  unregisterActions(ownerKey: MobileActionOwnerKey): void;
  setMenuOpen(isOpen: boolean): void;
  toggleMenu(): void;
}
