import { describe, expect, it } from "vitest";
import {
  defaultUiPrefs,
  forgetLegacyUiPrefs,
  LEGACY_UI_PREF_KEYS,
  parseUiPrefs,
  readLegacyUiPrefs,
} from "./uiPrefs.ts";

const memoryStorage = (entries: Record<string, string>) => {
  const map = new Map(Object.entries(entries));
  return {
    map,
    getItem: (key: string) => map.get(key) ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
};

describe("parseUiPrefs", () => {
  it("keeps each valid pref and falls back for each bad one on its own", () => {
    expect(
      parseUiPrefs(
        {
          detailsPanelOpen: false,
          detailsPanelWidth: -4,
          drawerWidth: "wide",
          pinnedCommandGroups: ["nodes", 3, "settings"],
          firmwareNotified: "nope",
          welcomeDismissed: true,
          mapView: { longitude: 500, latitude: 0, zoom: 3 },
        },
        defaultUiPrefs,
      ),
    ).toEqual({
      detailsPanelOpen: false,
      detailsPanelWidth: undefined,
      drawerWidth: 440,
      pinnedCommandGroups: ["nodes", "settings"],
      firmwareNotified: [],
      welcomeDismissed: true,
      mapView: undefined,
    });
  });

  it("takes the fallback for prefs not stored at all", () => {
    const fallback = {
      ...defaultUiPrefs,
      drawerWidth: 600,
      mapView: { longitude: 1, latitude: 2, zoom: 3 },
    };
    expect(parseUiPrefs({}, fallback)).toEqual(fallback);
  });
});

describe("legacy localStorage prefs", () => {
  it("reads each old key in the format it was written in", () => {
    const storage = memoryStorage({
      [LEGACY_UI_PREF_KEYS.detailsPanelOpen]: "false",
      [LEGACY_UI_PREF_KEYS.detailsPanelWidth]: "384",
      [LEGACY_UI_PREF_KEYS.drawerWidth]: "520",
      [LEGACY_UI_PREF_KEYS.pinnedCommandGroups]: '["nodes"]',
      [LEGACY_UI_PREF_KEYS.firmwareNotified]: '["a","b"]',
      [LEGACY_UI_PREF_KEYS.welcomeDismissed]: "1",
      [LEGACY_UI_PREF_KEYS.mapView]:
        '{"longitude":-122.4,"latitude":37.8,"zoom":9}',
    });
    expect(readLegacyUiPrefs(storage)).toEqual({
      detailsPanelOpen: false,
      detailsPanelWidth: 384,
      drawerWidth: 520,
      pinnedCommandGroups: ["nodes"],
      firmwareNotified: ["a", "b"],
      welcomeDismissed: true,
      mapView: { longitude: -122.4, latitude: 37.8, zoom: 9 },
    });
  });

  it("leaves out missing and unreadable keys", () => {
    const storage = memoryStorage({
      [LEGACY_UI_PREF_KEYS.detailsPanelWidth]: "wide",
      [LEGACY_UI_PREF_KEYS.drawerWidth]: "not json",
      [LEGACY_UI_PREF_KEYS.mapView]: "{}",
    });
    expect(readLegacyUiPrefs(storage)).toEqual({});
    expect(readLegacyUiPrefs(undefined)).toEqual({});
  });

  it("copes with storage that throws", () => {
    const blocked = {
      getItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
      removeItem: () => {
        throw new DOMException("blocked", "SecurityError");
      },
    };
    expect(readLegacyUiPrefs(blocked)).toEqual({});
    expect(() => forgetLegacyUiPrefs(blocked)).not.toThrow();
  });

  it("forgets only its own keys", () => {
    const storage = memoryStorage({
      [LEGACY_UI_PREF_KEYS.drawerWidth]: "520",
      theme: "dark",
      i18nextLng: "de",
    });
    forgetLegacyUiPrefs(storage);
    expect([...storage.map.keys()]).toEqual(["theme", "i18nextLng"]);
  });
});
