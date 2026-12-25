import { isExpired } from '../domain/watchlist/removal.js';
import { classificationRevision } from '../domain/media/classification.mjs';
import { startClassificationBackfill } from '../services/mediaApi/classificationQueue.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildImportDedupeKey,
  hasUsableProviderIdentity,
} from '../domain/import/importer.js';
import {
  adaptWatchlistItem,
  mapWatchlistUpdatesForWrite,
} from '../domain/media/adapters.js';
import {
  buildMetadataAuditReport,
  getMetadataGaps,
  getShowMetadataRefreshTtlMs,
  hasListValues,
  hasValue,
  shouldRefreshAiringShowMetadata,
  shouldRefreshShowEpisodeMetadata,
} from '../domain/media/metadata.js';
import { buildWatchlistPayload } from '../domain/media/schema.js';
import {
  DAILY_TRAY_STORAGE_PREFIX,
  SPACE_ID_STORAGE_KEY,
} from '../config/constants.js';
import { isWhitelistedUid } from '../config/access.js';
import { toMillis } from '../utils/time.js';
import { debugLog } from '../utils/debugLog.js';
import { getJoinSpaceId, clearJoinParam } from '../utils/url.js';
import {
  getShowWatchStatus,
  isShowFullyWatched,
} from '../components/ItemDetailsModal/utils/showProgress.js';
import { useVersionUpdates } from './useVersionUpdates.js';
import { useViewHistory } from './useViewHistory.js';
import { logMetadataAuditSummary } from './metadataAuditConsole.js';
import { getAppId, initializeFirebase } from '../services/firebase/client.js';
import {
  isAnonymousAuthUser,
  signInWithGoogle,
  signInUser,
  signOutUser,
  subscribeToAuth,
} from '../services/firebase/auth.js';
import {
  createOrJoinSpaceByName,
  fetchSpace,
  fetchUserSpaces,
  joinSpace,
} from '../services/firebase/spaces.js';
import {
  addWatchlistItem,
  persistCatalogClassification,
  wipeWatchlist,
  removeWatchlistItems,
  restoreWatchlistItems,
  purgeRemovedWatchlistItems,
  deleteWatchlistItem,
  subscribeWatchlist,
  updateWatchlistItem,
  updateWatchlistStatus,
} from '../services/firebase/watchlist.js';
import {
  getMediaDetails,
  refreshMediaMetadata,
  searchMedia,
} from '../services/mediaApi/client.js';
import { refreshShowDataForMissingEpisodes } from '../services/mediaApi/showData.js';
import { createRequestPacer } from '../services/mediaApi/requestPacer.js';

const appId = getAppId();
const VIEW_STORAGE_KEY = 'hearth:last_view';
const VIEW_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const AUTO_SHOW_REFRESH_INTERVAL_MS = 24 * 60 * 60 * 1000; // 1 day
const AUTO_SHOW_REFRESH_MAX_ITEMS = 24;
const AUTO_SHOW_REFRESH_STORAGE_PREFIX = 'hearth:auto-show-refresh:v3';
const AUTO_AIRING_SHOW_REFRESH_INTERVAL_MS = 60 * 60 * 1000; // 1 hour (staleAfter controls actual rate)
const AUTO_AIRING_SHOW_REFRESH_MAX_ITEMS = 8;
const AUTO_AIRING_SHOW_REFRESH_STORAGE_PREFIX = 'hearth:airing-show-refresh:v1';
const BACKGROUND_AUDIT_INTERVAL_MS = 12 * 60 * 60 * 1000; // twice a day
const BACKGROUND_AUDIT_STORAGE_PREFIX = 'hearth:metadata-audit:v1';
const MANUAL_METADATA_REFRESH_MIN_INTERVAL_MS = 750;
const ACCESS_BLOCKED_MESSAGE =
  'This account is not approved for the main app. Redirecting to demo mode.';
const logAutoShowRefresh = (...args) =>
  debugLog('[auto-show-refresh]', ...args);
const logAiringShowRefresh = (...args) =>
  debugLog('[airing-show-refresh]', ...args);
const logBackgroundAudit = (...args) =>
  console.info('[metadata-audit]', ...args);

const areShowDataEqual = (left = {}, right = {}) =>
  JSON.stringify(left || {}) === JSON.stringify(right || {});

const getEpisodeSetSignature = (showData = {}) => {
  const seasons = Array.isArray(showData?.seasons) ? showData.seasons : [];
  return seasons
    .map((season) => {
      const seasonNumber =
        season?.seasonNumber ?? season?.number ?? season?.season_number ?? '';
      const episodes = Array.isArray(season?.episodes) ? season.episodes : [];
      const episodeKeys = episodes.map((episode) => {
        const episodeNumber =
          episode?.episodeNumber ??
          episode?.number ??
          episode?.episode_number ??
          '';
        return `${episode?.id || episode?.episodeId || ''}:${episodeNumber}`;
      });
      return `${seasonNumber}:${episodeKeys.join(',')}`;
    })
    .join('|');
};

const hasEpisodeSetChanged = (left = {}, right = {}) =>
  getEpisodeSetSignature(left) !== getEpisodeSetSignature(right);

const getInitialView = () => {
  if (typeof localStorage === 'undefined') return 'onboarding';
  const raw = localStorage.getItem(VIEW_STORAGE_KEY);
  if (!raw) return 'onboarding';
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed?.view &&
      parsed?.timestamp &&
      Date.now() - parsed.timestamp < VIEW_TTL_MS
    ) {
      return parsed.view;
    }
    return 'tonight';
  } catch (err) {
    console.warn('Failed to parse stored view', err);
    return 'onboarding';
  }
};

const normalizeSearchText = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const scoreSearchResult = ({ result, title, type, year }) => {
  let score = 0;
  const wantedType = type === 'show' ? 'show' : 'movie';
  const normalizedWantedTitle = normalizeSearchText(title);
  const normalizedResultTitle = normalizeSearchText(result?.title);
  const wantedYear = String(year || '').trim();
  const resultYear = String(result?.year || '').trim();

  if (result?.type === wantedType) score += 30;
  if (
    normalizedResultTitle &&
    normalizedResultTitle === normalizedWantedTitle
  ) {
    score += 50;
  }
  if (
    normalizedResultTitle &&
    normalizedWantedTitle &&
    normalizedResultTitle.includes(normalizedWantedTitle)
  ) {
    score += 10;
  }
  if (wantedYear && resultYear && wantedYear === resultYear) score += 15;
  return score;
};

const MIN_AUTO_MATCH_SCORE = 50;
const NON_BLOCKING_METADATA_GAPS = new Set(['logo', 'episodeDescriptions']);
const MAX_REPAIR_SEARCH_CANDIDATES = 5;

const pickBestSearchResult = ({ results, title, type, year }) => {
  if (!Array.isArray(results) || !results.length) return null;

  const ranked = [...results]
    .map((result) => ({
      result,
      score: scoreSearchResult({ result, title, type, year }),
    }))
    .sort((a, b) => b.score - a.score);

  const top = ranked[0];
  if (!top || top.score < MIN_AUTO_MATCH_SCORE) return null;
  return top.result;
};

const countBlockingMetadataGaps = (gaps = []) =>
  gaps.filter((gap) => !NON_BLOCKING_METADATA_GAPS.has(gap)).length;

const isRepairAttemptBetter = (currentBest, challenger) => {
  if (!challenger) return false;
  if (!currentBest) return true;

  const challengerBlocking = countBlockingMetadataGaps(
    challenger.remainingGaps,
  );
  const currentBlocking = countBlockingMetadataGaps(currentBest.remainingGaps);
  if (challengerBlocking !== currentBlocking) {
    return challengerBlocking < currentBlocking;
  }

  if (challenger.remainingGaps.length !== currentBest.remainingGaps.length) {
    return challenger.remainingGaps.length < currentBest.remainingGaps.length;
  }

  return challenger.score > currentBest.score;
};

const resolveProviderIdentityFromImport = (item = {}) => {
  const provider = String(
    item?.source?.provider || item?.media?.provider || item?.provider || '',
  )
    .trim()
    .toLowerCase();
  const providerId = String(
    item?.source?.providerId ||
      item?.media?.providerId ||
      item?.providerId ||
      item?.tmdb_id ||
      item?.tmdbId ||
      '',
  ).trim();

  if (!providerId) {
    const mediaId = String(item?.mediaId || item?.media_id || '').trim();
    const [mediaProvider = '', mediaProviderId = ''] = mediaId.split(':');
    const normalizedProvider = mediaProvider.trim().toLowerCase();
    const normalizedProviderId = mediaProviderId.trim();
    if (
      hasUsableProviderIdentity({
        provider: normalizedProvider,
        providerId: normalizedProviderId,
      })
    ) {
      return {
        provider: normalizedProvider,
        providerId: normalizedProviderId,
      };
    }
  }

  const normalizedProvider = provider || 'tmdb';
  if (
    !hasUsableProviderIdentity({
      provider: normalizedProvider,
      providerId,
    })
  ) {
    return null;
  }

  return {
    provider: normalizedProvider,
    providerId,
  };
};

const toFiniteNumber = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Number.parseFloat(String(value || '').trim());
  return Number.isFinite(parsed) ? parsed : null;
};

const toPositiveInteger = (value) => {
  const parsed = Number.parseInt(String(value || '').trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const hasSufficientImportMetadata = (item = {}, itemType = 'movie') => {
  const hasArtwork = hasValue(item?.poster) || hasValue(item?.backdrop);
  const hasYear = hasValue(item?.year);
  const hasRuntime = (toFiniteNumber(item?.runtimeMinutes) || 0) > 0;
  const hasGenres = hasListValues(item?.genres);
  const hasActors = hasListValues(item?.actors);
  const hasDirector = hasValue(item?.director);
  const hasSeasons =
    (toPositiveInteger(item?.totalSeasons) || 0) > 0 ||
    (Array.isArray(item?.seasons) && item.seasons.length > 0);
  const hasDescriptiveMetadata = hasGenres || hasActors || hasDirector;

  if (itemType === 'show') {
    return hasArtwork && hasYear && hasSeasons && hasDescriptiveMetadata;
  }

  return hasArtwork && hasYear && hasRuntime && hasDescriptiveMetadata;
};

const shouldHydrateImportItem = ({
  item = {},
  directIdentity = null,
  title = '',
  itemType = 'movie',
}) => {
  if (!title && !(directIdentity?.provider && directIdentity?.providerId)) {
    return false;
  }

  if (hasSufficientImportMetadata(item, itemType)) {
    return false;
  }

  // If the item already provides artwork but lacks a stable identity,
  // trust the import and skip slow title search for first-pass bulk loads.
  if (!directIdentity?.providerId && hasValue(item?.poster)) {
    return false;
  }

  return true;
};

const isRateLimitedError = (error) => {
  const message = String(error?.message || '').toLowerCase();
  const code = String(error?.code || '').toLowerCase();
  const status = Number(error?.requestMeta?.status || error?.status || 0);
  return (
    status === 429 ||
    code === 'rate_limited' ||
    message.includes('rate_limited') ||
    message.includes('too many requests')
  );
};

const mergeRefreshedItemState = (currentItem = {}, updates = {}) => {
  const nextMedia = {
    ...(currentItem?.media || {}),
    ...(updates?.media || {}),
  };
  const nextShowData = updates?.showData || currentItem?.showData || {};

  return {
    ...currentItem,
    ...updates,
    source: updates?.source || currentItem?.source || {},
    media: nextMedia,
    showData: nextShowData,
    title: updates?.title ?? nextMedia.title ?? currentItem?.title,
    type: updates?.type ?? nextMedia.type ?? currentItem?.type,
    year: updates?.year ?? nextMedia.year ?? currentItem?.year,
    overview: updates?.overview ?? nextMedia.overview ?? currentItem?.overview,
    runtimeMinutes:
      updates?.runtimeMinutes ??
      nextMedia.runtimeMinutes ??
      currentItem?.runtimeMinutes,
    genres: updates?.genres ?? nextMedia.genres ?? currentItem?.genres,
    actors: updates?.actors ?? nextMedia.cast ?? currentItem?.actors,
    director: updates?.director ?? currentItem?.director,
    poster: updates?.poster ?? nextMedia.poster ?? currentItem?.poster,
    backdrop: updates?.backdrop ?? nextMedia.backdrop ?? currentItem?.backdrop,
    logo: updates?.logo ?? nextMedia.logo ?? currentItem?.logo,
    totalSeasons:
      updates?.totalSeasons ??
      nextShowData?.seasonCount ??
      currentItem?.totalSeasons,
    seasons: updates?.seasons ?? nextShowData?.seasons ?? currentItem?.seasons,
    episodeProgress: updates?.episodeProgress ?? currentItem?.episodeProgress,
  };
};

const clearSpaceTrayCache = (targetSpaceId) => {
  if (typeof localStorage === 'undefined' || !targetSpaceId) return;
  const storagePrefix = `${DAILY_TRAY_STORAGE_PREFIX}:${targetSpaceId}:`;
  const keysToRemove = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key && key.startsWith(storagePrefix)) {
      keysToRemove.push(key);
    }
  }
  keysToRemove.forEach((key) => localStorage.removeItem(key));
};

const IMPORT_PREVIEW_LIMIT = 6;

const appendPreviewCard = (cards = [], card) => {
  const withoutDuplicate = cards.filter((existing) => existing.id !== card.id);
  return [card, ...withoutDuplicate].slice(0, IMPORT_PREVIEW_LIMIT);
};

export const useAppState = () => {
  const {
    autoReloadCountdown,
    dismissUpdate,
    handleReloadNow,
    newVersionAvailable,
    notifyUpdate,
    updateMessage,
  } = useVersionUpdates();

  const [auth, setAuth] = useState(null);
  const [db, setDb] = useState(null);
  const [user, setUser] = useState(null);
  const [firebaseInitResolved, setFirebaseInitResolved] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authResolved, setAuthResolved] = useState(false);
  const [spaceId, setSpaceId] = useState(
    () => localStorage.getItem(SPACE_ID_STORAGE_KEY) || '',
  );
  const [spaceName, setSpaceName] = useState('');
  const [joinSpaceId, setJoinSpaceId] = useState(() => getJoinSpaceId());
  const [joinError, setJoinError] = useState('');
  const [items, setItems] = useState([]);
  const classificationItemsRef = useRef(items);
  classificationItemsRef.current = items;
  useEffect(() => {
    if (!user || !isWhitelistedUid(user.uid) || !db || !spaceId)
      return undefined;
    let active = true;
    const stop = startClassificationBackfill({
      scope: `${appId}:${spaceId}`,
      getItems: () => classificationItemsRef.current,
      getToken: () => user.getIdToken(),
      onResult: (original, classification) =>
        persistCatalogClassification({
          db,
          appId,
          mediaId: original.mediaId || original.id,
          classification,
        }),
      onBatchResult: (results) => {
        if (!active) return;
        const classifications = new Map(
          results.map(({ item, classification }) => [item.id, classification]),
        );
        setItems((current) =>
          current.map((item) =>
            classifications.has(item.id)
              ? {
                  ...item,
                  media: {
                    ...item.media,
                    classification: classifications.get(item.id),
                  },
                }
              : item,
          ),
        );
      },
      onProgress: ({ processed, failed, pending }) => {
        if (failed > 0) {
          console.info(
            `[classification-backfill] ${processed} processed, ${failed} failed, ${pending} pending`,
          );
        } else if (pending === 0) {
          console.info(
            `[classification-backfill] complete: ${processed} processed`,
          );
        } else if (processed > 0 && processed % 25 === 0) {
          console.info(
            `[classification-backfill] ${processed} processed, ${pending} pending`,
          );
        }
      },
      // Counts only: no titles, notes or identities.
      onDiagnostics: (counts) =>
        console.info('[classification-backfill] status', counts),
    });
    return () => {
      active = false;
      stop();
    };
  }, [user, db, spaceId]);

  const [spaceLoading, setLoading] = useState(true);
  // The space record resolves before the first list of titles. Stay in the
  // loading state until that first list (or its error) arrives, so Tonight
  // never shows the empty shelf while titles are still on their way.
  const [shelfReady, setShelfReady] = useState(false);
  const loading =
    spaceLoading || (Boolean(user && spaceId && db) && !shelfReady);
  const { view, setView, goBack } = useViewHistory(getInitialView, {
    canRestore: authResolved ? Boolean(user) : undefined,
  });
  const [decisionResult, setDecisionResult] = useState(null);
  const [decisionContext, setDecisionContext] = useState(null);
  const [isDeciding, setIsDeciding] = useState(false);
  const [contextItems, setContextItems] = useState([]);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [removedItems, setRemovedItems] = useState([]);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);
  const [isWipingSpace, setIsWipingSpace] = useState(false);
  const [isMetadataRepairing, setIsMetadataRepairing] = useState(false);
  const [isSpaceSetupRunning, setIsSpaceSetupRunning] = useState(false);
  const [importProgress, setImportProgress] = useState(null);
  const [userSpaces, setUserSpaces] = useState([]);
  const [backgroundAuditReport, setBackgroundAuditReport] = useState(null);
  const autoShowRefreshInFlightRef = useRef(false);
  const airingShowRefreshInFlightRef = useRef(false);
  const forcedDemoRedirectRef = useRef(false);
  const isBootstrapping =
    Boolean(user) && Boolean(spaceId || joinSpaceId) && loading;

  // Persist the current view to localStorage (no auto-redirect while using)
  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        VIEW_STORAGE_KEY,
        JSON.stringify({ view, timestamp: Date.now() }),
      );
    }
  }, [view]);

  const notifyError = (message) => {
    setErrorMessage(message);
    setTimeout(() => setErrorMessage(''), 4000);
  };

  const forceRedirectToDemoMode = useCallback(async () => {
    if (forcedDemoRedirectRef.current) return;
    forcedDemoRedirectRef.current = true;

    setIsSigningIn(false);
    setUser(null);
    setSpaceId('');
    setSpaceName('');
    setJoinSpaceId('');
    setJoinError('');
    setItems([]);
    setAuthResolved(true);
    setLoading(false);
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SPACE_ID_STORAGE_KEY);
    }

    try {
      await signOutUser(auth);
    } catch (err) {
      console.warn('Failed to sign out blocked user session:', err);
    }

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', 'demo');
      url.searchParams.set('blocked', '1');
      window.location.replace(url.toString());
    }
  }, [auth]);

  useEffect(() => {
    const onReady = (client) => {
      setAuth(client.auth);
      setDb(client.db);
      setFirebaseInitResolved(true);
    };
    const client = initializeFirebase(onReady);
    setAuth(client.auth);
    setDb(client.db);
  }, []);

  useEffect(() => {
    if (!firebaseInitResolved) return undefined;

    const initAuth = async () => {
      if (!auth || !auth.app) {
        if (typeof window !== 'undefined' && window.__firebase_config) {
          // Config exists; auth state is still settling.
          return;
        }
        console.log('Firebase auth not available, skipping authentication');
        setAuthResolved(true);
        setLoading(false);
        return;
      }

      try {
        const initialToken =
          typeof __initial_auth_token !== 'undefined' && __initial_auth_token
            ? __initial_auth_token
            : null;
        await signInUser(auth, initialToken);
      } catch (err) {
        console.error('Error signing in:', err);
        notifyError("Couldn't sign in. Try again.");
      }
    };

    initAuth();

    try {
      const unsubscribe = subscribeToAuth(auth, (u) => {
        if (forcedDemoRedirectRef.current) {
          setAuthResolved(true);
          return;
        }

        if (isAnonymousAuthUser(u)) {
          // Regular app mode is Google-only; clear anonymous sessions.
          signOutUser(auth).catch(() => {});
          setUser(null);
          setAuthResolved(true);
          return;
        }

        if (u && !isWhitelistedUid(u.uid)) {
          notifyError(ACCESS_BLOCKED_MESSAGE);
          forceRedirectToDemoMode();
          return;
        }

        setUser(u);
        setAuthResolved(true);
      });
      return () => unsubscribe();
    } catch (err) {
      console.error('Error attaching auth state listener:', err);
      setAuthResolved(true);
    }

    return undefined;
  }, [auth, firebaseInitResolved, forceRedirectToDemoMode]);

  useEffect(() => {
    if (!user) return;
    if (!spaceId && !joinSpaceId) {
      setView('onboarding');
      setLoading(false);
    }
  }, [user, spaceId, joinSpaceId]);

  // Load all spaces the user belongs to so the switcher dropdown is always populated
  useEffect(() => {
    if (!user || !db) return;
    fetchUserSpaces({ db, appId, userId: user.uid })
      .then(setUserSpaces)
      .catch((err) => console.warn('Could not load user spaces:', err));
  }, [user, db]);

  useEffect(() => {
    if (!authResolved) return;
    if (user) return;
    setView('onboarding');
    setLoading(false);
  }, [authResolved, user]);

  useEffect(() => {
    if (!user || !db || !joinSpaceId) return;

    let isMounted = true;

    const runJoin = async () => {
      setIsSpaceSetupRunning(true);
      setLoading(true);
      try {
        const data = await joinSpace({
          db,
          appId,
          spaceId: joinSpaceId,
          userId: user.uid,
        });

        if (!data) {
          if (isMounted) {
            setJoinError('Invite link is invalid or expired.');
            setView('onboarding');
            setJoinSpaceId('');
            setSpaceId('');
            setSpaceName('');
          }
          clearJoinParam();
          return;
        }

        localStorage.setItem(SPACE_ID_STORAGE_KEY, joinSpaceId);
        if (isMounted) {
          setSpaceId(joinSpaceId);
          setSpaceName(data?.name || 'Tonight');
          setJoinError('');
          setView('tonight');
        }
        clearJoinParam();
        setJoinSpaceId('');
      } catch (err) {
        console.error('Error joining space:', err);
        if (isMounted) {
          setJoinError('Invite link is invalid or expired.');
          setView('onboarding');
          setJoinSpaceId('');
          setSpaceId('');
          setSpaceName('');
        }
        clearJoinParam();
        notifyError("Couldn't join space. Try again.");
      } finally {
        if (isMounted) {
          setIsSpaceSetupRunning(false);
          setLoading(false);
        }
      }
    };

    runJoin();

    return () => {
      isMounted = false;
    };
  }, [db, joinSpaceId, user]);

  useEffect(() => {
    if (!user || !db || !spaceId || joinSpaceId) return;

    let isMounted = true;

    const loadSpace = async () => {
      setLoading(true);
      try {
        const data = await fetchSpace({ db, appId, spaceId });
        if (!data) {
          localStorage.removeItem(SPACE_ID_STORAGE_KEY);
          if (isMounted) {
            setSpaceId('');
            setSpaceName('');
            setJoinError('Space not found. Create a new one.');
            setView('onboarding');
          }
          return;
        }
        if (isMounted) {
          setSpaceName(data?.name || 'Tonight');
          setView('tonight');
        }
      } catch (err) {
        console.error('Error loading space:', err);
        notifyError("Couldn't load space. Try again.");
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadSpace();

    return () => {
      isMounted = false;
    };
  }, [db, joinSpaceId, spaceId, user]);

  useEffect(() => {
    if (!firebaseInitResolved) return;
    if (!user || !spaceId || !db) {
      if (!db) {
        if (typeof window !== 'undefined' && window.__firebase_config) return;
        console.log('Firebase not available, using local storage only');
        setLoading(false);
      }
      setRemovedItems([]);
      return;
    }

    setRemovedItems([]);
    setLoading(true);
    setShelfReady(false);
    // If the first list never arrives (offline, blocked), stop waiting.
    const readyFallback = setTimeout(() => setShelfReady(true), 10000);
    const unsubscribe = subscribeWatchlist({
      db,
      appId,
      spaceId,
      onRemoved: (removed) => {
        setRemovedItems(removed);
        const expired = removed.filter((item) => isExpired(item));
        if (expired.length)
          purgeRemovedWatchlistItems({
            db,
            appId,
            spaceId,
            itemIds: expired.map((item) => item.id),
          }).then((results) => {
            if (results.some((result) => result.status === 'failed'))
              notifyError(
                'Some expired titles could not be cleared. Open Recently removed to try again.',
              );
          });
      },
      onNext: (snapshot) => {
        const fetchedItems = snapshot.docs.map((docSnap) =>
          adaptWatchlistItem({
            id: docSnap.id,
            ...docSnap.data(),
          }),
        );
        fetchedItems.sort((a, b) => {
          const aTime = toMillis(a.createdAt || a.timestamp);
          const bTime = toMillis(b.createdAt || b.timestamp);
          return bTime - aTime;
        });
        setItems(fetchedItems);
        setLoading(false);
        setShelfReady(true);
      },
      onError: (error) => {
        console.error('Error fetching items:', error);
        notifyError("Couldn't load the shelf. Try again.");
        setLoading(false);
        setShelfReady(true);
      },
    });

    return () => {
      clearTimeout(readyFallback);
      unsubscribe();
    };
  }, [db, firebaseInitResolved, spaceId, user]);

  const handleCreateSpace = async (name) => {
    const trimmedName = name.trim();
    if (!trimmedName) return;
    if (!user || !db || !auth || !auth.app) {
      notifyError('Sign in with Google to create or join a space.');
      return;
    }

    const authUser = auth.currentUser;
    if (!authUser || authUser.uid !== user.uid) {
      notifyError('Auth session is still syncing. Please try again.');
      return;
    }

    try {
      await authUser.getIdToken(true);
    } catch (tokenErr) {
      console.error(
        'Error refreshing auth token before space create:',
        tokenErr,
      );
      notifyError("Couldn't verify your sign-in session. Try again.");
      return;
    }

    setIsSpaceSetupRunning(true);
    try {
      const space = await createOrJoinSpaceByName({
        db,
        appId,
        name: trimmedName,
        userId: user.uid,
      });

      if (!space?.id) {
        throw new Error('space-unavailable');
      }

      localStorage.setItem(SPACE_ID_STORAGE_KEY, space.id);
      setSpaceId(space.id);
      setSpaceName(space.name || trimmedName);
      setView('tonight');
    } catch (err) {
      console.error('Error creating space:', {
        code: err?.code,
        message: err?.message,
        appId,
        userUid: user?.uid,
      });
      notifyError("Couldn't create space. Try again.");
    } finally {
      setIsSpaceSetupRunning(false);
    }
  };

  const handleSignIn = async () => {
    if (!auth || !auth.app) {
      notifyError('Auth service is not available.');
      return;
    }
    setIsSigningIn(true);
    try {
      await signInWithGoogle(auth);
    } catch (err) {
      console.error('Error signing in with Google:', err);
      notifyError('Google sign-in failed. Try again.');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleAddItem = async (itemData, { allowRestore = true } = {}) => {
    if (!user || !spaceId || !db) {
      notifyError('Database not available. Please check your connection.');
      return { status: 'failed' };
    }
    try {
      const payload = buildWatchlistPayload(
        {
          ...itemData,
          status: itemData?.status || 'unwatched',
        },
        user.uid,
      );

      const hasProviderIdentity = Boolean(
        payload?.source?.provider && payload?.source?.providerId,
      );
      if (hasProviderIdentity) {
        const duplicateExists = items.some((existingItem) => {
          if (
            removedItems.some(
              (removed) =>
                buildImportDedupeKey(removed) === buildImportDedupeKey(payload),
            )
          )
            return false;
          if (payload.mediaId && existingItem?.mediaId === payload.mediaId) {
            return true;
          }
          const existingProvider = String(
            existingItem?.source?.provider || '',
          ).toLowerCase();
          const existingProviderId = String(
            existingItem?.source?.providerId || '',
          );
          const nextProvider = String(
            payload.source.provider || '',
          ).toLowerCase();
          const nextProviderId = String(payload.source.providerId || '');
          return (
            existingProvider &&
            existingProviderId &&
            existingProvider === nextProvider &&
            existingProviderId === nextProviderId
          );
        });

        if (duplicateExists) {
          notifyError('That title is already on your shelf.');
          return { status: 'exists' };
        }
      }

      const added = await addWatchlistItem({
        db,
        appId,
        spaceId,
        payload: { ...payload, additionOrigin: 'manual' },
        allowRestore,
      });
      if (added.status === 'removed') {
        notifyError('This title is in Recently removed. Restore it there.');
        return added;
      }
      if (added.status === 'restored')
        notifyUpdate(`Brought back ${payload.title} from Recently removed.`);
      setView('tonight');
      return added;
    } catch (err) {
      console.error('Error adding item:', err);
      notifyError("Something didn't save. Try again.");
      return { status: 'failed' };
    }
  };

  const handleImportItems = async (itemsToImport) => {
    if (!user || !spaceId || !db) {
      notifyError('Database not available. Please check your connection.');
      return false;
    }
    try {
      const existingKeys = new Set(
        items
          .map((existingItem) => buildImportDedupeKey(existingItem))
          .filter(Boolean),
      );
      const importKeys = new Set();
      const itemsForLookup = [];
      let duplicateCount = 0;

      for (const item of itemsToImport) {
        const dedupeKey = buildImportDedupeKey(item);
        if (!dedupeKey) {
          itemsForLookup.push(item);
          continue;
        }
        if (existingKeys.has(dedupeKey) || importKeys.has(dedupeKey)) {
          duplicateCount += 1;
          continue;
        }
        importKeys.add(dedupeKey);
        itemsForLookup.push(item);
      }

      if (!itemsForLookup.length) {
        if (duplicateCount > 0) {
          notifyError(
            `Skipped ${duplicateCount} duplicate import item${
              duplicateCount === 1 ? '' : 's'
            } (same title/type/year or provider).`,
          );
        }
        return;
      }

      let matchedCount = 0;
      let unmatchedCount = 0;
      let importedCount = 0;
      let skippedLookupCount = 0;
      let hydrationCompleted = 0;
      const hydrationTotal = itemsForLookup.filter((item) => {
        const title = String(item?.title || '').trim();
        const itemType = item?.type === 'show' ? 'show' : 'movie';
        const directIdentity = resolveProviderIdentityFromImport(item);
        return shouldHydrateImportItem({
          item,
          directIdentity,
          title,
          itemType,
        });
      }).length;

      setImportProgress({
        phase: 'matching',
        startedAt: Date.now(),
        total: itemsForLookup.length,
        processed: 0,
        imported: 0,
        matched: 0,
        unmatched: 0,
        duplicateCount,
        rateLimitedCount: 0,
        isRateLimitedBackoff: false,
        hydrationTotal,
        hydrationCompleted,
        previewCards: [],
      });

      for (let index = 0; index < itemsForLookup.length; index += 1) {
        const item = itemsForLookup[index];
        const title = String(item?.title || '').trim();
        const itemType = item?.type === 'show' ? 'show' : 'movie';
        let nextItem = item;
        let resolvedType = itemType;
        let provider = '';
        let providerId = '';
        let details = null;
        const directIdentity = resolveProviderIdentityFromImport(item);
        const shouldHydrate = shouldHydrateImportItem({
          item,
          directIdentity,
          title,
          itemType,
        });

        if (!shouldHydrate) {
          skippedLookupCount += 1;
        } else if (directIdentity?.provider && directIdentity?.providerId) {
          provider = directIdentity.provider;
          providerId = directIdentity.providerId;
          try {
            details = await getMediaDetails({
              provider,
              providerId,
              type: itemType,
            });
            matchedCount += 1;
          } catch (error) {
            if (isRateLimitedError(error)) {
              setImportProgress((current) => {
                if (!current) return current;
                return {
                  ...current,
                  isRateLimitedBackoff: true,
                  rateLimitedCount: Number(current.rateLimitedCount || 0) + 1,
                };
              });
            }
            unmatchedCount += 1;
          }
          hydrationCompleted += 1;
        } else if (!title) {
          unmatchedCount += 1;
          hydrationCompleted += 1;
        } else {
          try {
            const searchData = await searchMedia({
              q: title,
              type: itemType,
              page: 1,
            });
            const best = pickBestSearchResult({
              results: searchData?.results,
              title,
              type: itemType,
              year: item?.year,
            });

            if (best?.provider && best?.providerId) {
              details = await getMediaDetails({
                provider: best.provider,
                providerId: best.providerId,
                type: best.type || itemType,
              });
              provider = best.provider;
              providerId = best.providerId;
              matchedCount += 1;
            } else {
              unmatchedCount += 1;
            }
          } catch (error) {
            if (isRateLimitedError(error)) {
              setImportProgress((current) => {
                if (!current) return current;
                return {
                  ...current,
                  isRateLimitedBackoff: true,
                  rateLimitedCount: Number(current.rateLimitedCount || 0) + 1,
                };
              });
            }
            unmatchedCount += 1;
          }
          hydrationCompleted += 1;
        }

        if (details) {
          resolvedType =
            item?.type === 'show' || item?.type === 'movie'
              ? item.type
              : details?.type === 'show'
              ? 'show'
              : 'movie';
          const poster = String(
            item?.poster || details?.posterUrl || '',
          ).trim();
          const backdrop = String(
            item?.backdrop || details?.backdropUrl || '',
          ).trim();
          const logo = String(item?.logo || details?.logoUrl || '').trim();
          const importedRuntimeMinutes = toFiniteNumber(item?.runtimeMinutes);
          const runtimeMinutes = Number.isFinite(importedRuntimeMinutes)
            ? importedRuntimeMinutes
            : Number.isFinite(details?.runtimeMinutes)
            ? details.runtimeMinutes
            : item?.runtimeMinutes;
          const importedYear = String(item?.year || '').trim();
          const year = importedYear || details?.year || '';
          const importedGenres = hasListValues(item?.genres)
            ? item.genres
            : null;
          const importedActors = hasListValues(item?.actors)
            ? item.actors
            : null;
          const director = String(
            item?.director ||
              (Array.isArray(details?.directors) && details.directors[0]) ||
              (resolvedType === 'show' &&
              Array.isArray(details?.creators) &&
              details.creators[0]
                ? details.creators[0]
                : '') ||
              '',
          ).trim();
          const seasonSummaries =
            resolvedType === 'show' && Array.isArray(details?.seasonSummaries)
              ? details.seasonSummaries
                  .map((season) => ({
                    number: Number(season?.seasonNumber),
                    seasonNumber: Number(season?.seasonNumber),
                    name: season?.name || '',
                    episodeCount: Number(season?.episodeCount) || 0,
                    airDate: season?.airDate || '',
                    poster: season?.posterUrl || '',
                    episodes: [],
                  }))
                  .filter((season) => Number.isFinite(season.number))
              : [];
          const importedSeasonCount = toPositiveInteger(item?.totalSeasons);
          const importedSeasons = Array.isArray(item?.seasons)
            ? item.seasons
            : [];

          nextItem = {
            ...item,
            schemaVersion: 2,
            title: item?.title || details?.title || title,
            type: resolvedType,
            year,
            runtimeMinutes,
            genres:
              importedGenres ||
              (Array.isArray(details?.genres) && details.genres.length
                ? details.genres
                : item?.genres),
            actors:
              importedActors ||
              (Array.isArray(details?.cast) && details.cast.length
                ? details.cast
                : item?.actors),
            director,
            poster,
            backdrop,
            logo,
            source: {
              provider: provider || 'tmdb',
              providerId: providerId || '',
              fetchedAt: Date.now(),
              locale: 'en-US',
            },
            media: {
              ...details,
              type: resolvedType,
              title: item?.title || details?.title || title,
              year,
              runtimeMinutes,
              genres:
                importedGenres ||
                (Array.isArray(details?.genres) ? details.genres : []),
              cast:
                importedActors ||
                (Array.isArray(details?.cast) ? details.cast : []),
              directors: director ? [director] : details?.directors,
              creators:
                resolvedType === 'show'
                  ? director
                    ? [director]
                    : details?.creators
                  : details?.creators,
              poster,
              backdrop,
              logo,
            },
            showData:
              resolvedType === 'show'
                ? {
                    seasonCount:
                      importedSeasonCount ||
                      (Number.isFinite(details?.seasonCount) &&
                      details.seasonCount > 0
                        ? details.seasonCount
                        : seasonSummaries.length || null),
                    seasons:
                      importedSeasons.length > 0
                        ? importedSeasons
                        : seasonSummaries,
                  }
                : { seasonCount: null, seasons: [] },
          };
        }

        const payload = buildWatchlistPayload(
          {
            ...nextItem,
            status: nextItem?.status || 'unwatched',
          },
          user.uid,
        );

        const added = await addWatchlistItem({
          db,
          appId,
          spaceId,
          payload: { ...payload, additionOrigin: 'import' },
        });
        if (added.status === 'restored')
          notifyUpdate(`Brought back ${payload.title} from Recently removed.`);
        importedCount += 1;

        const previewId = payload.mediaId || `${index}`;
        const progressSnapshot = {
          imported: importedCount,
          matched: matchedCount,
          unmatched: unmatchedCount,
        };
        const hydrationCompletedSnapshot = hydrationCompleted;
        setImportProgress((current) => {
          if (!current) return current;
          return {
            ...current,
            processed: progressSnapshot.imported,
            imported: progressSnapshot.imported,
            matched: progressSnapshot.matched,
            unmatched: progressSnapshot.unmatched,
            isRateLimitedBackoff: false,
            hydrationCompleted: hydrationCompletedSnapshot,
            previewCards: appendPreviewCard(current.previewCards, {
              id: previewId,
              title: payload.title || title || '[untitled]',
              poster: payload.poster || '',
              type: payload.type || itemType,
            }),
          };
        });
      }

      setIsImportOpen(false);
      setView('tonight');
      if (importedCount > 0) {
        notifyUpdate(
          `Imported ${importedCount} title${importedCount === 1 ? '' : 's'}.`,
        );
      }
      if (matchedCount > 0) {
        notifyUpdate(
          `Found metadata for ${matchedCount} imported title${
            matchedCount === 1 ? '' : 's'
          }.`,
        );
      }
      if (skippedLookupCount > 0) {
        notifyUpdate(
          `Used provided metadata without API lookup for ${skippedLookupCount} title${
            skippedLookupCount === 1 ? '' : 's'
          }.`,
        );
      }
      if (unmatchedCount > 0) {
        notifyError(
          `${unmatchedCount} import item${
            unmatchedCount === 1 ? '' : 's'
          } could not be matched for poster/backdrop.`,
        );
      }
      if (duplicateCount > 0) {
        notifyError(
          `Skipped ${duplicateCount} duplicate import item${
            duplicateCount === 1 ? '' : 's'
          } (same title/type/year or provider).`,
        );
      }
      setImportProgress(null);
    } catch (err) {
      console.error('Error importing items:', err);
      setImportProgress(null);
      notifyError("Something didn't save. Try again.");
      return false;
    }
  };

  const handleExportItems = async () => {
    if (!items.length) {
      notifyError('Nothing to export yet.');
      return;
    }
    const payload = items.map((item) => {
      const entry = {
        schemaVersion: 2,
        mediaId: item.mediaId || '',
        title: item.title,
        type: item.type,
        status: item.status || 'unwatched',
        vibe: item.vibe,
        energy: item.energy,
        userState: {
          tagProvenance:
            item.userState?.tagProvenance || item.tagProvenance || {},
        },
      };
      if (item.source?.provider) {
        entry.provider = item.source.provider;
      }
      if (item.source?.providerId) {
        entry.providerId = item.source.providerId;
      }
      if (item.note) entry.note = item.note;
      if (item.poster) entry.poster = item.poster;
      if (item.backdrop) entry.backdrop = item.backdrop;
      if (item.logo) entry.logo = item.logo;
      if (item.year) entry.year = item.year;
      if (item.director) entry.director = item.director;
      if (item.genres?.length) entry.genres = item.genres;
      if (item.actors?.length) entry.actors = item.actors;
      if (Number.isFinite(item.runtimeMinutes)) {
        entry.runtimeMinutes = item.runtimeMinutes;
      }
      if (item.totalSeasons) entry.totalSeasons = item.totalSeasons;
      if (item.totalEpisodes) entry.totalEpisodes = item.totalEpisodes;
      if (Array.isArray(item.seasons) && item.seasons.length) {
        entry.seasons = item.seasons;
      }
      if (item.episodeProgress) entry.episodeProgress = item.episodeProgress;
      if (item.startedAt) entry.startedAt = item.startedAt;
      return entry;
    });
    const exportText = JSON.stringify(payload, null, 2);

    // Create a blob and download as file instead of clipboard
    const blob = new Blob([exportText], {
      type: 'application/json;charset=utf-8',
    });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    const timestamp = new Date().toISOString().split('T')[0];
    link.setAttribute('href', url);
    link.setAttribute('download', `hearth-export-${timestamp}.json`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    notifyUpdate('Export downloaded as JSON file.');
  };

  const handleSignOut = async () => {
    try {
      await signOutUser(auth);
    } catch (err) {
      console.warn('Sign out failed:', err);
    } finally {
      localStorage.removeItem(SPACE_ID_STORAGE_KEY);
      setSpaceId('');
      setSpaceName('');
      setItems([]);
      setUser(null);
      setView('onboarding');
    }
  };

  const handleLoadUserSpaces = async () => {
    if (!user || !db) return;
    try {
      const spaces = await fetchUserSpaces({ db, appId, userId: user.uid });
      setUserSpaces(spaces);
    } catch (err) {
      console.warn('Could not load user spaces:', err);
    }
  };

  const handleSwitchSpace = (targetSpaceId, targetSpaceName) => {
    if (!targetSpaceId || targetSpaceId === spaceId) return;
    clearSpaceTrayCache(spaceId);
    localStorage.setItem(SPACE_ID_STORAGE_KEY, targetSpaceId);
    setSpaceId(targetSpaceId);
    setSpaceName(targetSpaceName || '');
    setItems([]);
  };

  const handleMarkWatched = async (id, currentStatus) => {
    if (!db || !spaceId) {
      notifyError('Database not available. Please check your connection.');
      return;
    }
    const item = items.find((entry) => entry.id === id);
    if (
      currentStatus !== 'watched' &&
      item?.type === 'show' &&
      !isShowFullyWatched(item)
    ) {
      notifyError('Finish every episode to mark this show watched.');
      return;
    }
    const newStatus = currentStatus === 'watched' ? 'unwatched' : 'watched';
    try {
      await updateWatchlistStatus({
        db,
        appId,
        spaceId,
        itemId: id,
        status: newStatus,
      });
    } catch (err) {
      console.error('Error updating status:', err);
      notifyError("Something didn't save. Try again.");
    }
  };

  const handleUpdateItem = async (id, updates) => {
    if (!db || !spaceId) {
      notifyError('Database not available. Please check your connection.');
      return;
    }
    const item = items.find((entry) => entry.id === id);
    const nextUpdates = { ...updates };
    if (
      item?.type === 'show' &&
      Object.prototype.hasOwnProperty.call(updates, 'episodeProgress')
    ) {
      const nextItem = { ...item, ...updates };
      const nextStatus = getShowWatchStatus(nextItem);
      if (nextUpdates.status !== nextStatus) {
        nextUpdates.status = nextStatus;
      }
    }
    const writeUpdates = mapWatchlistUpdatesForWrite(item, nextUpdates);
    try {
      await updateWatchlistItem({
        db,
        appId,
        spaceId,
        itemId: id,
        updates: writeUpdates,
      });
    } catch (err) {
      console.error('Error updating item:', err);
      notifyError("Something didn't save. Try again.");
    }
  };

  const handleDelete = async (id, options = {}) => {
    if (!db || !spaceId) {
      notifyError('Database not available. Please check your connection.');
      return;
    }
    const shouldConfirm = !options?.skipConfirm;
    if (
      shouldConfirm &&
      typeof window !== 'undefined' &&
      !window.confirm('Remove this memory?')
    ) {
      return;
    }
    try {
      await deleteWatchlistItem({ db, appId, spaceId, itemId: id });
    } catch (err) {
      console.error('Error deleting:', err);
      notifyError("Couldn't remove that. Try again.");
    }
  };

  const buildUpdatesFromRefreshed = (
    currentItem,
    refreshed = {},
    options = {},
  ) => {
    const recomputeShowStatus = options.recomputeShowStatus !== false;
    const updates = {
      schemaVersion: 2,
      source: refreshed.source,
      media: {
        ...refreshed.media,
        poster: refreshed.media?.poster || refreshed.media?.posterUrl || '',
        backdrop:
          refreshed.media?.backdrop || refreshed.media?.backdropUrl || '',
        logo: refreshed.media?.logo || refreshed.media?.logoUrl || '',
      },
      showData: refreshed.showData || { seasonCount: null, seasons: [] },
    };

    // Preserve enrichment on factual no-op refreshes, and keep deliberate
    // catalog corrections independent of provider payloads.
    if (currentItem.media?.classificationOverride) {
      updates.media.classificationOverride =
        currentItem.media.classificationOverride;
    }
    if (
      currentItem.media?.classification?.pipelineVersion &&
      classificationRevision(currentItem) ===
        classificationRevision({
          source: refreshed.source,
          media: updates.media,
        })
    ) {
      updates.media.classification = currentItem.media.classification;
    }

    if (refreshed.media?.title) updates.title = refreshed.media.title;
    if (refreshed.media?.type) updates.type = refreshed.media.type;
    if (refreshed.media?.year) updates.year = refreshed.media.year;
    if (refreshed.media?.overview) updates.overview = refreshed.media.overview;
    if (Number.isFinite(refreshed.media?.runtimeMinutes)) {
      updates.runtimeMinutes = refreshed.media.runtimeMinutes;
    }
    if (Array.isArray(refreshed.media?.genres)) {
      updates.genres = refreshed.media.genres;
    }
    if (Array.isArray(refreshed.media?.cast)) {
      updates.actors = refreshed.media.cast;
    }
    const refreshedType = refreshed.media?.type || refreshed.type || '';
    const isShow = refreshedType === 'show';
    const primaryCredit =
      (Array.isArray(refreshed.media?.directors) &&
        refreshed.media.directors[0]) ||
      (isShow && Array.isArray(refreshed.media?.creators)
        ? refreshed.media.creators[0]
        : '');
    if (primaryCredit) {
      updates.director = String(primaryCredit).trim();
    }
    if (refreshed.media?.poster || refreshed.media?.posterUrl) {
      updates.poster = refreshed.media.poster || refreshed.media.posterUrl;
    }
    if (refreshed.media?.backdrop || refreshed.media?.backdropUrl) {
      updates.backdrop =
        refreshed.media.backdrop || refreshed.media.backdropUrl;
    }
    if (refreshed.media?.logo || refreshed.media?.logoUrl) {
      updates.logo = refreshed.media.logo || refreshed.media.logoUrl;
    }
    if (
      Number.isFinite(refreshed.showData?.seasonCount) &&
      refreshed.showData.seasonCount > 0
    ) {
      updates.totalSeasons = refreshed.showData.seasonCount;
    }
    if (Array.isArray(refreshed.showData?.seasons)) {
      updates.seasons = refreshed.showData.seasons;
    }
    if (
      recomputeShowStatus &&
      isShow &&
      Array.isArray(refreshed.showData?.seasons)
    ) {
      const nextItem = {
        ...currentItem,
        ...updates,
        type: 'show',
        seasons: refreshed.showData.seasons,
      };
      updates.status = getShowWatchStatus(nextItem);
    }

    return updates;
  };

  const handleRefreshMetadata = async (id) => {
    if (!db || !spaceId) {
      notifyError('Database not available. Please check your connection.');
      return;
    }

    const item = items.find((entry) => entry.id === id);
    if (!item?.source?.provider || !item?.source?.providerId) {
      notifyError('This item has no provider metadata source.');
      return;
    }

    try {
      const refreshed = await refreshMediaMetadata({
        provider: item.source.provider,
        providerId: item.source.providerId,
        type: item.type || 'auto',
      });

      await updateWatchlistItem({
        db,
        appId,
        spaceId,
        itemId: id,
        updates: buildUpdatesFromRefreshed(item, refreshed),
      });
      notifyUpdate('Metadata refreshed.');
    } catch (err) {
      console.error('Error refreshing metadata:', err);
      notifyError('Could not refresh metadata right now.');
    }
  };

  const handleMetadataAudit = () => {
    const report = buildMetadataAuditReport(items);
    logMetadataAuditSummary(report, { source: 'manual' });
    if (!report.totalItems) {
      notifyUpdate('Metadata audit: no titles to check.');
      return report;
    }
    if (!report.itemsWithGaps) {
      notifyUpdate(
        `Metadata audit: all ${report.totalItems} title(s) look complete.`,
      );
      return report;
    }
    notifyUpdate(
      `Metadata audit: ${report.itemsWithGaps}/${report.totalItems} need repair.`,
    );
    return report;
  };

  const handleMetadataRefreshAll = async () => {
    if (!db || !spaceId) {
      notifyError('Database not available. Please check your connection.');
      return;
    }
    if (isMetadataRepairing) return;

    const candidates = items;
    if (!candidates.length) {
      notifyUpdate('No titles found to refresh.');
      return;
    }

    setIsMetadataRepairing(true);
    const refreshStartedAt = Date.now();
    const requestProvider = createRequestPacer({
      minIntervalMs: MANUAL_METADATA_REFRESH_MIN_INTERVAL_MS,
    });
    let refreshedCount = 0;
    let failedCount = 0;
    const stillMissing = [];
    try {
      for (const item of candidates) {
        try {
          let provider = String(item?.source?.provider || '').trim();
          let providerId = String(item?.source?.providerId || '').trim();
          const hadProviderIdentity = Boolean(provider && providerId);
          const itemType = item?.type === 'show' ? 'show' : 'movie';
          let searchResults = null;

          if (!provider || !providerId) {
            const searchData = await requestProvider(() =>
              searchMedia({
                q: item.title,
                type: itemType,
                page: 1,
              }),
            );
            searchResults = Array.isArray(searchData?.results)
              ? searchData.results
              : [];
            const best = pickBestSearchResult({
              results: searchResults,
              title: item.title,
              type: itemType,
              year: item?.year,
            });
            provider = String(best?.provider || '').trim();
            providerId = String(best?.providerId || '').trim();
          }

          if (!provider || !providerId) {
            failedCount += 1;
            continue;
          }

          const refreshed = await requestProvider(() =>
            refreshMediaMetadata({
              provider,
              providerId,
              type: item?.type || 'auto',
            }),
          );

          const initialUpdates = buildUpdatesFromRefreshed(item, refreshed, {
            recomputeShowStatus: false,
          });
          const initialNextItem = mergeRefreshedItemState(item, initialUpdates);
          let bestAttempt = {
            provider,
            providerId,
            refreshed,
            updates: initialUpdates,
            remainingGaps: getMetadataGaps(initialNextItem),
            score: scoreSearchResult({
              result: {
                title: refreshed?.media?.title || item?.title,
                type: refreshed?.media?.type || itemType,
                year: refreshed?.media?.year || item?.year,
              },
              title: item?.title,
              type: itemType,
              year: item?.year,
            }),
          };

          if (
            countBlockingMetadataGaps(bestAttempt.remainingGaps) > 0 &&
            item?.title &&
            !hadProviderIdentity
          ) {
            if (!searchResults) {
              const searchData = await requestProvider(() =>
                searchMedia({
                  q: item.title,
                  type: itemType,
                  page: 1,
                }),
              );
              searchResults = Array.isArray(searchData?.results)
                ? searchData.results
                : [];
            }

            for (const result of searchResults.slice(
              0,
              MAX_REPAIR_SEARCH_CANDIDATES,
            )) {
              const candidateProvider = String(result?.provider || '').trim();
              const candidateProviderId = String(
                result?.providerId || '',
              ).trim();
              if (!candidateProvider || !candidateProviderId) continue;
              if (
                candidateProvider === bestAttempt.provider &&
                candidateProviderId === bestAttempt.providerId
              ) {
                continue;
              }

              try {
                const candidateRefreshed = await requestProvider(() =>
                  refreshMediaMetadata({
                    provider: candidateProvider,
                    providerId: candidateProviderId,
                    type: item?.type || 'auto',
                  }),
                );
                const candidateUpdates = buildUpdatesFromRefreshed(
                  item,
                  candidateRefreshed,
                  {
                    recomputeShowStatus: false,
                  },
                );
                const candidateNextItem = mergeRefreshedItemState(
                  item,
                  candidateUpdates,
                );
                const challenger = {
                  provider: candidateProvider,
                  providerId: candidateProviderId,
                  refreshed: candidateRefreshed,
                  updates: candidateUpdates,
                  remainingGaps: getMetadataGaps(candidateNextItem),
                  score: scoreSearchResult({
                    result,
                    title: item?.title,
                    type: itemType,
                    year: item?.year,
                  }),
                };

                if (isRepairAttemptBetter(bestAttempt, challenger)) {
                  bestAttempt = challenger;
                }
                if (
                  countBlockingMetadataGaps(bestAttempt.remainingGaps) === 0
                ) {
                  break;
                }
              } catch (error) {
                console.warn(
                  'Metadata repair candidate failed for item:',
                  item?.title,
                  candidateProvider,
                  candidateProviderId,
                  error,
                );
              }
            }
          }

          await updateWatchlistItem({
            db,
            appId,
            spaceId,
            itemId: item.id,
            updates: bestAttempt.updates,
          });
          refreshedCount += 1;

          if (countBlockingMetadataGaps(bestAttempt.remainingGaps) > 0) {
            stillMissing.push({
              title: item?.title || '[untitled]',
              gaps: bestAttempt.remainingGaps,
            });
            console.warn(
              'Metadata repair incomplete for item:',
              item?.title,
              bestAttempt.remainingGaps,
            );
          }
        } catch (error) {
          console.warn('Metadata repair failed for item:', item?.title, error);
          failedCount += 1;
        }
      }
    } finally {
      setIsMetadataRepairing(false);
    }

    console.info('[metadata-refresh] Summary', {
      totalTitles: candidates.length,
      refreshedTitles: refreshedCount,
      failedTitles: failedCount,
      titlesWithProviderGaps: stillMissing.length,
      durationMs: Date.now() - refreshStartedAt,
      minimumRequestIntervalMs: MANUAL_METADATA_REFRESH_MIN_INTERVAL_MS,
    });

    if (refreshedCount > 0) {
      notifyUpdate(
        `Metadata refresh completed for ${refreshedCount} title(s).`,
      );
    }
    if (stillMissing.length > 0) {
      const detail = stillMissing
        .slice(0, 3)
        .map((entry) => `${entry.title} (${entry.gaps.join(', ')})`)
        .join('; ');
      notifyError(
        `${
          stillMissing.length
        } refreshed title(s) still have provider metadata gaps.${
          detail ? ` ${detail}` : ''
        }`,
      );
    }
    if (failedCount > 0) {
      notifyError(`${failedCount} title(s) could not be refreshed.`);
    }
  };

  useEffect(() => {
    if (!db || !spaceId || !user || loading) return;
    if (typeof localStorage === 'undefined') return;
    if (autoShowRefreshInFlightRef.current) {
      logAutoShowRefresh('Skipped: refresh already in flight.');
      return;
    }

    const storageKey = `${AUTO_SHOW_REFRESH_STORAGE_PREFIX}:${spaceId}`;
    let lastRunAt = 0;
    let cursor = 0;

    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey) || 'null');
      lastRunAt = Number(parsed?.lastRunAt || 0);
      cursor = Number(parsed?.cursor || 0);
    } catch (err) {
      console.warn('Failed to parse auto show refresh state:', err);
    }

    const candidates = items
      .filter((item) => {
        return shouldRefreshShowEpisodeMetadata(item);
      })
      .sort((a, b) =>
        String(a.title || '').localeCompare(String(b.title || '')),
      );

    if (!candidates.length) {
      logAutoShowRefresh('No shows with episode metadata gaps to refresh.');
      return;
    }

    if (Date.now() - lastRunAt < AUTO_SHOW_REFRESH_INTERVAL_MS) {
      logAutoShowRefresh(
        `Skipped: last run at ${new Date(
          lastRunAt,
        ).toISOString()} (interval not reached).`,
      );
      return;
    }

    const safeCursor = Math.max(0, cursor) % candidates.length;
    const batchSize = Math.min(AUTO_SHOW_REFRESH_MAX_ITEMS, candidates.length);
    const batch = Array.from({ length: batchSize }, (_, index) => {
      const candidateIndex = (safeCursor + index) % candidates.length;
      return candidates[candidateIndex];
    });
    const nextCursor = (safeCursor + batchSize) % candidates.length;

    autoShowRefreshInFlightRef.current = true;
    logAutoShowRefresh(
      `Starting refresh for ${batch.length} show(s) with episode gaps. Cursor ${safeCursor} -> ${nextCursor}.`,
    );
    const runAutoRefresh = async () => {
      let refreshedCount = 0;
      try {
        for (const item of batch) {
          try {
            const refreshedShowData = await refreshShowDataForMissingEpisodes({
              provider: item.source.provider,
              providerId: item.source.providerId,
              currentShowData: {
                ...(item.showData || {}),
                seasons: Array.isArray(item.showData?.seasons)
                  ? item.showData.seasons
                  : item.seasons,
              },
            });
            const currentShowData = item.showData || {
              seasonCount: item.totalSeasons || null,
              episodeCount: item.totalEpisodes || null,
              seasons: item.seasons || [],
            };

            const nextItem = {
              ...item,
              showData: refreshedShowData,
              seasons: refreshedShowData.seasons,
              totalSeasons:
                refreshedShowData.seasonCount || item.totalSeasons || null,
              totalEpisodes:
                refreshedShowData.episodeCount || item.totalEpisodes || null,
            };
            const nextStatus = getShowWatchStatus(nextItem);

            if (areShowDataEqual(currentShowData, refreshedShowData)) {
              if (item.status !== nextStatus) {
                await updateWatchlistItem({
                  db,
                  appId,
                  spaceId,
                  itemId: item.id,
                  updates: mapWatchlistUpdatesForWrite(item, {
                    status: nextStatus,
                  }),
                });
                refreshedCount += 1;
                logAutoShowRefresh(
                  `Updated status: ${item?.title || item?.id}`,
                );
              } else {
                logAutoShowRefresh(`No changes: ${item?.title || item?.id}`);
              }
              continue;
            }

            const episodeSetChanged = hasEpisodeSetChanged(
              currentShowData,
              refreshedShowData,
            );
            const updates = {
              showData: refreshedShowData,
              totalSeasons: refreshedShowData.seasonCount || null,
              totalEpisodes: refreshedShowData.episodeCount || null,
              seasons: refreshedShowData.seasons,
            };
            if (episodeSetChanged || item.status !== nextStatus) {
              updates.status = nextStatus;
            }

            await updateWatchlistItem({
              db,
              appId,
              spaceId,
              itemId: item.id,
              updates: mapWatchlistUpdatesForWrite(item, updates),
            });
            refreshedCount += 1;
            logAutoShowRefresh(`Refreshed: ${item?.title || item?.id}`);
          } catch (error) {
            console.warn(
              'Background show metadata refresh failed for item:',
              item?.title,
              error,
            );
          }
        }
      } finally {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ lastRunAt: Date.now(), cursor: nextCursor }),
        );
        logAutoShowRefresh(
          `Completed. Refreshed ${refreshedCount}/${batch.length} show(s).`,
        );
        autoShowRefreshInFlightRef.current = false;
      }
    };

    runAutoRefresh();
  }, [db, items, loading, spaceId, user]);

  useEffect(() => {
    if (!db || !spaceId || !user || loading) return;
    if (typeof localStorage === 'undefined') return;
    if (airingShowRefreshInFlightRef.current) {
      logAiringShowRefresh('Skipped: refresh already in flight.');
      return;
    }

    const storageKey = `${AUTO_AIRING_SHOW_REFRESH_STORAGE_PREFIX}:${spaceId}`;
    let lastRunAt = 0;
    let cursor = 0;

    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey) || 'null');
      lastRunAt = Number(parsed?.lastRunAt || 0);
      cursor = Number(parsed?.cursor || 0);
    } catch (err) {
      console.warn('Failed to parse airing show refresh state:', err);
    }

    const candidates = items
      .filter((item) => shouldRefreshAiringShowMetadata(item))
      .sort((a, b) =>
        String(a.title || '').localeCompare(String(b.title || '')),
      );

    if (!candidates.length) {
      logAiringShowRefresh('No airing shows with stale metadata to refresh.');
      return;
    }

    if (Date.now() - lastRunAt < AUTO_AIRING_SHOW_REFRESH_INTERVAL_MS) {
      logAiringShowRefresh(
        `Skipped: last run at ${new Date(
          lastRunAt,
        ).toISOString()} (interval not reached).`,
      );
      return;
    }

    const safeCursor = Math.max(0, cursor) % candidates.length;
    const batchSize = Math.min(
      AUTO_AIRING_SHOW_REFRESH_MAX_ITEMS,
      candidates.length,
    );
    const batch = Array.from({ length: batchSize }, (_, index) => {
      const candidateIndex = (safeCursor + index) % candidates.length;
      return candidates[candidateIndex];
    });
    const nextCursor = (safeCursor + batchSize) % candidates.length;

    airingShowRefreshInFlightRef.current = true;
    logAiringShowRefresh(
      `Starting refresh for ${batch.length} airing show(s). Cursor ${safeCursor} -> ${nextCursor}.`,
    );

    const runAiringRefresh = async () => {
      let refreshedCount = 0;
      try {
        for (const item of batch) {
          try {
            const refreshedShowData = await refreshShowDataForMissingEpisodes({
              provider: item.source.provider,
              providerId: item.source.providerId,
              currentShowData: {
                ...(item.showData || {}),
                seasons: Array.isArray(item.showData?.seasons)
                  ? item.showData.seasons
                  : item.seasons,
              },
            });
            const currentShowData = item.showData || {
              seasonCount: item.totalSeasons || null,
              episodeCount: item.totalEpisodes || null,
              seasons: item.seasons || [],
            };

            const episodeSetChanged = hasEpisodeSetChanged(
              currentShowData,
              refreshedShowData,
            );
            const nextItem = {
              ...item,
              showData: refreshedShowData,
              seasons: refreshedShowData.seasons,
              totalSeasons:
                refreshedShowData.seasonCount || item.totalSeasons || null,
              totalEpisodes:
                refreshedShowData.episodeCount || item.totalEpisodes || null,
            };
            const nextStatus = getShowWatchStatus(nextItem);
            const updates = {
              showData: refreshedShowData,
              totalSeasons: refreshedShowData.seasonCount || null,
              totalEpisodes: refreshedShowData.episodeCount || null,
              seasons: refreshedShowData.seasons,
              'source.fetchedAt': Date.now(),
              'source.staleAfter':
                Date.now() + getShowMetadataRefreshTtlMs(nextItem),
            };
            if (episodeSetChanged || item.status !== nextStatus) {
              updates.status = nextStatus;
            }

            await updateWatchlistItem({
              db,
              appId,
              spaceId,
              itemId: item.id,
              updates: mapWatchlistUpdatesForWrite(item, updates),
            });
            refreshedCount += 1;
            logAiringShowRefresh(
              `Refreshed: ${item?.title || item?.id}${
                episodeSetChanged ? ' (new episodes)' : ''
              }`,
            );
          } catch (error) {
            console.warn(
              'Airing show metadata refresh failed for item:',
              item?.title,
              error,
            );
          }
        }
      } finally {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ lastRunAt: Date.now(), cursor: nextCursor }),
        );
        logAiringShowRefresh(
          `Completed. Refreshed ${refreshedCount}/${batch.length} airing show(s).`,
        );
        airingShowRefreshInFlightRef.current = false;
      }
    };

    runAiringRefresh();
  }, [db, items, loading, spaceId, user]);

  // Silent, periodic metadata audit. Runs in the background (no toasts) so gaps
  // are surfaced in logs and made available to the audit modal without anyone
  // having to open it manually. The on-demand `handleMetadataAudit` still works.
  useEffect(() => {
    if (!spaceId || loading) return;
    if (typeof localStorage === 'undefined') return;
    if (!Array.isArray(items) || !items.length) return;

    const storageKey = `${BACKGROUND_AUDIT_STORAGE_PREFIX}:${spaceId}`;
    let lastRunAt = 0;
    try {
      const parsed = JSON.parse(localStorage.getItem(storageKey) || 'null');
      lastRunAt = Number(parsed?.lastRunAt || 0);
    } catch (err) {
      console.warn('Failed to parse metadata audit state:', err);
    }

    if (Date.now() - lastRunAt < BACKGROUND_AUDIT_INTERVAL_MS) return;

    try {
      const report = buildMetadataAuditReport(items);
      setBackgroundAuditReport(report);
      logMetadataAuditSummary(report, { source: 'background' });
      localStorage.setItem(
        storageKey,
        JSON.stringify({ lastRunAt: Date.now() }),
      );
      logBackgroundAudit(
        `Audited ${report.totalItems} title(s): ${report.itemsWithGaps} with gaps, ${report.completeItems} complete.`,
      );
    } catch (err) {
      console.warn('Background metadata audit failed:', err);
    }
  }, [items, loading, spaceId]);

  const handleBulkDelete = async (ids, options = {}) => {
    if (!db || !spaceId) {
      notifyError('Database not available. Please check your connection.');
      return false;
    }
    if (!ids || ids.length === 0) return false;
    const shouldConfirm = !options?.skipConfirm;
    if (
      shouldConfirm &&
      typeof window !== 'undefined' &&
      !window.confirm(
        `Delete ${ids.length} item${
          ids.length === 1 ? '' : 's'
        }? You can restore them from Recently removed for 24 hours.`,
      )
    ) {
      return false;
    }
    setIsBulkDeleting(true);
    try {
      const results = await removeWatchlistItems({
        db,
        appId,
        spaceId,
        itemIds: ids,
        removedBy: user.uid,
      });
      return results;
    } catch (err) {
      console.error('Error deleting items:', err);
      notifyError("Couldn't remove items. Try again.");
      return false;
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleRestoreRemoved = async (id) => {
    const [result] = await restoreWatchlistItems({
      db,
      appId,
      spaceId,
      itemIds: [id],
    });
    return result;
  };
  const handlePurgeRemoved = async () => {
    if (!db || !spaceId) return [];
    return purgeRemovedWatchlistItems({
      db,
      appId,
      spaceId,
      itemIds: removedItems.map((item) => item.id),
    });
  };

  const handleDeleteAll = async () => {
    if (!db || !spaceId) {
      notifyError('Database not available. Please check your connection.');
      return false;
    }

    setIsWipingSpace(true);

    try {
      await wipeWatchlist({ db, appId, spaceId });
      setRemovedItems([]);

      clearSpaceTrayCache(spaceId);
      setItems([]);
      setContextItems([]);
      setDecisionResult(null);
      setDecisionContext(null);
      setIsImportOpen(false);
      setView('tonight');
      notifyUpdate('Space wiped clean.');
      return true;
    } catch (err) {
      console.error('Error wiping space:', err);
      notifyError("Couldn't clear this space. Try again.");
      return false;
    } finally {
      setIsWipingSpace(false);
    }
  };

  const startDecision = (poolOfItems, context = null) => {
    const pool =
      poolOfItems && poolOfItems.length > 0
        ? poolOfItems
        : items.filter(
            (i) => i.status === 'unwatched' || i.status === 'watching',
          );

    if (pool.length === 0) return;

    setIsDeciding(true);
    setDecisionResult(null);
    setDecisionContext(context);
    setContextItems(pool);
    setView('decision');

    setTimeout(() => {
      const randomItem = pool[Math.floor(Math.random() * pool.length)];
      setDecisionResult(randomItem);
      setIsDeciding(false);
    }, 2000);
  };

  return {
    authResolved,
    autoReloadCountdown,
    contextItems,
    decisionContext,
    decisionResult,
    dismissUpdate,
    errorMessage,
    handleAddItem,
    handleBulkDelete,
    removedItems,
    handleRestoreRemoved,
    handlePurgeRemoved,
    handleCreateSpace,
    handleDeleteAll,
    handleDelete,
    handleExportItems,
    goBack,
    handleImportItems,
    handleMarkWatched,
    handleMetadataAudit,
    handleMetadataRefreshAll,
    backgroundAuditReport,
    handleRefreshMetadata,
    handleReloadNow,
    handleLoadUserSpaces,
    handleSignIn,
    handleSignOut,
    handleSwitchSpace,
    handleUpdateItem,
    isBulkDeleting,
    isBootstrapping,
    isDeciding,
    isImportOpen,
    isMetadataRepairing,
    isSpaceSetupRunning,
    isWipingSpace,
    isSigningIn,
    importProgress,
    items,
    joinError,
    loading,
    newVersionAvailable,
    user,
    setDecisionResult,
    setIsImportOpen,
    setView,
    spaceId,
    spaceName,
    startDecision,
    userSpaces,
    updateMessage,
    view,
  };
};
