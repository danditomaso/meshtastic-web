import {
  DEFAULT_NODE_LIST_SORTS,
  type NodeListId,
  type NodeListSorts,
  parseNodeListSorts,
} from "@core/nodes/nodeSort.ts";
import { parseSkinToneIndex } from "@core/emoji/catalog.ts";
import {
  type EmojiFrequency,
  parseEmojiFrequency,
  recordEmojiUse,
} from "@core/emoji/frequency.ts";
import {
  defaultMapLayerSettings,
  type MapLayerSettings,
  parseMapLayerSettings,
} from "@core/nodes/mapLayers.ts";
import {
  type LastConversation,
  type LastConversations,
  parseLastConversations,
} from "@core/navigation/lastConversation.ts";
import { featureFlags } from "@core/services/featureFlags.ts";
import { createStorage } from "@core/stores/utils/indexDB.ts";
import { produce } from "immer";
import { create as createStore, type StateCreator } from "zustand";
import {
  type PersistOptions,
  persist,
  subscribeWithSelector,
} from "zustand/middleware";
import type {
  ConnectionsDrawerState,
  ConnectionsView,
  RasterSource,
} from "./types.ts";

import { recordNotificationKey } from "@core/firmware/updateCheck.ts";
import type { MapView } from "@core/nodes/mapView.ts";
import {
  browserLocalStorage,
  defaultUiPrefs,
  forgetLegacyUiPrefs,
  parseUiPrefs,
  readLegacyUiPrefs,
  UI_PREF_KEYS,
  type UiPrefs,
} from "./uiPrefs.ts";

const IDB_KEY_NAME = "meshtastic-app-store";
/**
 * 0: rasterSources only.
 * 1: adds nodeListSorts, the sort each node list keeps.
 * 2: adds emojiFrequency and skinToneIndex, the emoji picker's memory.
 * 3: adds mapLayers, the map's layer choices, lastConversations and
 *    reopenLastConversation; and the UI prefs (see uiPrefs.ts), which
 *    load from their old localStorage keys until first saved here.
 */
export const CURRENT_STORE_VERSION = 3;

export type AppData = {
  // Persisted data
  rasterSources: RasterSource[];
  /** Each node list's sort; always persisted, unlike the raster sources. */
  nodeListSorts: NodeListSorts;
  /** Emoji picked from the picker and how often, for the quick rows. */
  emojiFrequency: EmojiFrequency;
  /** Preferred skin tone, 0 (default) to 5 (dark). */
  skinToneIndex: number;
  /** The map's layers and heatmap mode; always persisted. */
  mapLayers: MapLayerSettings;
  /** Each radio's last open conversation, by its node number. */
  lastConversations: LastConversations;
  /** Messages reopens the last conversation; off clears and stops recording. */
  reopenLastConversation: boolean;
} & UiPrefs;

export interface AppState extends AppData {
  // Ephemeral state (not persisted)
  selectedDeviceId: number;
  nodeNumToBeRemoved: number;
  connectionsDrawer: ConnectionsDrawerState;
  nodeNumDetails: number;
  commandPaletteOpen: boolean;

  setRasterSources: (sources: RasterSource[]) => void;
  addRasterSource: (source: RasterSource) => void;
  removeRasterSource: (index: number) => void;
  setSelectedDevice: (deviceId: number) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setNodeNumToBeRemoved: (nodeNum: number) => void;
  openConnections: (view?: ConnectionsView) => void;
  closeConnections: () => void;
  setConnectionsView: (view: ConnectionsView) => void;
  setNodeNumDetails: (nodeNum: number) => void;
  setNodeListSort: <L extends NodeListId>(
    list: L,
    sort: NodeListSorts[L],
  ) => void;
  recordEmojiUse: (emoji: string) => void;
  setSkinToneIndex: (index: number) => void;
  setMapLayers: (settings: MapLayerSettings) => void;
  setLastConversation: (
    myNodeNum: number,
    conversation: LastConversation,
  ) => void;
  setReopenLastConversation: (reopen: boolean) => void;
  setDetailsPanelOpen: (open: boolean) => void;
  toggleDetailsPanel: () => void;
  /** Undefined goes back to the default width. */
  setDetailsPanelWidth: (width: number | undefined) => void;
  setDrawerWidth: (width: number) => void;
  setPinnedCommandGroups: (groups: string[]) => void;
  /** Remembers that a firmware update's notification was shown. */
  recordFirmwareNotified: (key: string) => void;
  dismissWelcome: () => void;
  setMapView: (view: MapView) => void;
}

export const deviceStoreInitializer: StateCreator<AppState> = (set, _get) => ({
  selectedDeviceId: 0,
  rasterSources: [],
  nodeListSorts: DEFAULT_NODE_LIST_SORTS,
  emojiFrequency: [],
  skinToneIndex: 0,
  mapLayers: defaultMapLayerSettings,
  lastConversations: {},
  reopenLastConversation: true,
  ...defaultUiPrefs,
  commandPaletteOpen: false,
  connectionsDrawer: { open: false, view: "list" },
  nodeNumToBeRemoved: 0,
  nodeNumDetails: 0,

  setRasterSources: (sources: RasterSource[]) => {
    set(
      produce<AppState>((draft) => {
        draft.rasterSources = sources;
      }),
    );
  },
  addRasterSource: (source: RasterSource) => {
    set(
      produce<AppState>((draft) => {
        draft.rasterSources.push(source);
      }),
    );
  },
  removeRasterSource: (index: number) => {
    set(
      produce<AppState>((draft) => {
        draft.rasterSources.splice(index, 1);
      }),
    );
  },
  // Block bodies: under persist, `set` returns the storage write's promise,
  // and a returned promise would make React's act() treat the call as async.
  setSelectedDevice: (deviceId) => {
    set(() => ({ selectedDeviceId: deviceId }));
  },
  setCommandPaletteOpen: (open: boolean) => {
    set(
      produce<AppState>((draft) => {
        draft.commandPaletteOpen = open;
      }),
    );
  },
  setNodeNumToBeRemoved: (nodeNum) => {
    set(() => ({ nodeNumToBeRemoved: nodeNum }));
  },
  openConnections: (view = "list") => {
    set(() => ({ connectionsDrawer: { open: true, view } }));
  },
  closeConnections: () => {
    set(() => ({ connectionsDrawer: { open: false, view: "list" } }));
  },
  setConnectionsView: (view) => {
    set((state) => ({
      connectionsDrawer: { ...state.connectionsDrawer, view },
    }));
  },
  setNodeNumDetails: (nodeNum) => {
    set(() => ({ nodeNumDetails: nodeNum }));
  },
  setNodeListSort: (list, sort) => {
    set((state) => ({
      nodeListSorts: { ...state.nodeListSorts, [list]: sort },
    }));
  },
  recordEmojiUse: (emoji) => {
    set((state) => ({
      emojiFrequency: recordEmojiUse(state.emojiFrequency, emoji),
    }));
  },
  setSkinToneIndex: (index) => {
    set(() => ({ skinToneIndex: parseSkinToneIndex(index) }));
  },
  setMapLayers: (settings) => {
    set(() => ({ mapLayers: settings }));
  },
  setLastConversation: (myNodeNum, conversation) => {
    set((state) =>
      state.reopenLastConversation
        ? {
            lastConversations: {
              ...state.lastConversations,
              [myNodeNum]: conversation,
            },
          }
        : {},
    );
  },
  setReopenLastConversation: (reopen) => {
    set(() =>
      reopen
        ? { reopenLastConversation: true }
        : { reopenLastConversation: false, lastConversations: {} },
    );
  },
  setDetailsPanelOpen: (open) => {
    set(() => ({ detailsPanelOpen: open }));
  },
  toggleDetailsPanel: () => {
    set((state) => ({ detailsPanelOpen: !state.detailsPanelOpen }));
  },
  setDetailsPanelWidth: (width) => {
    set(() => ({ detailsPanelWidth: width }));
  },
  setDrawerWidth: (width) => {
    set(() => ({ drawerWidth: width }));
  },
  setPinnedCommandGroups: (groups) => {
    set(() => ({ pinnedCommandGroups: groups }));
  },
  recordFirmwareNotified: (key) => {
    set((state) => ({
      firmwareNotified: recordNotificationKey(state.firmwareNotified, key),
    }));
  },
  dismissWelcome: () => {
    set(() => ({ welcomeDismissed: true }));
  },
  setMapView: (view) => {
    set(() => ({ mapView: view }));
  },
});

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isRasterSource = (value: unknown): value is RasterSource =>
  isRecord(value) &&
  typeof value.enabled === "boolean" &&
  typeof value.title === "string" &&
  typeof value.tiles === "string" &&
  typeof value.tileSize === "number";

/** Raster sources as stored; malformed entries are dropped. */
const parseRasterSources = (
  value: unknown,
  fallback: RasterSource[],
): RasterSource[] =>
  Array.isArray(value) ? value.filter(isRasterSource) : fallback;

/**
 * Persisted state from an older version brought up to date. Version 0 had
 * no list sorts, so they start at their defaults; the raster sources carry
 * over. Before version 2 there was no emoji memory: no uses, default tone.
 */
export const migrateAppData = (
  persisted: unknown,
  version: number,
): Partial<AppData> => {
  if (!isRecord(persisted)) {
    return {};
  }
  return {
    nodeListSorts:
      version < 1
        ? DEFAULT_NODE_LIST_SORTS
        : parseNodeListSorts(persisted.nodeListSorts),
    emojiFrequency:
      version < 2 ? [] : parseEmojiFrequency(persisted.emojiFrequency),
    skinToneIndex:
      version < 2 ? 0 : parseSkinToneIndex(persisted.skinToneIndex),
    mapLayers: parseMapLayerSettings(persisted.mapLayers),
    lastConversations: parseLastConversations(persisted.lastConversations),
    reopenLastConversation: persisted.reopenLastConversation !== false,
    ...(Array.isArray(persisted.rasterSources)
      ? { rasterSources: parseRasterSources(persisted.rasterSources, []) }
      : {}),
  };
};

/**
 * Merges stored data into the store, validating it: each list's sort falls
 * back to its default on its own, malformed emoji uses are dropped, and
 * raster sources load only while
 * `persistApp` is on.
 */
const mergeAppData =
  (withRasterSources: boolean, legacyPrefs: () => Partial<UiPrefs>) =>
  (persisted: unknown, current: AppState): AppState => {
    // A pref not saved here yet comes from its old localStorage key.
    const prefFallback = { ...defaultUiPrefs, ...legacyPrefs() };
    if (!isRecord(persisted)) {
      return { ...current, ...parseUiPrefs({}, prefFallback) };
    }
    return {
      ...current,
      ...parseUiPrefs(persisted, prefFallback),
      nodeListSorts: parseNodeListSorts(persisted.nodeListSorts),
      emojiFrequency: parseEmojiFrequency(persisted.emojiFrequency),
      skinToneIndex: parseSkinToneIndex(persisted.skinToneIndex),
      mapLayers: parseMapLayerSettings(persisted.mapLayers),
      lastConversations: parseLastConversations(persisted.lastConversations),
      reopenLastConversation: persisted.reopenLastConversation !== false,
      ...(withRasterSources
        ? {
            rasterSources: parseRasterSources(
              persisted.rasterSources,
              current.rasterSources,
            ),
          }
        : {}),
    };
  };

// Raster sources persist only with the feature flag; list sorts and the
// emoji memory always do.
const persistApps = featureFlags.get("persistApp");
console.debug(
  `AppStore: Persisting app is ${persistApps ? "enabled" : "disabled"}`,
);

const persistOptions: PersistOptions<AppState, Partial<AppData>> = {
  name: IDB_KEY_NAME,
  storage: createStorage<Partial<AppData>>(),
  version: CURRENT_STORE_VERSION,
  partialize: (s): Partial<AppData> => ({
    ...(persistApps ? { rasterSources: s.rasterSources } : {}),
    nodeListSorts: s.nodeListSorts,
    emojiFrequency: s.emojiFrequency,
    skinToneIndex: s.skinToneIndex,
    mapLayers: s.mapLayers,
    lastConversations: s.lastConversations,
    reopenLastConversation: s.reopenLastConversation,
    ...Object.fromEntries(UI_PREF_KEYS.map((key) => [key, s[key]])),
  }),
  migrate: migrateAppData,
  merge: mergeAppData(persistApps, () =>
    readLegacyUiPrefs(browserLocalStorage()),
  ),
  onRehydrateStorage: () => (state) => {
    if (!state) {
      return;
    }
    console.debug("AppStore: Rehydrating state", state);
    // Save the prefs taken from the old localStorage keys here, then drop
    // the keys; until the save lands they're still the copy to read.
    const storage = browserLocalStorage();
    if (Object.keys(readLegacyUiPrefs(storage)).length > 0) {
      void Promise.resolve(useAppStore.setState({})).then(() =>
        forgetLegacyUiPrefs(storage),
      );
    }
  },
};

export const useAppStore = createStore(
  subscribeWithSelector(persist(deviceStoreInitializer, persistOptions)),
);
