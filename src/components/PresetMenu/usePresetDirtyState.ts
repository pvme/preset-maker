import { useCallback, useRef, useState } from 'react';
import { toSavedPreset } from '../../utility/saved-content';

export function usePresetDirtyState(preset: any) {
  const signature = JSON.stringify(toSavedPreset(preset));
  const current = useRef(preset);
  current.current = preset;
  const [baseline, setBaseline] = useState(signature);
  const markClean = useCallback((snapshot?: any) => {
    setBaseline(JSON.stringify(toSavedPreset(snapshot ?? current.current)));
  }, []);
  return { isDirty: signature !== baseline, markClean, baseline };
}
