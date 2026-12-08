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
  localforage?: unknown;
  /** oszcache.js: the beatmaps kept in this browser. */
  oszCache?: unknown;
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
  /** launchgame.js: phones go fullscreen and sideways at the tap that starts a map. */
  webosuSideways?: { begin(): void; cancel(): void; report(): string };
}
