import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { hideMessage } from "@/store/messageSlice";
import { runUndo } from "@/store/undo";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";

export function MessageSnackbar() {
	const dispatch = useAppDispatch();
	const { open, message, variant, key, undoable } = useAppSelector((s) => s.message);
	const handleClose = () => dispatch(hideMessage());
	return (
		<Snackbar
			key={key}
			open={open}
			autoHideDuration={undoable ? 8000 : 5000}
			onClose={handleClose}
			anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
		>
			<Alert
				onClose={handleClose}
				severity={variant}
				variant="filled"
				sx={{ minWidth: 280, alignItems: "center" }}
				action={
					undoable ? (
						<Button
							color="inherit"
							size="small"
							onClick={() => {
								handleClose();
								runUndo();
							}}
						>
							Desfazer
						</Button>
					) : undefined
				}
			>
				{message}
			</Alert>
		</Snackbar>
	);
}
