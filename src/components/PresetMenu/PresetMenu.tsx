// src/components/PresetMenu.tsx

import { lazy, Suspense, useRef, useState } from "react";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useParams, useNavigate } from "react-router-dom";
import { useSnackbar } from "notistack";

import {
  Paper,
  Grid,
  Stack,
  Button,
  Menu,
  MenuItem,
  Divider,
  Tooltip,
  CircularProgress,
  ListItemIcon,
  ListItemText,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Alert,
} from "@mui/material";

import {
  Save as SaveIcon,
  Add as AddIcon,
  ArrowDropDown,
  Cloud as CloudIcon,
  Link as LinkIcon,
  ContentCopy as ContentCopyIcon,
  Image as ImageIcon,
  FileDownload as FileDownloadIcon,
  FileUpload as FileUploadIcon,
} from "@mui/icons-material";

import { RecentPresetDropdown } from "./RecentPresetDropdown";
import { InventoryLayoutSelect } from "./InventoryLayoutSelect";
import { type InventoryLayout } from "../../hooks/useInventoryLayout";
import {
  SavePresetDialog,
  SavePresetDialogState,
  NewPresetMode,
} from "../SavePresetDialog/SavePresetDialog";

import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import { importDataAction, selectPreset } from "../../redux/store/reducers/preset-reducer";

import { useAuth } from "../../auth/AuthContext";
import { useStorageMode } from "../../storage/StorageModeContext";
import { usePresetLoad } from "../../storage/PresetLoadContext";
import { useGlobalLoading } from "../../storage/GlobalLoadingContext";
import { CloudPresetStorage } from "../../storage/CloudPresetStorage";
import {
  addRecentPreset,
  removeRecentPreset,
} from "../../storage/recent-presets";

import { usePresetDirtyState } from "./usePresetDirtyState";
import { usePresetAutosave } from "./usePresetAutosave";
import { useEditPermission } from "../../api/edit-permission";
import { normalizePreset } from "../../redux/store/reducers/normalizePreset";
import { usePresetSave } from "./usePresetSave";
import { usePresetLoader } from "./usePresetLoader";
import { useRecentPresets } from "./useRecentPresets";

import { usePresetExport } from "../../hooks/usePresetExport";
import { usePresetJsonExport } from "./usePresetJsonExport";
import { usePresetJsonImport } from "./usePresetJsonImport";

import { useEmbedReadiness } from "./useEmbedReadiness";
import { copyReadyEmbedLink } from "../../utility/copy-embed-link";

import "./PresetMenu.css";

import { tooltipSlotProps } from "../Tooltip/tooltipStyles";

const ImportImageDialog = lazy(
  () => import("../ImportImageDialog/ImportImageDialog"),
);

/* ---------------------------------------------
   Component
--------------------------------------------- */

export const PresetMenu = ({
  layout,
  onLayoutChange,
}: {
  layout: InventoryLayout;
  onLayoutChange: (layout: InventoryLayout) => void;
}): JSX.Element => {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { id } = useParams<{ id?: string }>();

  const preset = useAppSelector(selectPreset);
  const { presetName } = preset;

  const { mode, setMode, isPresetEditable } = useStorageMode();
  const { isPresetLoading } = usePresetLoad();
  const { beginOperation } = useGlobalLoading();
  const { isLoggedIn, username } = useAuth();
  const dispatch = useAppDispatch();
  const restoreTarget = JSON.stringify([id, mode, username, preset]);
  const currentRestoreTarget = useRef(restoreTarget);
  currentRestoreTarget.current = restoreTarget;

  const { recentList, refresh, setRecentList } = useRecentPresets();
  const { isDirty, markClean } = usePresetDirtyState(preset);

  const isMobile = useMediaQuery("(max-width:900px)");

  const [recentSelection, setRecentSelection] = useState("");
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [uploadConfirmOpen, setUploadConfirmOpen] = useState(false);
  const [anchorExport, setAnchorExport] = useState<null | HTMLElement>(null);
  const [afterMenuClose, setAfterMenuClose] = useState<(() => void) | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [imageImportOpen, setImageImportOpen] = useState(false);

  const { loadRecent, confirmedCloudId, loadedPresetId } = usePresetLoader({
    id,
    markClean,
    setRecentSelection,
    refreshRecentPresets: refresh,
  });

  const canEditCloud = useEditPermission(id, username, mode === 'cloud' && id === confirmedCloudId && isLoggedIn);
  const autosave = usePresetAutosave({ id, mode, account: username, preset, isDirty: Boolean(isDirty),
    loaded: id === loadedPresetId && !isPresetLoading && !isUploading,
    canEditCloud, markClean, onSaved: refresh });
  const { save, saveAs, saveFresh, isSaving } = usePresetSave({
    preset,
    presetName,
    mode,
    id,
    markClean,
    setRecentList,
    ordinarySave: autosave.save,
    ordinarySaving: autosave.saving,
  });

  const { slotType: _slotType, slotIndex: _slotIndex, slotKey: _slotKey, selectedSlots: _selectedSlots, ...embedContent } = preset;
  const embed = useEmbedReadiness({
    // Mode and router state can commit separately after upload. A browser-only
    // ID must never become a cloud readiness target during that transition.
    id: id === confirmedCloudId ? id : undefined,
    layout, mode, isDirty, busy: isSaving || isUploading || isPresetLoading || autosave.needsReload,
    contentKey: JSON.stringify(embedContent),
  });

  const canShowPresetWriteActions = !isPresetLoading;
  const canSave = mode === "local" || (mode === "cloud" && canEditCloud);

  const { copyImage, downloadImage, clipboardSupported } =
    usePresetExport(presetName);

  const { exportJson } = usePresetJsonExport(preset);

  const { importJson } = usePresetJsonImport({
    markClean,
    setRecentSelection,
    setMode,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  const saveDisabledReason = (() => {
    if (isSaving) return "Saving in progress";
    if (!isDirty) return "No outstanding changes to save";
    if (mode === "cloud" && !canEditCloud)
      return "Cloud editing permission must be confirmed before saving";
    return null;
  })();

  const runWithProgress = async (title: string, text: string, action: () => Promise<unknown>) => {
    await new Promise<void>(resolve => closeMenuThen(resolve));
    const finish = beginOperation(title, text);
    try {
      return await action();
    } finally {
      finish();
    }
  };

  // Let the menu finish closing before another modal hides its focused item.
  const closeMenuThen = (action: () => void) => {
    if (!anchorExport) { action(); return; }
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setAfterMenuClose(() => action);
    setAnchorExport(null);
  };

  const handleUploadToCloud = async () => {
    if (isUploading || !id) return;

    setAnchorExport(null);
    setIsUploading(true);

    try {
      const newId = await CloudPresetStorage.savePreset(preset as any);

      localStorage.removeItem(`preset:${id}`);
      removeRecentPreset(id);

      addRecentPreset({
        presetId: newId,
        presetName,
        source: "cloud",
      });

      setRecentSelection("");
      refresh();

      setMode("cloud");
      navigate(`/${newId}`);
      enqueueSnackbar("Uploaded to cloud", {
        variant: "success",
      });
    } catch (err: any) {
      enqueueSnackbar(
        err?.message ? `Upload failed: ${err.message}` : "Upload failed",
        { variant: "error" },
      );
    } finally {
      setIsUploading(false);
      setUploadConfirmOpen(false);
    }
  };

  return (
    <Paper className="preset-menu__paper" sx={{ pb: embed.pending || embed.canRetry ? 2 : 0 }}>
      <Grid
        container
        justifyContent="space-between"
        className="preset-menu"
        sx={{ mt: 2, p: 2 }}
      >
        <Grid item className="preset-menu__primary">
          <Stack
            direction="row"
            spacing={2}
            className="preset-menu__primary-actions"
          >
            {!isMobile && (
              <Button
                className="preset-menu__new-button"
                startIcon={<AddIcon />}
                variant="contained"
                onClick={() => setSaveAsOpen(true)}
              >
                New Preset
              </Button>
            )}

            <div className="preset-menu__recent">
              <RecentPresetDropdown
                selected={recentSelection}
                onSelect={(p) => {
                  if (!p.presetId) return;
                  loadRecent(p);
                }}
                items={recentList}
                onRemoved={refresh}
              />
            </div>
          </Stack>
        </Grid>

        <Grid item className="preset-menu__secondary">
          <Stack
            direction="row"
            spacing={2}
            alignItems="center"
            className="preset-menu__secondary-actions"
          >
            <Button
              ref={menuButtonRef}
              className="preset-menu__menu-button"
              onClick={(e) => setAnchorExport(e.currentTarget)}
              endIcon={<ArrowDropDown />}
            >
              Menu
            </Button>

            <Menu
              anchorEl={anchorExport}
              open={Boolean(anchorExport)}
              onClose={() => setAnchorExport(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
              disableScrollLock
              disableRestoreFocus={Boolean(afterMenuClose)}
              TransitionProps={{ onExited: () => { const action = afterMenuClose; setAfterMenuClose(null); action?.(); } }}
            >
              {!isMobile && (
                <InventoryLayoutSelect layout={layout} onChange={onLayoutChange} />
              )}
              <Divider />
              {isMobile && (
                <>
                  <MenuItem
                    onClick={() => {
                      closeMenuThen(() => setSaveAsOpen(true));
                    }}
                  >
                    <ListItemIcon>
                      <AddIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText primary="New preset" />
                  </MenuItem>
                  <Divider />
                </>
              )}
              {canShowPresetWriteActions && mode === "local" && id && (
                <>
                  <MenuItem
                    disabled={isUploading}
                    onClick={() => {
                      if (isUploading) return;
                      closeMenuThen(() => setUploadConfirmOpen(true));
                    }}
                  >
                    <ListItemIcon>
                      {isUploading ? (
                        <CircularProgress size={18} />
                      ) : (
                        <CloudIcon fontSize="small" />
                      )}
                    </ListItemIcon>
                    <ListItemText
                      primary={isUploading ? "Uploading…" : "Upload to cloud"}
                    />
                  </MenuItem>
                  <Divider />
                </>
              )}

              <Tooltip title={embed.detail} placement="left" arrow describeChild slotProps={tooltipSlotProps}>
                <span
                  style={{ display: "block" }}
                  tabIndex={0}
                  onKeyDown={(event) => {
                    if (event.target === event.currentTarget && (embed.ready || embed.canRetry) && (event.key === "Enter" || event.key === " ")) {
                      event.preventDefault();
                      event.currentTarget.querySelector<HTMLElement>('[role="menuitem"]')?.click();
                    }
                  }}
                >
              <MenuItem
                component="div"
                disabled={!embed.ready && !embed.canRetry}
                onClick={async () => {
                  if (embed.canRetry) { embed.retry(); return; }
                  try {
                    await runWithProgress("Copying embed link", "Checking the latest published preview…", () => copyReadyEmbedLink(embed.copyUrl));
                    enqueueSnackbar("Link copied", { variant: "success" });
                  } catch (error) {
                    const pending = error instanceof Error && error.message === "Embed is not ready yet";
                    enqueueSnackbar(pending ? "Embed is not ready yet" : "Could not copy the link. Please try again.", { variant: pending ? "info" : "error" });
                  }
                }}
              >
                <ListItemIcon>
                  <LinkIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText primary={embed.label} />
              </MenuItem>
                </span>
              </Tooltip>

              <Divider />

              {import.meta.env.VITE_LOCAL_ONLY === 'true' && mode === 'cloud' && id && (
                <MenuItem component="a" target="_blank" rel="noreferrer"
                  href={`${import.meta.env.VITE_LOCAL_API_ORIGIN}/local/preview?id=${encodeURIComponent(id)}&layout=${layout}`}
                  onClick={() => setAnchorExport(null)}>
                  <ListItemIcon><ImageIcon fontSize="small" /></ListItemIcon>
                  <ListItemText primary="Preview rendered embed" />
                </MenuItem>
              )}

              <MenuItem
                disabled={!clipboardSupported}
                onClick={async () => {
                  try {
                    await runWithProgress("Copying preset image", "Preparing your image for the clipboard…", copyImage);
                    enqueueSnackbar("Image copied", { variant: "success" });
                  } catch {
                    enqueueSnackbar("Could not copy the image. Check that item images have loaded and try again.", { variant: "error" });
                  }
                }}
              >
                <ListItemIcon>
                  <ContentCopyIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText primary="Copy image" />
              </MenuItem>

              <MenuItem
                onClick={async () => {
                  try {
                    await runWithProgress("Downloading preset image", "Rendering your preset image…", downloadImage);
                    enqueueSnackbar("Image downloaded", { variant: "success" });
                  } catch {
                    enqueueSnackbar("Could not download the image. Check that item images have loaded and try again.", { variant: "error" });
                  }
                }}
              >
                <ListItemIcon>
                  <ImageIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText primary="Download image" />
              </MenuItem>

              <Divider />

              <MenuItem onClick={exportJson}>
                <ListItemIcon>
                  <FileDownloadIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText primary="Export backup" />
              </MenuItem>

              <MenuItem onClick={() => fileInputRef.current?.click()}>
                <ListItemIcon>
                  <FileUploadIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText primary="Import backup" />
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  hidden
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) importJson(file);
                  }}
                />
              </MenuItem>
              <Divider />
              <MenuItem
                disabled={isPresetLoading || !isPresetEditable}
                onClick={() => {
                  closeMenuThen(() => setImageImportOpen(true));
                }}
              >
                <ListItemIcon>
                  <ImageIcon fontSize="small" />
                </ListItemIcon>
                <ListItemText primary="Import screenshot" />
              </MenuItem>
            </Menu>

            {canShowPresetWriteActions && isPresetEditable && (
              <Tooltip
                title={saveDisabledReason ?? ""}
                disableHoverListener={!saveDisabledReason}
                arrow
                slotProps={tooltipSlotProps}
              >
                <span>
                  <Button
                    className="preset-menu__save-button"
                    onClick={() => (id ? save() : setSaveAsOpen(true))}
                    disabled={!isDirty || isSaving || !canSave}
                    startIcon={isSaving ? undefined : <SaveIcon />}
                    variant="contained"
                    color="primary"
                  >
                    {isSaving ? <CircularProgress size={20} /> : "Save"}
                  </Button>
                </span>
              </Tooltip>
            )}
          </Stack>
        </Grid>
      </Grid>

      {id && !isPresetLoading && <Stack direction="row" spacing={1} sx={{ px: 2, pb: 1 }}>
        <span role="status" aria-live="polite" style={{ fontSize: '0.8rem', opacity: 0.8 }}>
          {autosave.label}{mode === 'cloud' && isDirty && !canEditCloud ? ' - Cloud autosave paused' : ''}
        </span>
      </Stack>}
      {(autosave.error || autosave.draftError) && <Alert severity="warning" sx={{ mx: 2, mb: 1 }}>
        {autosave.error || autosave.draftError} Your changes remain in this editor. Use Save to retry.
      </Alert>}
      {autosave.draft && <Alert severity="info" sx={{ mx: 2, mb: 1 }} action={<Stack direction="row">
        {autosave.canRestore && <Button size="small" onClick={async () => {
          const restored = await normalizePreset(autosave.draft!.snapshot);
          if (currentRestoreTarget.current !== restoreTarget) return;
          dispatch(importDataAction(restored));
          autosave.dismissRecovery();
        }}>Restore draft</Button>}
        <Button size="small" onClick={() => {
          const blob = new Blob([JSON.stringify(autosave.draft!.snapshot, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob); const link = document.createElement('a');
          link.href = url; link.download = 'preset-recovery.json'; link.click(); URL.revokeObjectURL(url);
        }}>Export draft</Button>
        <Button size="small" onClick={autosave.dismissRecovery}>Dismiss</Button>
      </Stack>}>
        {autosave.canRestore ? 'A recovery draft is available.' : 'A recovery draft is available. Export it to recover changes without replacing newer content.'}
      </Alert>}
      {(embed.pending || embed.canRetry) && (
        <Alert
          severity={embed.canRetry ? "warning" : "info"}
          icon={embed.pending ? <CircularProgress size={20} color="inherit" /> : undefined}
          action={embed.canRetry ? <Button color="inherit" size="small" onClick={embed.retry}>Check again</Button> : undefined}
          sx={{
            mx: 2,
            alignItems: "center",
            bgcolor: "action.hover",
            color: "text.secondary",
            border: 1,
            borderColor: "divider",
            "& .MuiAlert-icon": { color: "primary.main" },
            "& .MuiAlert-message": { fontWeight: 400 },
          }}
        >
          {embed.canRetry && !embed.pending ? "Could not check the embed. We’ll retry automatically, or you can check again now."
            : embed.takingLonger ? "Preset saved. Embed publishing is taking longer than usual. Further cloud saves may delay the latest preview. We’ll keep checking automatically."
            : "Preset saved. Publishing its embed preview can take a few minutes. Further cloud saves may delay the latest preview. We’ll check automatically."}
        </Alert>
      )}

      <SavePresetDialog
        open={saveAsOpen}
        state={SavePresetDialogState.NewPreset}
        defaultName={presetName}
        onSave={async (name, mode: NewPresetMode) => {
          const newId =
            mode === "duplicate" ? await saveAs(name) : await saveFresh(name);

          if (newId) {
            setRecentSelection("");
            setMode("local");
            navigate(`/${newId}`, { replace: true });
            setSaveAsOpen(false);
          }
        }}
        onClose={() => setSaveAsOpen(false)}
      />

      {imageImportOpen && (
        <Suspense
          fallback={
            <Dialog open onClose={() => setImageImportOpen(false)}>
              <DialogTitle>Import Screenshot</DialogTitle>
              <DialogContent>
                <CircularProgress aria-label="Loading loadout screenshot importer" />
              </DialogContent>
            </Dialog>
          }
        >
          <ImportImageDialog
            key={`${mode}:${id ?? "new"}`}
            editable={isPresetEditable && !isPresetLoading}
            onClose={() => setImageImportOpen(false)}
          />
        </Suspense>
      )}

      <Dialog
        open={uploadConfirmOpen}
        onClose={() => { if (!isUploading) setUploadConfirmOpen(false); }}
        disableEscapeKeyDown={isUploading}
        aria-labelledby="upload-preset-title"
        aria-describedby={isUploading ? "upload-preset-detail" : undefined}
        fullWidth
        maxWidth="sm"
        TransitionProps={{ onExited: () => menuButtonRef.current?.focus() }}
      >
        <DialogTitle id="upload-preset-title">{isUploading ? "Uploading preset to cloud" : "Upload to Cloud"}</DialogTitle>

        <DialogContent>
          {isUploading ? (
            <Stack role="status" aria-live="polite" alignItems="center" spacing={3} sx={{ py: 3 }}>
              <CircularProgress size={48} aria-label="Uploading preset to cloud" />
              <DialogContentText id="upload-preset-detail" textAlign="center">
                Saving your preset online. Please wait…
              </DialogContentText>
            </Stack>
          ) : (
            <>
              <DialogContentText>
                Once uploaded, this preset will become read-only for most users. To
                make changes, you will need to either:
              </DialogContentText>

              <DialogContentText sx={{ mt: 2 }}>
                1. Duplicate via the "New Preset" button; or
                <br />
                2. Ask a PvME Editing Staff member to update it for you
              </DialogContentText>
            </>
          )}
        </DialogContent>

        {!isUploading && (
          <DialogActions>
            <Button autoFocus onClick={() => setUploadConfirmOpen(false)}>Cancel</Button>
            <Button
              onClick={handleUploadToCloud}
              variant="contained"
              startIcon={<CloudIcon />}
            >
              Upload to Cloud
            </Button>
          </DialogActions>
        )}
      </Dialog>
    </Paper>
  );
};

export default PresetMenu;
