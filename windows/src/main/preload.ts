import { contextBridge, ipcRenderer } from 'electron';
import type { ActionName, AppState, SoundName } from '../shared/types';

/** The only bridge between the sandboxed renderer and the main process. */
const api = {
  getState: (): Promise<AppState> => ipcRenderer.invoke('boo:get-state'),
  onState: (cb: (s: AppState) => void) => {
    const h = (_e: unknown, s: AppState) => cb(s);
    ipcRenderer.on('boo:state', h);
    return () => { ipcRenderer.removeListener('boo:state', h); };
  },
  onSound: (cb: (name: SoundName) => void) => {
    const h = (_e: unknown, n: SoundName) => cb(n);
    ipcRenderer.on('boo:sound', h);
    return () => { ipcRenderer.removeListener('boo:sound', h); };
  },
  onSettingsSection: (cb: (section: string) => void) => {
    const h = (_e: unknown, s: string) => cb(s);
    ipcRenderer.on('boo:settings-section', h);
    return () => { ipcRenderer.removeListener('boo:settings-section', h); };
  },
  act: (name: ActionName, ...args: unknown[]) => ipcRenderer.invoke('boo:action', name, args),
  reportCollapsedWidth: (w: number) => ipcRenderer.send('boo:collapsed-width', w),
  pillMenu: () => ipcRenderer.send('boo:pill-menu'),
};

contextBridge.exposeInMainWorld('boo', api);

export type BooAPI = typeof api;
