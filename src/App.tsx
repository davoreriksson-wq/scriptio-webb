import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Clapperboard,
  Cloud,
  FileText,
  HelpCircle,
  Moon,
  Settings,
  Sun,
  Upload,
} from 'lucide-react';
import { BoardLibrary } from './components/BoardLibrary';
import { CreateBoardModal } from './components/CreateBoardModal';
import { CreateScriptModal } from './components/CreateScriptModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FabSpeedDial, type SpeedDialAction } from './components/FabSpeedDial';
import { InfoModal, type InfoModalSection } from './components/InfoModal';
import { PdfExportModal } from './components/PdfExportModal';
import { ScreenplayWorkspace } from './components/ScreenplayWorkspace';
import { ScriptPdfExportModal } from './components/ScriptPdfExportModal';
import { SettingsModal } from './components/SettingsModal';
import { StudioWorkspace } from './components/StudioWorkspace';
import { useTheme } from './hooks/useTheme';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  createCloudBoard,
  createCloudFrame,
  createCloudScript,
  deleteCloudBoard,
  deleteCloudFrame,
  deleteCloudScript,
  fetchBoardFramesOnce,
  migrateLocalDataToCloud,
  reorderCloudFrames,
  subscribeBoardFrames,
  subscribeUserBoards,
  subscribeUserScripts,
  updateCloudBoard,
  updateCloudFrame,
  updateCloudScript,
  upsertUserProfile,
} from './lib/firestoreSync';
import {
  createBlankFrame,
  loadLocalStudioData,
  saveLocalStudioData,
  type LocalStudioData,
} from './lib/localStore';
import { parseImportedScreenplayFile } from './lib/screenplayFormats';
import {
  createScreenplayElement,
  estimateScreenplayPages,
  extractScreenplayScenes,
  getSceneContentForShot,
  type Screenplay,
} from './types/screenplay';
import {
  generateSafeId,
  sanitizeStrokes,
  type AspectRatio,
  type Storyboard,
  type StoryboardFrame,
} from './types/storyboard';

type ScriptPatch = Partial<
  Pick<
    Screenplay,
    'title' | 'author' | 'logline' | 'draftLabel' | 'contact' | 'linkedBoardId' | 'elements'
  >
>;

type BoardPatch = Partial<Pick<Storyboard, 'title' | 'director' | 'description'>>;

type FramePatch = Partial<
  Pick<
    StoryboardFrame,
    | 'title'
    | 'shotSize'
    | 'cameraAngle'
    | 'cameraMovement'
    | 'lens'
    | 'durationSec'
    | 'actionDescription'
    | 'dialogue'
    | 'audioNotes'
    | 'backgroundColor'
    | 'strokes'
    | 'linkedScriptId'
    | 'linkedSceneId'
    | 'linkedSceneHeading'
  >
>;

const SYNC_DEBOUNCE_MS = 1200;
const ECHO_GRACE_MS = 1000;

function getFriendlySyncError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (lower.includes('resource-exhausted') || lower.includes('quota')) {
    return 'Cloud sync quota reached temporarily. Changes remain cached locally.';
  }
  if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
    return '';
  }
  if (lower.includes('popup-blocked')) {
    return 'Sign-in popup was blocked. Please allow popups and try again.';
  }
  if (lower.includes('permission-denied') || lower.includes('insufficient permissions')) {
    return 'Sync permission error. Please sign in again.';
  }
  return 'Could not sync right now. Changes are saved locally.';
}

function StudioApp() {
  const { theme, preference, setPreference, toggleTheme, seed, setSeed } = useTheme();

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Local offline projects (used when signed out; auto-migrated on sign-in)
  const [localData, setLocalData] = useState<LocalStudioData>(() => loadLocalStudioData());

  // Cloud-synced projects (real-time Firestore + persistent IndexedDB offline cache)
  const [cloudBoards, setCloudBoards] = useState<Storyboard[]>([]);
  const [cloudScripts, setCloudScripts] = useState<Screenplay[]>([]);
  const [cloudFramesByBoard, setCloudFramesByBoard] = useState<Record<string, StoryboardFrame[]>>(
    {}
  );

  // Navigation & active selection
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [activeFrameId, setActiveFrameId] = useState<string | null>(null);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);
  const [focusSceneId, setFocusSceneId] = useState<string | null>(null);
  const [libraryFilter, setLibraryFilter] = useState<'all' | 'scripts' | 'boards'>('all');

  // Modals, Speed-Dial & snackbar
  const [showCreateBoardModal, setShowCreateBoardModal] = useState(false);
  const [showCreateScriptModal, setShowCreateScriptModal] = useState(false);
  const [showBoardExportModal, setShowBoardExportModal] = useState(false);
  const [showScriptExportModal, setShowScriptExportModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [infoModalSection, setInfoModalSection] = useState<InfoModalSection | null>(null);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const importScriptInputRef = useRef<HTMLInputElement | null>(null);

  // Debounced cloud write buffers & echo-suppression refs
  const userRef = useRef<User | null>(null);
  const localDataRef = useRef<LocalStudioData>(localData);
  const migratingUidRef = useRef<string | null>(null);
  const fetchedBoardIdsRef = useRef<Set<string>>(new Set());

  const pendingScriptPatchesRef = useRef<Map<string, ScriptPatch>>(new Map());
  const pendingScriptTimersRef = useRef<Map<string, number>>(new Map());
  const recentScriptFlushRef = useRef<Map<string, { patch: ScriptPatch; expiresAt: number }>>(
    new Map()
  );

  const pendingBoardPatchesRef = useRef<Map<string, BoardPatch>>(new Map());
  const pendingBoardTimersRef = useRef<Map<string, number>>(new Map());
  const recentBoardFlushRef = useRef<Map<string, { patch: BoardPatch; expiresAt: number }>>(
    new Map()
  );

  const pendingFramePatchesRef = useRef<
    Map<string, { boardId: string; frameId: string; patch: FramePatch }>
  >(new Map());
  const pendingFrameTimersRef = useRef<Map<string, number>>(new Map());
  const recentFrameFlushRef = useRef<Map<string, { patch: FramePatch; expiresAt: number }>>(
    new Map()
  );

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    localDataRef.current = localData;
    saveLocalStudioData(localData);
  }, [localData]);

  const showToast = useCallback((msg: string) => {
    if (!msg) return;
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  const userDisplayName = useMemo(() => {
    if (!user) return 'Writer';
    return user.displayName || user.email?.split('@')[0] || 'Writer';
  }, [user]);

  // Flush helpers for debounced cloud saves
  const flushScriptWrite = useCallback(
    async (scriptId: string) => {
      const timer = pendingScriptTimersRef.current.get(scriptId);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        pendingScriptTimersRef.current.delete(scriptId);
      }
      const patch = pendingScriptPatchesRef.current.get(scriptId);
      if (!patch) return;
      pendingScriptPatchesRef.current.delete(scriptId);

      recentScriptFlushRef.current.set(scriptId, {
        patch,
        expiresAt: Date.now() + ECHO_GRACE_MS,
      });

      if (!userRef.current) return;
      try {
        await updateCloudScript(scriptId, patch);
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
    },
    [showToast]
  );

  const flushBoardWrite = useCallback(
    async (boardId: string) => {
      const timer = pendingBoardTimersRef.current.get(boardId);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        pendingBoardTimersRef.current.delete(boardId);
      }
      const patch = pendingBoardPatchesRef.current.get(boardId);
      if (!patch) return;
      pendingBoardPatchesRef.current.delete(boardId);

      recentBoardFlushRef.current.set(boardId, {
        patch,
        expiresAt: Date.now() + ECHO_GRACE_MS,
      });

      if (!userRef.current) return;
      try {
        await updateCloudBoard(boardId, patch);
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
    },
    [showToast]
  );

  const flushFrameWrite = useCallback(
    async (key: string) => {
      const timer = pendingFrameTimersRef.current.get(key);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        pendingFrameTimersRef.current.delete(key);
      }
      const entry = pendingFramePatchesRef.current.get(key);
      if (!entry) return;
      pendingFramePatchesRef.current.delete(key);

      recentFrameFlushRef.current.set(key, {
        patch: entry.patch,
        expiresAt: Date.now() + ECHO_GRACE_MS,
      });

      const currentUser = userRef.current;
      if (!currentUser) return;
      const displayName = currentUser.displayName || currentUser.email?.split('@')[0] || 'Creator';
      try {
        await updateCloudFrame(
          currentUser.uid,
          displayName,
          entry.boardId,
          entry.frameId,
          entry.patch
        );
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
    },
    [showToast]
  );

  const flushAllPendingWrites = useCallback(async () => {
    const tasks: Promise<void>[] = [];
    for (const scriptId of Array.from(pendingScriptPatchesRef.current.keys())) {
      tasks.push(flushScriptWrite(scriptId));
    }
    for (const boardId of Array.from(pendingBoardPatchesRef.current.keys())) {
      tasks.push(flushBoardWrite(boardId));
    }
    for (const frameKey of Array.from(pendingFramePatchesRef.current.keys())) {
      tasks.push(flushFrameWrite(frameKey));
    }
    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  }, [flushBoardWrite, flushFrameWrite, flushScriptWrite]);

  // Flush any in-flight edits when switching apps, locking phone, or closing tab
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushAllPendingWrites();
      }
    };
    const handlePageHide = () => {
      void flushAllPendingWrites();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [flushAllPendingWrites]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Cloud profile sync, automatic local-to-cloud migration, and live subscriptions
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setCloudBoards([]);
      setCloudScripts([]);
      setCloudFramesByBoard({});
      fetchedBoardIdsRef.current.clear();
      migratingUidRef.current = null;
      return;
    }

    const uid = user.uid;
    const displayName = user.displayName || user.email?.split('@')[0] || 'Writer';

    void upsertUserProfile(user).catch((err) => {
      console.error('Profile sync failed:', err);
    });

    // Migrate any pre-existing local projects automatically on sign-in
    const snapshotLocal = localDataRef.current;
    if (
      migratingUidRef.current !== uid &&
      (snapshotLocal.boards.length > 0 || snapshotLocal.scripts.length > 0)
    ) {
      migratingUidRef.current = uid;
      void migrateLocalDataToCloud(uid, displayName, snapshotLocal)
        .then(({ boardsMigrated, scriptsMigrated }) => {
          const total = boardsMigrated + scriptsMigrated;
          if (total > 0) {
            setLocalData({ boards: [], framesByBoard: {}, scripts: [] });
            showToast(
              `Synced ${total} local ${total === 1 ? 'project' : 'projects'} to your account.`
            );
          }
        })
        .catch((err) => {
          migratingUidRef.current = null;
          showToast(getFriendlySyncError(err));
        });
    }

    const unsubScripts = subscribeUserScripts(
      uid,
      (incoming) => {
        const now = Date.now();
        const merged = incoming.map((remote) => {
          const pending = pendingScriptPatchesRef.current.get(remote.id);
          const recent = recentScriptFlushRef.current.get(remote.id);
          const activePatch =
            pending || (recent && recent.expiresAt > now ? recent.patch : undefined);
          if (!activePatch) return remote;
          const next: Screenplay = { ...remote, ...activePatch };
          if (activePatch.elements) {
            next.sceneCount = extractScreenplayScenes(activePatch.elements).length;
            next.pageCount = estimateScreenplayPages(activePatch.elements);
          }
          return next;
        });
        setCloudScripts(merged);
      },
      (err) => {
        showToast(getFriendlySyncError(err));
      }
    );

    const unsubBoards = subscribeUserBoards(
      uid,
      (incoming) => {
        const now = Date.now();
        const merged = incoming.map((remote) => {
          const pending = pendingBoardPatchesRef.current.get(remote.id);
          const recent = recentBoardFlushRef.current.get(remote.id);
          const activePatch =
            pending || (recent && recent.expiresAt > now ? recent.patch : undefined);
          return activePatch ? { ...remote, ...activePatch } : remote;
        });
        setCloudBoards(merged);
      },
      (err) => {
        showToast(getFriendlySyncError(err));
      }
    );

    return () => {
      unsubScripts();
      unsubBoards();
    };
  }, [authReady, user, showToast]);

  // Real-time frames listener for the currently open cloud storyboard
  useEffect(() => {
    if (!user || !activeBoardId) return;
    const isCloudBoard = cloudBoards.some((b) => b.id === activeBoardId);
    if (!isCloudBoard) return;

    fetchedBoardIdsRef.current.add(activeBoardId);
    const unsub = subscribeBoardFrames(
      activeBoardId,
      (incoming) => {
        const now = Date.now();
        const merged = incoming.map((remote) => {
          const key = `${activeBoardId}::${remote.id}`;
          const pending = pendingFramePatchesRef.current.get(key)?.patch;
          const recent = recentFrameFlushRef.current.get(key);
          const activePatch =
            pending || (recent && recent.expiresAt > now ? recent.patch : undefined);
          return activePatch ? { ...remote, ...activePatch } : remote;
        });
        setCloudFramesByBoard((prev) => ({
          ...prev,
          [activeBoardId]: merged,
        }));
      },
      (err) => {
        showToast(getFriendlySyncError(err));
      }
    );

    return () => unsub();
  }, [user, activeBoardId, cloudBoards, showToast]);

  // Lazily fetch frames once per unopened cloud board for thumbnails & linked-shot badges
  useEffect(() => {
    if (!user || cloudBoards.length === 0) return;
    const missingIds = cloudBoards
      .map((b) => b.id)
      .filter((id) => id !== activeBoardId && !fetchedBoardIdsRef.current.has(id));
    if (missingIds.length === 0) return;

    missingIds.forEach((id) => fetchedBoardIdsRef.current.add(id));
    let cancelled = false;

    void Promise.allSettled(
      missingIds.map(async (boardId) => {
        const frames = await fetchBoardFramesOnce(boardId);
        return { boardId, frames };
      })
    ).then((results) => {
      if (cancelled) return;
      const updates: Record<string, StoryboardFrame[]> = {};
      for (const r of results) {
        if (r.status === 'fulfilled') {
          updates[r.value.boardId] = r.value.frames;
        }
      }
      if (Object.keys(updates).length > 0) {
        setCloudFramesByBoard((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user, cloudBoards, activeBoardId]);

  const handleSignIn = useCallback(async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      const signedInUser = await signInWithGoogle();
      showToast(`Signed in as ${signedInUser.displayName || signedInUser.email || 'Google user'}.`);
    } catch (err) {
      const msg = getFriendlySyncError(err);
      if (msg) showToast(msg);
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy, showToast]);

  const handleSignOut = useCallback(async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await flushAllPendingWrites();
      await signOutUser();
      setActiveBoardId(null);
      setActiveFrameId(null);
      setActiveScriptId(null);
      setFocusSceneId(null);
      showToast('Signed out. Local offline mode is active.');
    } catch (err) {
      showToast(getFriendlySyncError(err));
    } finally {
      setAuthBusy(false);
    }
  }, [authBusy, flushAllPendingWrites, showToast]);

  // Unified data source: cloud when signed in, localStorage when signed out
  const isCloudMode = Boolean(user);

  const framesByBoard = isCloudMode ? cloudFramesByBoard : localData.framesByBoard;

  const allBoards = useMemo(() => {
    const source = isCloudMode ? cloudBoards : localData.boards;
    const combined = [...source];
    combined.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return combined;
  }, [isCloudMode, cloudBoards, localData.boards]);

  const allScripts = useMemo(() => {
    const source = isCloudMode ? cloudScripts : localData.scripts;
    const combined = [...source];
    combined.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return combined;
  }, [isCloudMode, cloudScripts, localData.scripts]);

  const activeBoard = useMemo(
    () => allBoards.find((b) => b.id === activeBoardId) || null,
    [allBoards, activeBoardId]
  );

  const activeScript = useMemo(
    () => allScripts.find((s) => s.id === activeScriptId) || null,
    [allScripts, activeScriptId]
  );

  const activeFrames = useMemo(() => {
    if (!activeBoard) return [];
    return framesByBoard[activeBoard.id] || [];
  }, [activeBoard, framesByBoard]);

  useEffect(() => {
    if (!activeBoard) return;
    if (
      activeFrames.length > 0 &&
      (!activeFrameId || !activeFrames.some((f) => f.id === activeFrameId))
    ) {
      setActiveFrameId(activeFrames[0].id);
    }
  }, [activeBoard, activeFrames, activeFrameId]);

  const previewFrames = useMemo(() => {
    const map: Record<string, StoryboardFrame | undefined> = {};
    for (const [boardId, list] of Object.entries(framesByBoard)) {
      if (list[0]) map[boardId] = list[0];
    }
    return map;
  }, [framesByBoard]);

  const linkedShotCountByScript = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const frames of Object.values(framesByBoard)) {
      for (const frame of frames) {
        if (frame.linkedScriptId) {
          counts[frame.linkedScriptId] = (counts[frame.linkedScriptId] || 0) + 1;
        }
      }
    }
    return counts;
  }, [framesByBoard]);

  const activeScriptLinkedShotsByScene = useMemo(() => {
    const map: Record<string, StoryboardFrame[]> = {};
    if (!activeScript) return map;
    for (const frames of Object.values(framesByBoard)) {
      for (const frame of frames) {
        if (frame.linkedScriptId === activeScript.id && frame.linkedSceneId) {
          if (!map[frame.linkedSceneId]) map[frame.linkedSceneId] = [];
          map[frame.linkedSceneId].push(frame);
        }
      }
    }
    return map;
  }, [activeScript, framesByBoard]);

  const goHome = useCallback(() => {
    void flushAllPendingWrites();
    setActiveBoardId(null);
    setActiveFrameId(null);
    setActiveScriptId(null);
    setFocusSceneId(null);
  }, [flushAllPendingWrites]);

  const handleOpenBoard = useCallback(
    (board: Storyboard, frameId?: string) => {
      void flushAllPendingWrites();
      setActiveScriptId(null);
      setFocusSceneId(null);
      setActiveBoardId(board.id);
      if (frameId) {
        setActiveFrameId(frameId);
      } else {
        const first = framesByBoard[board.id]?.[0];
        setActiveFrameId(first?.id ?? null);
      }
    },
    [flushAllPendingWrites, framesByBoard]
  );

  const handleOpenBoardFrame = useCallback(
    (boardId: string, frameId?: string) => {
      const target = allBoards.find((b) => b.id === boardId);
      if (!target) {
        showToast('Linked storyboard was not found.');
        return;
      }
      handleOpenBoard(target, frameId);
    },
    [allBoards, handleOpenBoard, showToast]
  );

  const handleOpenScript = useCallback(
    (script: Screenplay, sceneId?: string) => {
      void flushAllPendingWrites();
      setActiveBoardId(null);
      setActiveFrameId(null);
      setActiveScriptId(script.id);
      setFocusSceneId(sceneId ?? null);
    },
    [flushAllPendingWrites]
  );

  const handleOpenScriptScene = useCallback(
    (scriptId: string, sceneId?: string) => {
      const target = allScripts.find((s) => s.id === scriptId);
      if (!target) {
        showToast('Linked screenplay was not found.');
        return;
      }
      handleOpenScript(target, sceneId);
    },
    [allScripts, handleOpenScript, showToast]
  );

  const handleCreateBoard = async (input: {
    title: string;
    director: string;
    description: string;
    aspectRatio: AspectRatio;
  }) => {
    const now = Date.now();
    const ownerId = user ? user.uid : 'local_user';
    const editorName = user ? userDisplayName : input.director || 'Director';
    const boardId = generateSafeId(user ? 'board' : 'local');
    const firstFrame = createBlankFrame(boardId, 0, ownerId, editorName);
    const newBoard: Storyboard = {
      id: boardId,
      title: input.title,
      description: input.description,
      director: input.director || editorName,
      aspectRatio: input.aspectRatio,
      ownerId,
      memberIds: [ownerId],
      shareCode: '',
      lastJoinCode: '',
      frameCount: 1,
      status: 'active',
      source: user ? 'cloud' : 'local',
      createdAtMs: now,
      updatedAtMs: now,
    };

    if (user) {
      setCloudBoards((prev) => [newBoard, ...prev]);
      setCloudFramesByBoard((prev) => ({ ...prev, [boardId]: [firstFrame] }));
      fetchedBoardIdsRef.current.add(boardId);
      setActiveScriptId(null);
      setActiveBoardId(boardId);
      setActiveFrameId(firstFrame.id);
      try {
        await createCloudBoard(user.uid, editorName, newBoard, [firstFrame]);
        showToast('Created storyboard.');
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
      return;
    }

    setLocalData((prev) => ({
      ...prev,
      boards: [newBoard, ...prev.boards],
      framesByBoard: {
        ...prev.framesByBoard,
        [boardId]: [firstFrame],
      },
    }));
    setActiveScriptId(null);
    setActiveBoardId(boardId);
    setActiveFrameId(firstFrame.id);
    showToast('Created storyboard.');
  };

  const handleCreateScript = async (input: {
    title: string;
    author: string;
    logline: string;
    draftLabel: string;
    linkedBoardId: string;
  }) => {
    const initialElements = [
      createScreenplayElement('scene_heading', 'INT. '),
      createScreenplayElement('action', ''),
    ];

    const now = Date.now();
    const ownerId = user ? user.uid : 'local_user';
    const scriptId = generateSafeId(user ? 'script' : 'local_script');
    const newScript: Screenplay = {
      id: scriptId,
      title: input.title,
      author: input.author || userDisplayName,
      logline: input.logline,
      draftLabel: input.draftLabel || 'First Draft',
      contact: '',
      linkedBoardId: input.linkedBoardId || '',
      ownerId,
      memberIds: [ownerId],
      elements: initialElements,
      sceneCount: 1,
      pageCount: 1,
      status: 'active',
      source: user ? 'cloud' : 'local',
      createdAtMs: now,
      updatedAtMs: now,
    };

    if (user) {
      setCloudScripts((prev) => [newScript, ...prev]);
      setActiveBoardId(null);
      setActiveScriptId(scriptId);
      try {
        await createCloudScript(user.uid, newScript);
        showToast('Created screenplay.');
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
      return;
    }

    setLocalData((prev) => ({
      ...prev,
      scripts: [newScript, ...prev.scripts],
    }));
    setActiveBoardId(null);
    setActiveScriptId(scriptId);
    showToast('Created screenplay.');
  };

  const handleDeleteBoard = async (board: Storyboard) => {
    if (user && board.source === 'cloud') {
      pendingBoardPatchesRef.current.delete(board.id);
      const timer = pendingBoardTimersRef.current.get(board.id);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        pendingBoardTimersRef.current.delete(board.id);
      }

      setCloudBoards((prev) => prev.filter((b) => b.id !== board.id));
      setCloudFramesByBoard((prev) => {
        const next = { ...prev };
        delete next[board.id];
        return next;
      });
      if (activeBoardId === board.id) {
        setActiveBoardId(null);
        setActiveFrameId(null);
      }
      try {
        await deleteCloudBoard(board.id);
        showToast(`Deleted "${board.title}".`);
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
      return;
    }

    setLocalData((prev) => {
      const nextFrames = { ...prev.framesByBoard };
      delete nextFrames[board.id];
      return {
        ...prev,
        boards: prev.boards.filter((b) => b.id !== board.id),
        framesByBoard: nextFrames,
      };
    });
    if (activeBoardId === board.id) {
      setActiveBoardId(null);
      setActiveFrameId(null);
    }
    showToast(`Deleted "${board.title}".`);
  };

  const handleDeleteScript = async (script: Screenplay) => {
    if (user && script.source === 'cloud') {
      pendingScriptPatchesRef.current.delete(script.id);
      const timer = pendingScriptTimersRef.current.get(script.id);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        pendingScriptTimersRef.current.delete(script.id);
      }

      setCloudScripts((prev) => prev.filter((s) => s.id !== script.id));
      if (activeScriptId === script.id) {
        setActiveScriptId(null);
      }
      try {
        await deleteCloudScript(script.id);
        showToast(`Deleted "${script.title}".`);
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
      return;
    }

    setLocalData((prev) => ({
      ...prev,
      scripts: prev.scripts.filter((s) => s.id !== script.id),
    }));
    if (activeScriptId === script.id) {
      setActiveScriptId(null);
    }
    showToast(`Deleted "${script.title}".`);
  };

  const handleDuplicateScript = useCallback(
    async (script: Screenplay) => {
      const now = Date.now();
      const ownerId = user ? user.uid : 'local_user';
      const copyId = generateSafeId(user ? 'script' : 'local_script');
      const copiedElements = script.elements.map((el) => ({
        ...el,
        id: generateSafeId('el'),
      }));
      const copy: Screenplay = {
        ...script,
        id: copyId,
        ownerId,
        memberIds: [ownerId],
        title: `${script.title} (Copy)`.slice(0, 120),
        draftLabel: script.draftLabel ? `${script.draftLabel} Copy`.slice(0, 40) : 'Draft 2',
        elements: copiedElements,
        status: 'active',
        source: user ? 'cloud' : 'local',
        createdAtMs: now,
        updatedAtMs: now,
      };

      if (user) {
        setCloudScripts((prev) => [copy, ...prev]);
        try {
          await createCloudScript(user.uid, copy);
          showToast(`Duplicated "${script.title}".`);
        } catch (err) {
          showToast(getFriendlySyncError(err));
        }
        return;
      }

      setLocalData((prev) => ({
        ...prev,
        scripts: [copy, ...prev.scripts],
      }));
      showToast(`Duplicated "${script.title}".`);
    },
    [user, showToast]
  );

  const handleTriggerImportScript = useCallback(() => {
    importScriptInputRef.current?.click();
  }, []);

  const handleImportScriptFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      try {
        const text = await file.text();
        const parsed = parseImportedScreenplayFile(file.name, text);
        const now = Date.now();
        const ownerId = user ? user.uid : 'local_user';
        const scriptId = generateSafeId(user ? 'script' : 'local_script');
        const importedScript: Screenplay = {
          id: scriptId,
          title: parsed.title,
          author: parsed.author || userDisplayName,
          logline: parsed.logline,
          draftLabel: parsed.draftLabel,
          contact: parsed.contact,
          linkedBoardId: '',
          ownerId,
          memberIds: [ownerId],
          elements: parsed.elements,
          sceneCount: extractScreenplayScenes(parsed.elements).length,
          pageCount: estimateScreenplayPages(parsed.elements),
          status: 'active',
          source: user ? 'cloud' : 'local',
          createdAtMs: now,
          updatedAtMs: now,
        };

        if (user) {
          setCloudScripts((prev) => [importedScript, ...prev]);
          setActiveBoardId(null);
          setActiveFrameId(null);
          setActiveScriptId(scriptId);
          await createCloudScript(user.uid, importedScript);
          showToast(`Imported "${importedScript.title}" (${importedScript.sceneCount} scenes).`);
          return;
        }

        setLocalData((prev) => ({
          ...prev,
          scripts: [importedScript, ...prev.scripts],
        }));
        setActiveBoardId(null);
        setActiveFrameId(null);
        setActiveScriptId(scriptId);
        showToast(`Imported "${importedScript.title}" (${importedScript.sceneCount} scenes).`);
      } catch (err) {
        console.error('Import script failed:', err);
        showToast('Could not import file. Use .fdx, .fountain, or .txt.');
      }
    },
    [user, userDisplayName, showToast]
  );

  const handleUpdateBoard = useCallback(
    (patch: BoardPatch) => {
      if (!activeBoard) return;
      const now = Date.now();

      if (user && activeBoard.source === 'cloud') {
        setCloudBoards((prev) =>
          prev.map((b) => (b.id === activeBoard.id ? { ...b, ...patch, updatedAtMs: now } : b))
        );

        const existingPatch = pendingBoardPatchesRef.current.get(activeBoard.id) || {};
        pendingBoardPatchesRef.current.set(activeBoard.id, { ...existingPatch, ...patch });

        const existingTimer = pendingBoardTimersRef.current.get(activeBoard.id);
        if (existingTimer !== undefined) window.clearTimeout(existingTimer);
        const timer = window.setTimeout(() => {
          void flushBoardWrite(activeBoard.id);
        }, SYNC_DEBOUNCE_MS);
        pendingBoardTimersRef.current.set(activeBoard.id, timer);
        return;
      }

      setLocalData((prev) => ({
        ...prev,
        boards: prev.boards.map((b) =>
          b.id === activeBoard.id ? { ...b, ...patch, updatedAtMs: now } : b
        ),
      }));
    },
    [activeBoard, user, flushBoardWrite]
  );

  const handleUpdateScript = useCallback(
    (patch: ScriptPatch) => {
      if (!activeScript) return;
      const computedMetrics: Partial<Screenplay> = { ...patch };
      if (patch.elements) {
        computedMetrics.sceneCount = extractScreenplayScenes(patch.elements).length;
        computedMetrics.pageCount = estimateScreenplayPages(patch.elements);
      }

      const now = Date.now();

      if (user && activeScript.source === 'cloud') {
        setCloudScripts((prev) =>
          prev.map((s) =>
            s.id === activeScript.id ? { ...s, ...computedMetrics, updatedAtMs: now } : s
          )
        );

        const existingPatch = pendingScriptPatchesRef.current.get(activeScript.id) || {};
        pendingScriptPatchesRef.current.set(activeScript.id, { ...existingPatch, ...patch });

        const existingTimer = pendingScriptTimersRef.current.get(activeScript.id);
        if (existingTimer !== undefined) window.clearTimeout(existingTimer);
        const timer = window.setTimeout(() => {
          void flushScriptWrite(activeScript.id);
        }, SYNC_DEBOUNCE_MS);
        pendingScriptTimersRef.current.set(activeScript.id, timer);
        return;
      }

      setLocalData((prev) => ({
        ...prev,
        scripts: prev.scripts.map((s) =>
          s.id === activeScript.id ? { ...s, ...computedMetrics, updatedAtMs: now } : s
        ),
      }));
    },
    [activeScript, user, flushScriptWrite]
  );

  const handleLinkFrameToScene = useCallback(
    async (
      boardId: string,
      frameId: string,
      link: { scriptId: string; sceneId: string; sceneHeading: string } | null
    ) => {
      const board = allBoards.find((b) => b.id === boardId);
      if (!board) return;

      const patch: FramePatch = link
        ? {
            linkedScriptId: link.scriptId,
            linkedSceneId: link.sceneId,
            linkedSceneHeading: link.sceneHeading,
          }
        : {
            linkedScriptId: '',
            linkedSceneId: '',
            linkedSceneHeading: '',
          };

      const now = Date.now();

      if (user && board.source === 'cloud') {
        setCloudFramesByBoard((prev) => ({
          ...prev,
          [boardId]: (prev[boardId] || []).map((f) =>
            f.id === frameId ? { ...f, ...patch, updatedAtMs: now } : f
          ),
        }));
        try {
          await updateCloudFrame(user.uid, userDisplayName, boardId, frameId, patch);
          showToast(link ? 'Linked shot to screenplay scene.' : 'Unlinked shot from scene.');
        } catch (err) {
          showToast(getFriendlySyncError(err));
        }
        return;
      }

      setLocalData((prev) => ({
        ...prev,
        boards: prev.boards.map((b) => (b.id === boardId ? { ...b, updatedAtMs: now } : b)),
        framesByBoard: {
          ...prev.framesByBoard,
          [boardId]: (prev.framesByBoard[boardId] || []).map((f) =>
            f.id === frameId ? { ...f, ...patch, updatedAtMs: now } : f
          ),
        },
      }));

      showToast(link ? 'Linked shot to screenplay scene.' : 'Unlinked shot from scene.');
    },
    [allBoards, user, userDisplayName, showToast]
  );

  const handleCreateShotFromScene = useCallback(
    async (script: Screenplay, sceneId: string, targetBoardId?: string) => {
      const content = getSceneContentForShot(script.elements, sceneId);
      if (!content) return;

      const board = targetBoardId
        ? allBoards.find((b) => b.id === targetBoardId) || null
        : allBoards.find((b) => b.id === script.linkedBoardId) || allBoards[0] || null;

      if (!board) {
        const now = Date.now();
        const ownerId = user ? user.uid : 'local_user';
        const editorName = user ? userDisplayName : script.author || 'Director';
        const newBoardId = generateSafeId(user ? 'board' : 'local');
        const boardTitle = `${script.title} — Storyboard`.slice(0, 120);
        const shot = createBlankFrame(newBoardId, 0, ownerId, editorName);
        shot.title = content.heading.slice(0, 120);
        shot.actionDescription = content.action;
        shot.dialogue = content.dialogue;
        shot.linkedScriptId = script.id;
        shot.linkedSceneId = sceneId;
        shot.linkedSceneHeading = content.heading;

        const createdBoard: Storyboard = {
          id: newBoardId,
          title: boardTitle,
          description: script.logline || `Storyboard for ${script.title}`,
          director: script.author || editorName,
          aspectRatio: '16:9',
          ownerId,
          memberIds: [ownerId],
          shareCode: '',
          lastJoinCode: '',
          frameCount: 1,
          status: 'active',
          linkedScriptId: script.id,
          source: user ? 'cloud' : 'local',
          createdAtMs: now,
          updatedAtMs: now,
        };

        if (user) {
          setCloudBoards((prev) => [createdBoard, ...prev]);
          setCloudFramesByBoard((prev) => ({ ...prev, [newBoardId]: [shot] }));
          setCloudScripts((prev) =>
            prev.map((s) =>
              s.id === script.id ? { ...s, linkedBoardId: newBoardId, updatedAtMs: now } : s
            )
          );
          fetchedBoardIdsRef.current.add(newBoardId);
          setActiveScriptId(null);
          setActiveBoardId(newBoardId);
          setActiveFrameId(shot.id);
          try {
            await createCloudBoard(user.uid, editorName, createdBoard, [shot]);
            await updateCloudScript(script.id, { linkedBoardId: newBoardId });
            showToast(`Created storyboard & shot for ${content.heading}`);
          } catch (err) {
            showToast(getFriendlySyncError(err));
          }
          return;
        }

        setLocalData((prev) => ({
          boards: [createdBoard, ...prev.boards],
          framesByBoard: { ...prev.framesByBoard, [newBoardId]: [shot] },
          scripts: prev.scripts.map((s) =>
            s.id === script.id ? { ...s, linkedBoardId: newBoardId, updatedAtMs: now } : s
          ),
        }));
        setActiveScriptId(null);
        setActiveBoardId(newBoardId);
        setActiveFrameId(shot.id);
        showToast(`Created storyboard & shot for ${content.heading}`);
        return;
      }

      if (board.status === 'completed') {
        showToast('Linked storyboard is locked.');
        return;
      }

      const existingFrames = framesByBoard[board.id] || [];
      const nextOrder = existingFrames.length;

      const now = Date.now();
      const ownerId = user ? user.uid : 'local_user';
      const editorName = user ? userDisplayName : board.director || 'Director';
      const newShot = createBlankFrame(board.id, nextOrder, ownerId, editorName);
      newShot.title = content.heading.slice(0, 120);
      newShot.actionDescription = content.action;
      newShot.dialogue = content.dialogue;
      newShot.linkedScriptId = script.id;
      newShot.linkedSceneId = sceneId;
      newShot.linkedSceneHeading = content.heading;

      if (user && board.source === 'cloud') {
        const updatedList = [...existingFrames, newShot];
        setCloudFramesByBoard((prev) => ({ ...prev, [board.id]: updatedList }));
        setCloudBoards((prev) =>
          prev.map((b) =>
            b.id === board.id
              ? {
                  ...b,
                  frameCount: updatedList.length,
                  linkedScriptId: b.linkedScriptId || script.id,
                  updatedAtMs: now,
                }
              : b
          )
        );
        if (!script.linkedBoardId) {
          setCloudScripts((prev) =>
            prev.map((s) =>
              s.id === script.id ? { ...s, linkedBoardId: board.id, updatedAtMs: now } : s
            )
          );
        }
        setActiveScriptId(null);
        setActiveBoardId(board.id);
        setActiveFrameId(newShot.id);
        try {
          await createCloudFrame(
            user.uid,
            editorName,
            board.id,
            newShot,
            updatedList.length,
            board.linkedScriptId || script.id
          );
          if (!script.linkedBoardId) {
            await updateCloudScript(script.id, { linkedBoardId: board.id });
          }
          showToast(`Added shot in "${board.title}"`);
        } catch (err) {
          showToast(getFriendlySyncError(err));
        }
        return;
      }

      setLocalData((prev) => {
        const prevList = prev.framesByBoard[board.id] || [];
        const updatedList = [...prevList, newShot];
        return {
          boards: prev.boards.map((b) =>
            b.id === board.id
              ? {
                  ...b,
                  frameCount: updatedList.length,
                  linkedScriptId: b.linkedScriptId || script.id,
                  updatedAtMs: now,
                }
              : b
          ),
          framesByBoard: {
            ...prev.framesByBoard,
            [board.id]: updatedList,
          },
          scripts: prev.scripts.map((s) =>
            s.id === script.id && !s.linkedBoardId
              ? { ...s, linkedBoardId: board.id, updatedAtMs: now }
              : s
          ),
        };
      });
      setActiveScriptId(null);
      setActiveBoardId(board.id);
      setActiveFrameId(newShot.id);
      showToast(`Added shot in "${board.title}"`);
    },
    [allBoards, framesByBoard, user, userDisplayName, showToast]
  );

  const handleAddFrame = async () => {
    if (!activeBoard || activeBoard.status === 'completed') return;
    const nextOrder = activeFrames.length;
    const ownerId = user ? user.uid : 'local_user';
    const editorName = user ? userDisplayName : activeBoard.director || 'Director';
    const newFrame = createBlankFrame(activeBoard.id, nextOrder, ownerId, editorName);

    if (user && activeBoard.source === 'cloud') {
      const updated = [...activeFrames, newFrame];
      setCloudFramesByBoard((prev) => ({ ...prev, [activeBoard.id]: updated }));
      setCloudBoards((prev) =>
        prev.map((b) =>
          b.id === activeBoard.id
            ? { ...b, frameCount: updated.length, updatedAtMs: Date.now() }
            : b
        )
      );
      setActiveFrameId(newFrame.id);
      try {
        await createCloudFrame(user.uid, editorName, activeBoard.id, newFrame, updated.length);
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
      return;
    }

    setLocalData((prev) => {
      const existing = prev.framesByBoard[activeBoard.id] || [];
      const updated = [...existing, newFrame];
      return {
        ...prev,
        boards: prev.boards.map((b) =>
          b.id === activeBoard.id
            ? { ...b, frameCount: updated.length, updatedAtMs: Date.now() }
            : b
        ),
        framesByBoard: {
          ...prev.framesByBoard,
          [activeBoard.id]: updated,
        },
      };
    });
    setActiveFrameId(newFrame.id);
  };

  const handleDuplicateFrame = async (frame: StoryboardFrame) => {
    if (!activeBoard || activeBoard.status === 'completed') return;
    const nextOrder = activeFrames.length;
    const now = Date.now();
    const ownerId = user ? user.uid : 'local_user';
    const editorName = user ? userDisplayName : activeBoard.director || 'Director';
    const copy: StoryboardFrame = {
      ...frame,
      id: generateSafeId('frame'),
      order: nextOrder,
      title: `${frame.title} (Copy)`.slice(0, 120),
      strokes: sanitizeStrokes(frame.strokes),
      authorId: ownerId,
      lastEditedBy: ownerId,
      lastEditedByName: editorName,
      createdAtMs: now,
      updatedAtMs: now,
    };

    if (user && activeBoard.source === 'cloud') {
      const updated = [...activeFrames, copy];
      setCloudFramesByBoard((prev) => ({ ...prev, [activeBoard.id]: updated }));
      setCloudBoards((prev) =>
        prev.map((b) =>
          b.id === activeBoard.id ? { ...b, frameCount: updated.length, updatedAtMs: now } : b
        )
      );
      setActiveFrameId(copy.id);
      try {
        await createCloudFrame(user.uid, editorName, activeBoard.id, copy, updated.length);
        showToast('Duplicated shot.');
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
      return;
    }

    setLocalData((prev) => {
      const existing = prev.framesByBoard[activeBoard.id] || [];
      const updated = [...existing, copy];
      return {
        ...prev,
        boards: prev.boards.map((b) =>
          b.id === activeBoard.id ? { ...b, frameCount: updated.length, updatedAtMs: now } : b
        ),
        framesByBoard: {
          ...prev.framesByBoard,
          [activeBoard.id]: updated,
        },
      };
    });
    setActiveFrameId(copy.id);
    showToast('Duplicated shot.');
  };

  const handleDeleteFrame = async (frameId: string) => {
    if (!activeBoard || activeBoard.status === 'completed' || activeFrames.length <= 1) return;
    const remaining = activeFrames
      .filter((f) => f.id !== frameId)
      .map((f, idx) => ({ ...f, order: idx }));

    if (user && activeBoard.source === 'cloud') {
      const key = `${activeBoard.id}::${frameId}`;
      pendingFramePatchesRef.current.delete(key);
      const timer = pendingFrameTimersRef.current.get(key);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        pendingFrameTimersRef.current.delete(key);
      }

      setCloudFramesByBoard((prev) => ({ ...prev, [activeBoard.id]: remaining }));
      setCloudBoards((prev) =>
        prev.map((b) =>
          b.id === activeBoard.id
            ? { ...b, frameCount: remaining.length, updatedAtMs: Date.now() }
            : b
        )
      );
      if (activeFrameId === frameId) {
        setActiveFrameId(remaining[0]?.id ?? null);
      }
      try {
        await deleteCloudFrame(user.uid, userDisplayName, activeBoard.id, frameId, remaining);
        showToast('Shot removed.');
      } catch (err) {
        showToast(getFriendlySyncError(err));
      }
      return;
    }

    setLocalData((prev) => ({
      ...prev,
      boards: prev.boards.map((b) =>
        b.id === activeBoard.id
          ? { ...b, frameCount: remaining.length, updatedAtMs: Date.now() }
          : b
      ),
      framesByBoard: {
        ...prev.framesByBoard,
        [activeBoard.id]: remaining,
      },
    }));

    if (activeFrameId === frameId) {
      setActiveFrameId(remaining[0]?.id ?? null);
    }
    showToast('Shot removed.');
  };

  const applyFrameReorder = useCallback(
    (normalized: StoryboardFrame[]) => {
      if (!activeBoard) return;
      if (user && activeBoard.source === 'cloud') {
        setCloudFramesByBoard((prev) => ({ ...prev, [activeBoard.id]: normalized }));
        setCloudBoards((prev) =>
          prev.map((b) => (b.id === activeBoard.id ? { ...b, updatedAtMs: Date.now() } : b))
        );
        void reorderCloudFrames(user.uid, userDisplayName, activeBoard.id, normalized).catch(
          (err) => {
            showToast(getFriendlySyncError(err));
          }
        );
        return;
      }

      setLocalData((prev) => ({
        ...prev,
        boards: prev.boards.map((b) =>
          b.id === activeBoard.id ? { ...b, updatedAtMs: Date.now() } : b
        ),
        framesByBoard: {
          ...prev.framesByBoard,
          [activeBoard.id]: normalized,
        },
      }));
    },
    [activeBoard, user, userDisplayName, showToast]
  );

  const handleReorderFrame = async (frameId: string, direction: 'left' | 'right') => {
    if (!activeBoard || activeBoard.status === 'completed') return;
    const idx = activeFrames.findIndex((f) => f.id === frameId);
    if (idx < 0) return;
    const targetIdx = direction === 'left' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= activeFrames.length) return;

    const reordered = [...activeFrames];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);
    const normalized = reordered.map((f, i) => ({ ...f, order: i }));
    applyFrameReorder(normalized);
  };

  const handleMoveFrame = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (!activeBoard || activeBoard.status === 'completed') return;
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= activeFrames.length ||
        toIndex >= activeFrames.length
      ) {
        return;
      }

      const reordered = [...activeFrames];
      const [moved] = reordered.splice(fromIndex, 1);
      reordered.splice(toIndex, 0, moved);
      const normalized = reordered.map((f, i) => ({ ...f, order: i }));
      applyFrameReorder(normalized);
    },
    [activeBoard, activeFrames, applyFrameReorder]
  );

  const handleUpdateFrame = useCallback(
    (frameId: string, patch: FramePatch) => {
      if (!activeBoard || activeBoard.status === 'completed') return;

      const now = Date.now();

      if (user && activeBoard.source === 'cloud') {
        setCloudFramesByBoard((prev) => {
          const list = prev[activeBoard.id] || [];
          return {
            ...prev,
            [activeBoard.id]: list.map((f) =>
              f.id === frameId ? { ...f, ...patch, updatedAtMs: now } : f
            ),
          };
        });
        setCloudBoards((prev) =>
          prev.map((b) => (b.id === activeBoard.id ? { ...b, updatedAtMs: now } : b))
        );

        const key = `${activeBoard.id}::${frameId}`;
        const existing = pendingFramePatchesRef.current.get(key);
        pendingFramePatchesRef.current.set(key, {
          boardId: activeBoard.id,
          frameId,
          patch: { ...(existing?.patch || {}), ...patch },
        });

        const existingTimer = pendingFrameTimersRef.current.get(key);
        if (existingTimer !== undefined) window.clearTimeout(existingTimer);
        const timer = window.setTimeout(() => {
          void flushFrameWrite(key);
        }, SYNC_DEBOUNCE_MS);
        pendingFrameTimersRef.current.set(key, timer);
        return;
      }

      setLocalData((prev) => {
        const list = prev.framesByBoard[activeBoard.id] || [];
        return {
          ...prev,
          boards: prev.boards.map((b) =>
            b.id === activeBoard.id ? { ...b, updatedAtMs: now } : b
          ),
          framesByBoard: {
            ...prev.framesByBoard,
            [activeBoard.id]: list.map((f) =>
              f.id === frameId ? { ...f, ...patch, updatedAtMs: now } : f
            ),
          },
        };
      });
    },
    [activeBoard, user, flushFrameWrite]
  );

  const handleSelectFrame = (frameId: string) => {
    void flushAllPendingWrites();
    setActiveFrameId(frameId);
  };

  // Library (+) Speed-Dial actions (fullscreen editors have docked bottom action bars)
  const speedDialActions: SpeedDialAction[] = useMemo(
    () => [
      {
        id: 'import-script',
        label: 'Import .FDX / .Fountain',
        icon: Upload,
        onClick: handleTriggerImportScript,
      },
      {
        id: 'new-board',
        label: 'New Storyboard',
        icon: Clapperboard,
        onClick: () => setShowCreateBoardModal(true),
      },
      {
        id: 'new-script',
        label: 'New Screenplay',
        icon: FileText,
        primary: true,
        onClick: () => setShowCreateScriptModal(true),
      },
    ],
    [handleTriggerImportScript]
  );

  const isFullscreenEditor = Boolean(activeScript || activeBoard);
  const firstName = user?.displayName?.split(' ')[0] || user?.email?.split('@')[0] || 'Account';
  const userInitial = firstName.charAt(0).toUpperCase();

  return (
    <div className="min-h-screen flex flex-col bg-[var(--md-surface)] text-[var(--md-on-surface)]">
      {/* Ultra-Clean Top Bar (hidden when Screenplay or Storyboard opens in fullscreen) */}
      {!isFullscreenEditor && (
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-[var(--md-surface)]/92 backdrop-blur-md">
          <div className="max-w-[1400px] h-full mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
            <button
              type="button"
              title="Scriptio: Screenplay & Storyboard"
              onClick={goHome}
              className="font-brand font-medium text-xl sm:text-2xl lg:text-[28px] leading-none tracking-tight text-[var(--md-on-surface)] whitespace-nowrap shrink-0 hover:text-[var(--md-primary)] transition-colors"
            >
              Scriptio
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {authReady &&
                (user ? (
                  <button
                    type="button"
                    onClick={() => setShowSettingsModal(true)}
                    aria-label="Account and cloud sync"
                    title={user.email || user.displayName || 'Account'}
                    className="min-h-[40px] pl-1.5 pr-2.5 sm:pr-3.5 py-1.5 rounded-full bg-[var(--md-surface-container)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center gap-2 hover:bg-[var(--md-surface-container-high)] transition-colors whitespace-nowrap shrink-0"
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <span className="w-7 h-7 rounded-full bg-[var(--md-primary-container)] text-[var(--md-on-primary-container)] flex items-center justify-center text-xs font-bold shrink-0">
                        {userInitial}
                      </span>
                    )}
                    <span className="hidden sm:inline max-w-[110px] truncate">{firstName}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleSignIn()}
                    aria-label="Sign in with Google to sync across devices"
                    className="min-h-[40px] px-3 sm:px-3.5 py-2 rounded-full bg-[var(--md-surface-container)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center justify-center gap-2 hover:bg-[var(--md-surface-container-high)] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <Cloud className="w-4 h-4 text-[var(--md-primary)]" />
                    <span>{authBusy ? 'Signing in...' : 'Sign in'}</span>
                  </button>
                ))}

              <button
                type="button"
                onClick={() => setInfoModalSection('how-it-works')}
                aria-label="Hjälp – Så funkar det"
                title="Så funkar det"
                className="min-h-[40px] min-w-[40px] rounded-full bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] inline-flex items-center justify-center transition-colors shrink-0"
              >
                <HelpCircle className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="min-h-[40px] min-w-[40px] rounded-full bg-[var(--md-surface-container)] text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)] hover:bg-[var(--md-surface-container-high)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] inline-flex items-center justify-center transition-colors shrink-0"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[var(--md-primary)]" />
                ) : (
                  <Moon className="w-4 h-4 text-[var(--md-secondary)]" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                aria-label="Open settings"
                className="min-h-[40px] min-w-[40px] px-2.5 sm:px-3.5 py-2 rounded-full bg-[var(--md-surface-container)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center justify-center gap-2 hover:bg-[var(--md-surface-container-high)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] transition-colors whitespace-nowrap shrink-0"
              >
                <Settings className="w-4 h-4 text-[var(--md-on-surface-variant)]" />
                <span className="hidden sm:inline">Settings</span>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Main Clean Full-Bleed Workspace Canvas */}
      <main className="flex-1">
        {activeScript ? (
          <ScreenplayWorkspace
            script={activeScript}
            boards={allBoards}
            framesByBoard={framesByBoard}
            focusSceneId={focusSceneId}
            onClearFocusScene={() => setFocusSceneId(null)}
            onBackToLibrary={goHome}
            onOpenHelp={() => setInfoModalSection('how-it-works')}
            onOpenSettings={() => setShowSettingsModal(true)}
            onOpenExport={() => setShowScriptExportModal(true)}
            onUpdateScript={handleUpdateScript}
            onOpenBoardFrame={handleOpenBoardFrame}
            onCreateShotFromScene={handleCreateShotFromScene}
            onLinkFrameToScene={handleLinkFrameToScene}
          />
        ) : activeBoard ? (
          <StudioWorkspace
            board={activeBoard}
            frames={activeFrames}
            screenplays={allScripts}
            activeFrameId={activeFrameId}
            onBackToLibrary={goHome}
            onOpenHelp={() => setInfoModalSection('how-it-works')}
            onOpenSettings={() => setShowSettingsModal(true)}
            onOpenExport={() => setShowBoardExportModal(true)}
            onOpenScriptScene={handleOpenScriptScene}
            onUpdateBoard={handleUpdateBoard}
            onSelectFrame={handleSelectFrame}
            onAddFrame={handleAddFrame}
            onDuplicateFrame={handleDuplicateFrame}
            onDeleteFrame={handleDeleteFrame}
            onReorderFrame={handleReorderFrame}
            onMoveFrame={handleMoveFrame}
            onUpdateFrame={handleUpdateFrame}
          />
        ) : (
          <BoardLibrary
            boards={allBoards}
            scripts={allScripts}
            filter={libraryFilter}
            onResetFilter={() => setLibraryFilter('all')}
            previewFrames={previewFrames}
            linkedShotCountByScript={linkedShotCountByScript}
            onOpenBoard={(board) => handleOpenBoard(board)}
            onOpenScript={(script) => handleOpenScript(script)}
            onOpenCreateBoardModal={() => setShowCreateBoardModal(true)}
            onOpenCreateScriptModal={() => setShowCreateScriptModal(true)}
            onDuplicateScript={(script) => void handleDuplicateScript(script)}
            onDeleteBoard={handleDeleteBoard}
            onDeleteScript={handleDeleteScript}
          />
        )}
      </main>

      {/* Discreet Swedish Transparency & Legal Footer */}
      {!isFullscreenEditor && (
        <footer
          aria-label="Användarinformation och juridisk information"
          className="border-t border-[var(--md-outline-variant)]/50 bg-[var(--md-surface)] pt-6 pb-24 sm:pb-24 px-4 sm:px-6 lg:px-8"
        >
          <div className="max-w-[1400px] mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[var(--md-on-surface-variant)]">
            <nav
              aria-label="Informationslänkar"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5"
            >
              <button
                type="button"
                onClick={() => setInfoModalSection('how-it-works')}
                className="hover:text-[var(--md-on-surface)] hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] rounded px-0.5 py-0.5 transition-colors whitespace-nowrap"
              >
                Så funkar det
              </button>
              <span aria-hidden="true" className="opacity-45">
                ·
              </span>
              <button
                type="button"
                onClick={() => setInfoModalSection('privacy')}
                className="hover:text-[var(--md-on-surface)] hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] rounded px-0.5 py-0.5 transition-colors whitespace-nowrap"
              >
                Integritetspolicy
              </button>
              <span aria-hidden="true" className="opacity-45">
                ·
              </span>
              <button
                type="button"
                onClick={() => setInfoModalSection('terms')}
                className="hover:text-[var(--md-on-surface)] hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] rounded px-0.5 py-0.5 transition-colors whitespace-nowrap"
              >
                Användarvillkor
              </button>
              <span aria-hidden="true" className="opacity-45">
                ·
              </span>
              <button
                type="button"
                onClick={() => setInfoModalSection('contact')}
                className="hover:text-[var(--md-on-surface)] hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--md-primary)] rounded px-0.5 py-0.5 transition-colors whitespace-nowrap"
              >
                Kontakt &amp; Feedback
              </button>
            </nav>

            <p className="text-[11px] text-[var(--md-on-surface-variant)]/85">
              Innehållet genereras av AI och kan innehålla fel.
            </p>
          </div>
        </footer>
      )}

      {/* Hidden file input for importing Final Draft (.fdx), Fountain (.fountain), or plain-text scripts */}
      <input
        ref={importScriptInputRef}
        type="file"
        accept=".fdx,.fountain,.txt,application/xml,text/plain"
        onChange={(e) => void handleImportScriptFile(e)}
        className="hidden"
        aria-hidden="true"
      />

      {/* Floating Screenplay / Storyboard Filter Pill to the left of (+) */}
      {!isFullscreenEditor && (allBoards.length > 0 || allScripts.length > 0) && (
        <div
          role="group"
          aria-label="Filter projects"
          className="fixed right-[86px] bottom-6 sm:right-[96px] sm:bottom-7 z-30 h-14 p-1.5 rounded-2xl bg-[var(--md-surface-container-low)]/95 backdrop-blur-md shadow-lg inline-flex items-center gap-1"
        >
          <button
            type="button"
            aria-pressed={libraryFilter === 'scripts'}
            onClick={() =>
              setLibraryFilter((curr) => (curr === 'scripts' ? 'all' : 'scripts'))
            }
            className={`h-full px-3 sm:px-3.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              libraryFilter === 'scripts'
                ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>Screenplay</span>
          </button>
          <button
            type="button"
            aria-pressed={libraryFilter === 'boards'}
            onClick={() =>
              setLibraryFilter((curr) => (curr === 'boards' ? 'all' : 'boards'))
            }
            className={`h-full px-3 sm:px-3.5 rounded-xl inline-flex items-center gap-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
              libraryFilter === 'boards'
                ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                : 'text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)]'
            }`}
          >
            <Clapperboard className="w-4 h-4 shrink-0" />
            <span>Storyboard</span>
          </button>
        </div>
      )}

      {/* Library (+) Material Design 3 Speed-Dial */}
      {!isFullscreenEditor && (
        <FabSpeedDial
          isOpen={fabMenuOpen}
          onToggle={() => setFabMenuOpen((prev) => !prev)}
          onClose={() => setFabMenuOpen(false)}
          actions={speedDialActions}
        />
      )}

      {/* Material 3 Inverse Surface Snackbar */}
      {toast && (
        <div
          role="status"
          className={`fixed left-4 sm:left-6 z-50 px-4 py-3 rounded-xl bg-[var(--md-on-surface)] text-[var(--md-surface)] text-xs font-bold shadow-xl ${
            isFullscreenEditor ? 'bottom-16' : 'bottom-6'
          }`}
        >
          {toast}
        </div>
      )}

      {/* Modals & Sheets */}
      <SettingsModal
        isOpen={showSettingsModal}
        user={user}
        authBusy={authBusy}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        theme={theme}
        themePreference={preference}
        onChangeThemePreference={setPreference}
        materialSeed={seed}
        onChangeMaterialSeed={setSeed}
        onClose={() => setShowSettingsModal(false)}
      />

      <CreateBoardModal
        isOpen={showCreateBoardModal}
        defaultDirector={user ? userDisplayName : 'Director'}
        onClose={() => setShowCreateBoardModal(false)}
        onCreate={handleCreateBoard}
      />

      <CreateScriptModal
        isOpen={showCreateScriptModal}
        defaultAuthor={user ? userDisplayName : 'Writer'}
        boards={allBoards}
        initialLinkedBoardId={activeBoard?.id || ''}
        onClose={() => setShowCreateScriptModal(false)}
        onCreate={handleCreateScript}
      />

      <PdfExportModal
        isOpen={showBoardExportModal}
        board={activeBoard}
        frames={activeFrames}
        onClose={() => setShowBoardExportModal(false)}
      />

      {activeScript && (
        <ScriptPdfExportModal
          isOpen={showScriptExportModal}
          script={activeScript}
          linkedShotsByScene={activeScriptLinkedShotsByScene}
          onClose={() => setShowScriptExportModal(false)}
        />
      )}

      <InfoModal
        isOpen={infoModalSection !== null}
        section={infoModalSection || 'how-it-works'}
        onChangeSection={(nextSection) => setInfoModalSection(nextSection)}
        onClose={() => setInfoModalSection(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudioApp />
    </ErrorBoundary>
  );
}
