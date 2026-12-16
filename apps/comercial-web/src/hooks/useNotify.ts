import { getApiErrorMessage } from "@/store/api/apiService";
import { useAppDispatch } from "@/store/hooks";
import { showMessage } from "@/store/messageSlice";
import { setUndo } from "@/store/undo";
import { useCallback } from "react";

export function useNotify() {
	const dispatch = useAppDispatch();
	const success = useCallback(
		(message: string) => {
			setUndo(null);
			return dispatch(showMessage({ message, variant: "success" }));
		},
		[dispatch],
	);
	/** Ação feita na hora, com "Desfazer" na mensagem, no lugar de uma confirmação antes. */
	const undoable = useCallback(
		(message: string, undo: () => unknown) => {
			setUndo(undo);
			return dispatch(showMessage({ message, variant: "success", undoable: true }));
		},
		[dispatch],
	);
	const info = useCallback((message: string) => dispatch(showMessage({ message, variant: "info" })), [dispatch]);
	const apiError = useCallback(
		(error: unknown, fallback?: string) =>
			dispatch(showMessage({ message: getApiErrorMessage(error, fallback), variant: "error" })),
		[dispatch],
	);
	return { success, undoable, info, apiError };
}
