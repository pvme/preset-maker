import React, { createContext, useCallback, useContext, useRef, useState } from "react";

type Operation = { title: string; text: string };
interface GlobalLoadingContextType {
  isGlobalLoading: boolean;
  loadingText: string;
  loadingTitle: string;
  beginOperation: (title: string, text: string) => () => void;
  beginGlobalSave: (text?: string) => void;
  endGlobalSave: () => void;
}

const GlobalLoadingContext = createContext<GlobalLoadingContextType | undefined>(undefined);

export const GlobalLoadingProvider = ({ children }: { children: React.ReactNode }) => {
  const [operations, setOperations] = useState<Map<symbol, Operation>>(new Map());
  const saves = useRef<Array<() => void>>([]);
  const beginOperation = useCallback((title: string, text: string) => {
    const id = Symbol();
    setOperations(current => new Map(current).set(id, { title, text }));
    return () => setOperations(current => {
      const next = new Map(current);
      next.delete(id);
      return next;
    });
  }, []);
  const beginGlobalSave = useCallback((text = "Saving to cloud…") => {
    saves.current.push(beginOperation("Saving preset", text));
  }, [beginOperation]);
  const endGlobalSave = useCallback(() => { saves.current.pop()?.(); }, []);
  const active = Array.from(operations.values()).slice(-1)[0];

  return (
    <GlobalLoadingContext.Provider value={{
      isGlobalLoading: operations.size > 0,
      loadingTitle: active?.title ?? "",
      loadingText: active?.text ?? "",
      beginOperation, beginGlobalSave, endGlobalSave,
    }}>
      {children}
    </GlobalLoadingContext.Provider>
  );
};

export const useGlobalLoading = () => {
  const context = useContext(GlobalLoadingContext);
  if (!context) throw new Error("useGlobalLoading must be used inside GlobalLoadingProvider");
  return context;
};
