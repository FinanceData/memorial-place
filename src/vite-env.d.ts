/// <reference types="vite/client" />

declare const __ROUTER__: 'browser' | 'hash';
declare const __HOST__: 'web' | 'file' | 'artifact';
declare const __BUILD_TIME__: string;

interface ImportMetaEnv {
  readonly VITE_DEFAULT_PROVIDER?: string;
}
