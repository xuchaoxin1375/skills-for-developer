import { useCallback, useEffect, useState } from "react";
import {
  type ListViewMode,
  readStoredListViewMode,
  resolveListViewMode,
  writeStoredListViewMode,
} from "./view-mode.js";

function useNarrowViewport(query: string): boolean {
  const [matches, setMatches] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);

  return matches;
}

export interface UseViewModeResult {
  viewMode: ListViewMode;
  setViewMode: (mode: ListViewMode) => void;
  isNarrow: boolean;
  hasExplicitPreference: boolean;
}

/**
 * 断点默认 + 手动持久化：未选择时跟随视口；用户点击后写入本地存储并覆盖后续断点变化。
 * 存储不可用或值非法时回退断点默认，写入失败保留本次会话内存态。
 */
export function useViewMode(
  storageKey: string,
  narrowQuery = "(max-width: 800px)",
): UseViewModeResult {
  const isNarrow = useNarrowViewport(narrowQuery);
  const [storedMode, setStoredMode] = useState<ListViewMode | null>(() =>
    readStoredListViewMode(storageKey),
  );
  const viewMode = resolveListViewMode(storedMode, isNarrow);
  const setViewMode = useCallback(
    (mode: ListViewMode) => {
      setStoredMode(mode);
      writeStoredListViewMode(storageKey, mode);
    },
    [storageKey],
  );
  return { viewMode, setViewMode, isNarrow, hasExplicitPreference: storedMode !== null };
}
