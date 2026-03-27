import * as React from "react";

export interface IUseModalReturn {
    /** Whether the modal is open */
    isOpen: boolean;
    /** Open the modal */
    open: () => void;
    /** Close the modal */
    close: () => void;
    /** Toggle the modal */
    toggle: () => void;
}

/**
 * Custom hook for managing modal state
 * 
 * @example
 * ```tsx
 * const modal = useModal();
 * 
 * return (
 *   <>
 *     <button onClick={modal.open}>Mở Modal</button>
 *     <Modal isOpen={modal.isOpen} onClose={modal.close} title="Tiêu đề">
 *       Nội dung...
 *     </Modal>
 *   </>
 * );
 * ```
 */
export const useModal = (initialState: boolean = false): IUseModalReturn => {
    const [isOpen, setIsOpen] = React.useState(initialState);

    const open = React.useCallback(() => {
        setIsOpen(true);
    }, []);

    const close = React.useCallback(() => {
        setIsOpen(false);
    }, []);

    const toggle = React.useCallback(() => {
        setIsOpen((prev) => !prev);
    }, []);

    return {
        isOpen,
        open,
        close,
        toggle,
    };
};

export default useModal;
