import { createContext, useContext } from 'react';

export const SettingsSheetContext = createContext(false);

/** 时间范围弹层在窄屏设置抽屉内时用非模态浮层，不叠加第二层遮罩。 */
export function useInSettingsSheet(): boolean {
  return useContext(SettingsSheetContext);
}
