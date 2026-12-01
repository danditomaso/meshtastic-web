import { parseNotifiedKeys } from "@core/firmware/notify.ts";
import { type MapView, parseMapView } from "@core/nodes/mapView.ts";
import { parseDetailsWidth } from "@core/shell/detailsWidth.ts";

/**
 * Layout and one-off flags the app remembers per browser: what used to be
 * kept in localStorage under keys of their own. Theme and language stay
 * there, as they apply before the app store has loaded from IndexedDB.
 */
export interface UiPrefs {
  /** The details column (Messages, Nodes) is showing. */
  detailsPanelOpen: boolean;
  /** The details column's width; none for the default. */
  detailsPanelWidth: number | undefined;
  /** The Connections drawer's width on desktop. */
  drawerWidth: number;
  /** Command menu groups pinned to the top. */
  pinnedCommandGroups: string[];
  /** Firmware updates a browser notification has announced. */
  firmwareNotified: string[];
  /** The welcome walkthrough was finished or skipped. */
  welcomeDismissed: boolean;
  /** Where the map was last left by hand. */
  mapView: MapView | undefined;
}

export const DEFAULT_DRAWER_WIDTH = 440;

export const defaultUiPrefs: UiPrefs = {
  detailsPanelOpen: true,
  detailsPanelWidth: undefined,
  drawerWidth: DEFAULT_DRAWER_WIDTH,
  pinnedCommandGroups: [],
  firmwareNotified: [],
  welcomeDismissed: false,
  mapView: undefined,
};

export const UI_PREF_KEYS = Object.keys(defaultUiPrefs) as (keyof UiPrefs)[];

const finite = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;

const positive = (value: unknown): number | undefined => {
  const number = finite(value);
  return number !== undefined && number > 0 ? number : undefined;
};

const strings = (value: unknown): string[] | undefined =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : undefined;

/**
 * Stored prefs, each checked on its own: a missing or malformed one takes
 * `fallback`'s value.
 */
export const parseUiPrefs = (
  stored: Record<string, unknown>,
  fallback: UiPrefs,
): UiPrefs => {
  const has = (key: keyof UiPrefs) => Object.hasOwn(stored, key);
  return {
    detailsPanelOpen:
      typeof stored.detailsPanelOpen === "boolean"
        ? stored.detailsPanelOpen
        : fallback.detailsPanelOpen,
    // Stored as absent for the default, so only a number replaces it.
    detailsPanelWidth: has("detailsPanelWidth")
      ? positive(stored.detailsPanelWidth)
      : fallback.detailsPanelWidth,
    drawerWidth: finite(stored.drawerWidth) ?? fallback.drawerWidth,
    pinnedCommandGroups:
      strings(stored.pinnedCommandGroups) ?? fallback.pinnedCommandGroups,
    firmwareNotified: has("firmwareNotified")
      ? parseNotifiedKeys(JSON.stringify(stored.firmwareNotified ?? null))
      : fallback.firmwareNotified,
    welcomeDismissed:
      typeof stored.welcomeDismissed === "boolean"
        ? stored.welcomeDismissed
        : fallback.welcomeDismissed,
    mapView: has("mapView")
      ? parseMapView(JSON.stringify(stored.mapView ?? null))
      : fallback.mapView,
  };
};

/** The localStorage keys these prefs were kept under before. */
export const LEGACY_UI_PREF_KEYS = {
  detailsPanelOpen: "meshtastic:detailsPanelOpen",
  detailsPanelWidth: "meshtastic:detailsPanelWidth",
  drawerWidth: "meshtastic:web:sidebar:width",
  pinnedCommandGroups: "pinnedCommandMenuGroups",
  firmwareNotified: "meshtastic:firmwareUpdateNotified",
  welcomeDismissed: "meshtastic.welcomeDismissed",
  mapView: "meshtastic:mapView:v2",
} as const satisfies Record<keyof UiPrefs, string>;

const parseJson = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

type LegacyStorage = Pick<Storage, "getItem" | "removeItem">;

/**
 * Prefs as the old localStorage keys held them, in each one's own format;
 * keys that are missing or unreadable are left out.
 */
export const readLegacyUiPrefs = (
  storage: LegacyStorage | undefined,
): Partial<UiPrefs> => {
  if (!storage) {
    return {};
  }
  const read = (key: keyof UiPrefs): string | undefined => {
    try {
      return storage.getItem(LEGACY_UI_PREF_KEYS[key]) ?? undefined;
    } catch {
      return undefined;
    }
  };
  const prefs: Partial<UiPrefs> = {};
  const open = read("detailsPanelOpen");
  if (open !== undefined) prefs.detailsPanelOpen = open === "true";
  const width = parseDetailsWidth(read("detailsPanelWidth") ?? null);
  if (width !== undefined) prefs.detailsPanelWidth = width;
  const drawer = finite(parseJson(read("drawerWidth") ?? ""));
  if (drawer !== undefined) prefs.drawerWidth = drawer;
  const pins = strings(parseJson(read("pinnedCommandGroups") ?? ""));
  if (pins !== undefined) prefs.pinnedCommandGroups = pins;
  const notified = read("firmwareNotified");
  if (notified !== undefined) {
    prefs.firmwareNotified = parseNotifiedKeys(notified);
  }
  if (read("welcomeDismissed") === "1") prefs.welcomeDismissed = true;
  const mapView = parseMapView(read("mapView") ?? null);
  if (mapView) prefs.mapView = mapView;
  return prefs;
};

/** Removes the old keys, once the store has saved their values. */
export const forgetLegacyUiPrefs = (
  storage: LegacyStorage | undefined,
): void => {
  for (const key of Object.values(LEGACY_UI_PREF_KEYS)) {
    try {
      storage?.removeItem(key);
    } catch {
      // Blocked storage: nothing was read from it either.
    }
  }
};

export const browserLocalStorage = (): LegacyStorage | undefined => {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
};
