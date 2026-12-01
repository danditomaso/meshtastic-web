import {
  browserNotificationApi,
  notifyFirmwareUpdate,
} from "@core/firmware/notify.ts";
import { useFirmwareUpdateNotice } from "@core/firmware/useFirmwareUpdateNotice.ts";
import { useAppStore } from "@core/stores";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";

// Covers the gap before the stored list re-renders, and storage that fails.
// Module scope, so it outlives the notifier unmounting (welcome page, radio
// disconnect) for the rest of the page session.
const shownThisSession = new Set<string>();

/**
 * Sends the firmware-update browser notification, once per (node,
 * hardware, stable version), and only when notification permission was
 * already granted; it never asks. The in-app notice is in the Connections
 * drawer (`FirmwareUpdateNotice`).
 */
export const FirmwareUpdateNotifier = (): null => {
  const nudge = useFirmwareUpdateNotice();
  const { t } = useTranslation("connections");
  const notified = useAppStore((state) => state.firmwareNotified);
  const recordNotified = useAppStore((state) => state.recordFirmwareNotified);
  const key = nudge?.notice.notificationKey;

  useEffect(() => {
    if (!nudge || !key || shownThisSession.has(key)) return;
    const shown = notifyFirmwareUpdate(browserNotificationApi(), {
      notice: nudge.notice,
      title: t("firmwareUpdate.title"),
      body: t("firmwareUpdate.message", {
        current: nudge.notice.currentVersion,
        stable: nudge.notice.stableVersion,
      }),
      alreadyNotified: notified,
      onOpen: () => {
        window.open(nudge.flasherUrl, "_blank", "noopener,noreferrer");
      },
    });
    if (shown) {
      shownThisSession.add(key);
      recordNotified(key);
    }
  }, [key, nudge, notified, recordNotified, t]);

  return null;
};
