// src/App.tsx

import React, { useEffect } from "react";
import { HTML5Backend } from "react-dnd-html5-backend";
import { DndProvider } from "react-dnd";
import { HeaderBar } from "./components/HeaderBar/HeaderBar";
import { PresetPage } from "./components/PresetPage/PresetPage";
import { AuthProvider } from "./auth/AuthContext";
import {
  GlobalLoadingProvider,
  useGlobalLoading,
} from "./storage/GlobalLoadingContext";
import { PresetLoadProvider, usePresetLoad } from "./storage/PresetLoadContext";
import { useParams } from "react-router-dom";
import { useAppDispatch } from "./redux/hooks";
import { resetToInitialState } from "./redux/store/reducers/preset-reducer";
import {
  StorageModeProvider,
  useStorageMode,
} from "./storage/StorageModeContext";
import { LoadingScreen } from "./components/LoadingScreen/LoadingScreen";

import "./App.css";
import "./Dialog.css";

function AppContent(): JSX.Element {
  const dispatch = useAppDispatch();
  const { id } = useParams<{ id?: string }>();
  const { isPresetLoading, setIsPresetLoading } = usePresetLoad();
  const { setMode } = useStorageMode();

  const { isGlobalLoading, loadingText, loadingTitle } = useGlobalLoading();

  useEffect(() => {
    if (id) return;

    dispatch(resetToInitialState());
    setMode("local");
    setIsPresetLoading(false);
  }, [id, dispatch, setMode, setIsPresetLoading]);

  const showOverlay = isGlobalLoading || isPresetLoading;

  return (
    <div className="app-container">
      <div className="background-gradient"></div>

      <DndProvider backend={HTML5Backend}>
        <div className="app-content">
          <HeaderBar />
          <PresetPage />
        </div>
      </DndProvider>

      <LoadingScreen
        open={showOverlay}
        title={isGlobalLoading ? loadingTitle : "Loading your preset"}
        detail={isGlobalLoading ? loadingText : "Fetching your saved preset. Please wait…"}
      />
    </div>
  );
}

function App(): JSX.Element {
  return (
    <AuthProvider>
      <GlobalLoadingProvider>
        <StorageModeProvider>
          <PresetLoadProvider>
            <AppContent />
          </PresetLoadProvider>
        </StorageModeProvider>
      </GlobalLoadingProvider>
    </AuthProvider>
  );
}

export default App;
