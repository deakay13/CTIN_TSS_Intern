import type {
  IMobileActionItem,
  IMobileActionState,
  MobileActionHostAction,
} from "./types";

/**
 * Default initial state for mobile dynamic actions host.
 */
export const INITIAL_MOBILE_ACTION_STATE: IMobileActionState = Object.freeze({
  activeOwnerKey: null,
  actions: Object.freeze([]),
  isMenuOpen: false,
});

/**
 * Sanitizes action list by filtering out invisible items and de-duplicating by action id.
 * Preserves the first occurrence for duplicate action IDs.
 */
export const sanitizeActions = (
  rawActions: readonly IMobileActionItem[] | undefined | null,
): readonly IMobileActionItem[] => {
  if (!rawActions || rawActions.length === 0) {
    return Object.freeze([]);
  }

  const seenIds = new Set<string>();
  const sanitized: IMobileActionItem[] = [];

  for (let i = 0; i < rawActions.length; i++) {
    const item = rawActions[i];
    if (!item) continue;

    // Filter out explicitly hidden actions (visible defaults to true)
    if (item.visible === false) {
      continue;
    }

    // De-duplicate by item.id
    if (!seenIds.has(item.id)) {
      seenIds.add(item.id);
      sanitized.push(item);
    }
  }

  return Object.freeze(sanitized);
};

/**
 * Pure reducer for mobile dynamic actions host state management.
 */
export const mobileActionReducer = (
  state: IMobileActionState = INITIAL_MOBILE_ACTION_STATE,
  action: MobileActionHostAction,
): IMobileActionState => {
  switch (action.type) {
    case "REGISTER_ACTIONS": {
      const sanitized = sanitizeActions(action.payload.actions);
      const isOwnerChanged = state.activeOwnerKey !== action.payload.ownerKey;

      return {
        activeOwnerKey: action.payload.ownerKey,
        actions: sanitized,
        // Close menu on owner change or if the registered set is empty
        isMenuOpen: isOwnerChanged || sanitized.length === 0 ? false : state.isMenuOpen,
      };
    }

    case "UPDATE_ACTIONS": {
      // Only active owner or an uninitialized state can update actions
      if (state.activeOwnerKey !== null && state.activeOwnerKey !== action.payload.ownerKey) {
        return state;
      }

      const sanitized = sanitizeActions(action.payload.actions);
      return {
        activeOwnerKey: action.payload.ownerKey,
        actions: sanitized,
        isMenuOpen: sanitized.length === 0 ? false : state.isMenuOpen,
      };
    }

    case "UNREGISTER_ACTIONS": {
      // Only clear if the unregistering owner is the currently active owner
      if (state.activeOwnerKey !== action.payload.ownerKey) {
        return state;
      }

      return {
        activeOwnerKey: null,
        actions: Object.freeze([]),
        isMenuOpen: false,
      };
    }

    case "SET_MENU_OPEN": {
      const requestedOpen = action.payload.isOpen;

      // Cannot open menu when there are no available actions
      if (requestedOpen && state.actions.length === 0) {
        return state.isMenuOpen ? { ...state, isMenuOpen: false } : state;
      }

      if (state.isMenuOpen === requestedOpen) {
        return state;
      }

      return {
        ...state,
        isMenuOpen: requestedOpen,
      };
    }

    case "TOGGLE_MENU": {
      if (state.isMenuOpen) {
        return {
          ...state,
          isMenuOpen: false,
        };
      }

      // Only open if actions are available
      if (state.actions.length > 0) {
        return {
          ...state,
          isMenuOpen: true,
        };
      }

      return state;
    }

    default:
      return state;
  }
};
