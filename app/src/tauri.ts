// Accès à Tauri, exposé par la fenêtre.
declare global {
  interface Window {
    __TAURI__: {
      core: { invoke<T>(cmd: string, args?: object): Promise<T> };
      event: { emit(name: string, payload?: unknown): Promise<void>; listen<T>(name: string, on: (e: { payload: T }) => void): Promise<() => void> };
    };
  }
}
export const { invoke } = window.__TAURI__.core;
export const { emit, listen } = window.__TAURI__.event;
