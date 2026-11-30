import { CircularProgress, Dialog, DialogContent, DialogContentText, DialogTitle, Stack } from "@mui/material";

export function LoadingScreen({ open, title, detail }: { open: boolean; title: string; detail: string }) {
  return (
    <Dialog open={open} disableEscapeKeyDown aria-labelledby="loading-title" aria-describedby="loading-detail" maxWidth="xs" fullWidth sx={{ zIndex: theme => theme.zIndex.modal + 1 }}>
      <DialogTitle id="loading-title">{title}</DialogTitle>
      <DialogContent>
        <Stack role="status" aria-live="polite" spacing={3} alignItems="center" sx={{ py: 2 }}>
          <CircularProgress aria-label={title} />
          <DialogContentText id="loading-detail" textAlign="center">{detail}</DialogContentText>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
