import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useQuery } from '@tanstack/react-query';
import { supabase } from './supabase';

/** Two kinds of update reach the phone:
 *  1. A new APK (new features that need the phone's own code). The app notices it here and sends the
 *     person to the download page. The release list lives in the `app_releases` table.
 *  2. A small JS/UI fix (EAS Update). It downloads quietly and only needs the app to be reopened. */

export const DOWNLOAD_URL = 'https://milklog.refactrix.com/download/latest';
export const RELEASES_URL = 'https://milklog.refactrix.com/releases';

export type Release = {
  version: string;
  summary_hi: string; summary_en: string;
  major_hi: string[]; major_en: string[];
  minor_hi: string[]; minor_en: string[];
  required: boolean;
  created_at: string;
};

/** The version installed on this phone (from app.json at build time). */
export const installedVersion = (): string => Constants.expoConfig?.version ?? '0.0.0';

/** > 0 when a is newer than b. Missing or odd parts count as 0. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

const DISMISSED_KEY = 'milklog.update.dismissed';

/** The newest published release, or null when none is newer than the installed app. Offline just returns null. */
export function useAppUpdate() {
  const [dismissed, setDismissed] = useState<string | null>(null);
  useEffect(() => { AsyncStorage.getItem(DISMISSED_KEY).then(setDismissed).catch(() => {}); }, []);

  const latest = useQuery({
    queryKey: ['latest-release'],
    staleTime: 1000 * 60 * 60 * 6,
    retry: 1,
    queryFn: async (): Promise<Release | null> => {
      const { data, error } = await supabase
        .from('app_releases')
        .select('version,summary_hi,summary_en,major_hi,major_en,minor_hi,minor_en,required,created_at')
        .eq('published', true)
        .order('created_at', { ascending: false })
        .limit(20);
      if (error) throw error;
      return (data as Release[]).sort((a, b) => compareVersions(b.version, a.version))[0] ?? null;
    },
  });

  const release = latest.data && compareVersions(latest.data.version, installedVersion()) > 0 ? latest.data : null;
  // Someone who tapped "Later" is not asked again for the same version, unless it is required.
  const hidden = !!release && !release.required && dismissed === release.version;

  const dismiss = useCallback(() => {
    if (!release) return;
    setDismissed(release.version);
    AsyncStorage.setItem(DISMISSED_KEY, release.version).catch(() => {});
  }, [release]);

  return { release: hidden ? null : release, dismiss };
}

const CHECK_EVERY_MS = 1000 * 60 * 30;

/** True once a small update has been downloaded and only needs the app reopened. */
export function useQuietUpdate() {
  const { isUpdatePending } = Updates.useUpdates();

  // The app already checks when it opens. Also check when it comes back to the front, at most every 30 minutes,
  // because many people never fully close the app.
  useEffect(() => {
    if (!Updates.isEnabled) return;
    let last = 0;
    const check = async () => {
      if (Date.now() - last < CHECK_EVERY_MS) return;
      last = Date.now();
      try {
        const r = await Updates.checkForUpdateAsync();
        if (r.isAvailable) await Updates.fetchUpdateAsync();
      } catch { /* offline or no update: stay quiet */ }
    };
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') check(); });
    return () => sub.remove();
  }, []);

  const restart = useCallback(() => { Updates.reloadAsync().catch(() => {}); }, []);
  return { ready: Updates.isEnabled && isUpdatePending, restart };
}
