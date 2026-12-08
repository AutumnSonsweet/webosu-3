// What the classic scripts share through `window`, for the files that opt
// in to type checking (`// @ts-check`, see tsconfig.json). Declare a global
// here when a checked file starts using it; leave the rest out.

/** keygate.js: the hit-key listeners registered while the page loads. */
interface HitKeyGate {
  handler: ((e: KeyboardEvent) => void) | null;
  /** the last key events seen, oldest first ("u KeyX 88", "d KeyZ 90 r") */
  recent: string[];
}

/** settings.js: the saved settings (only the fields checked files read). */
interface GameSettings {
  apiBrowsing?: string;
  [key: string]: unknown;
}

/** lib/sound.js: a loaded sample. */
interface SoundSample {
  buffer: AudioBuffer | null;
  volume: number;
  playbackRate: number;
  play(): void;
}

/** lib/localforage.min.js: a store (IndexedDB), as oszcache.js uses it. */
interface LocalForageStore {
  getItem<T = unknown>(key: string): Promise<T | null>;
  setItem<T>(key: string, value: T): Promise<T>;
  removeItem(key: string): Promise<void>;
  keys(): Promise<string[]>;
  clear(): Promise<void>;
}
interface LocalForage extends LocalForageStore {
  createInstance(opts: { name: string; storeName: string }): LocalForageStore;
}

/** oszcache.js: what a kept beatmap is listed with. */
interface OszMeta { title?: string; artist?: string; creator?: string }
interface OszEntry {
  /** bytes */
  size: number;
  /** last played (ms since 1970) */
  time: number;
  /** first kept */
  added: number;
  /** downloaded with its video */
  video: boolean;
  /** without the files the game never opens (oszstrip.js) */
  stripped?: boolean;
  meta?: OszMeta;
}
/** oszcache.js: the beatmaps kept in this browser (see the file for each). */
interface OszCache {
  init(): Promise<boolean>;
  has(sid: string | number): OszEntry | null;
  get(sid: string | number, opts?: { needVideo?: boolean; keepTime?: boolean }): Promise<Blob | null>;
  put(sid: string | number, blob: Blob, opts?: { video?: boolean; stripped?: boolean; meta?: unknown }): Promise<boolean>;
  setMeta(sid: string | number, meta: unknown): Promise<boolean>;
  remove(sid: string | number): Promise<void>;
  clear(): Promise<void>;
  usage(): { count: number; bytes: number };
  limitBytes(): number;
  enforceLimit(): Promise<void>;
  isReady(): boolean;
  entries(): Array<{ sid: string; size: number; time: number; added: number; video: boolean; stripped: boolean; meta: OszMeta | null }>;
  onChange(fn: (sid: string | number | null) => void): () => void;
}

/** lib/underscore.js (a classic script): the functions checked files call. */
declare const _: {
  filter<T>(list: ArrayLike<T> | null | undefined, predicate: (value: T) => unknown): T[];
  find<T>(list: ArrayLike<T> | null | undefined, predicate: (value: T) => unknown): T | undefined;
  each<T>(list: ArrayLike<T> | null | undefined, iteratee: (value: T) => void): void;
  isEmpty(value: unknown): boolean;
};

/**
 * lib/zip-fs.js: a file or folder of an opened .osz (zip.fs), as osu.js
 * uses it. getText and getBlob are a file's, getChildByName a folder's.
 */
interface ZipFsEntry {
  name: string;
  /** what a folder holds (a file's list is empty) */
  children: ZipFsEntry[];
  getText(onend: (text: string) => void): void;
  getBlob(mimeType: string, onend: (blob: Blob) => void): void;
  getChildByName(name: string): ZipFsEntry | undefined;
}

/** contextmenu.js: a menu item, or "-" between groups. */
type MenuEntry = {
  label: string;
  action: () => void;
  disabled?: boolean;
  danger?: boolean;
  hint?: string;
} | "-";

interface Window {
  hitKeyGate: HitKeyGate;
  gamesettings?: GameSettings;
  /** settings.js: binds the settings rows that are in the document. */
  setOptionPanel?: () => void;
  /** config.js (its presence means config.js has loaded). */
  getDownloadUrl?: (...args: unknown[]) => unknown;
  /** perfreport.js */
  perfReport?: { bindButton?: () => void; note?: (kind: string, detail?: string) => void };
  /** lib/localforage.min.js (its presence means it has loaded). */
  localforage?: LocalForage;
  /** oszcache.js: the beatmaps kept in this browser. */
  oszCache?: OszCache;
  /** userdata.js: Settings, Data (export and import). */
  webosuData?: unknown;
  /** settingspanel.js */
  settingsPanel: { open(): Promise<void>; close(): void; isOpen(): boolean };
  /** contextmenu.js: the page's right-click menus, and notices. */
  webosuMenu?: {
    open(x: number, y: number, entries: Array<MenuEntry>,
      opts?: { focusFirst?: boolean; returnTo?: HTMLElement | null; target?: HTMLElement | null }): void;
    close(opts?: { restoreFocus?: boolean }): void;
    isOpen(): boolean;
    notify(text: string, opts?: { undo?: () => void; done?: () => void; ms?: number }): void;
    /** the notice goes now, and what waited for it happens */
    settle(): void;
    _place(w: number, h: number, x: number, y: number, vw: number, vh: number): { left: number; top: number };
  };
  /** views.js: the views of index.html (absent on the other pages). */
  webosuViews?: { current(): string | null; refresh(): void };
  /** launchgame.js: leaves the game for the beatmap list (set once a map starts). */
  quitGame?: () => void;
  /** launchgame.js: phones go fullscreen and sideways at the tap that starts a map. */
  webosuSideways?: { begin(): void; cancel(): void; report(): string };
}
