import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import type { LocalStudioData } from './localStore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  estimateScreenplayPages,
  extractScreenplayScenes,
  sanitizeScreenplayElements,
  SCREENPLAY_LIMITS,
  type Screenplay,
} from '../types/screenplay';
import {
  ASPECT_RATIOS,
  BLUEPRINT_LIMITS,
  CAMERA_ANGLES,
  CAMERA_MOVEMENTS,
  clampString,
  COLLABORATOR_COLORS,
  generateSafeId,
  sanitizeDuration,
  sanitizeHexColor,
  sanitizeStrokes,
  SHOT_SIZES,
  type AspectRatio,
  type CameraAngle,
  type CameraMovement,
  type ShotSize,
  type Storyboard,
  type StoryboardFrame,
} from '../types/storyboard';

const VALID_ASPECT_RATIOS = new Set<string>(ASPECT_RATIOS.map((a) => a.value));
const VALID_SHOT_SIZES = new Set<string>(SHOT_SIZES.map((s) => s.value));
const VALID_ANGLES = new Set<string>(CAMERA_ANGLES);
const VALID_MOVEMENTS = new Set<string>(CAMERA_MOVEMENTS);

function timestampToMs(value: unknown, fallback = Date.now()): number {
  if (value instanceof Timestamp) {
    return value.toMillis();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function sanitizeOptionalId(val: string | undefined): string {
  if (!val) return '';
  const trimmed = val.trim().slice(0, BLUEPRINT_LIMITS.ID_MAX);
  return BLUEPRINT_LIMITS.ID_PATTERN.test(trimmed) ? trimmed : '';
}

function safeDisplayName(name: string | null | undefined, fallback = 'Creator'): string {
  const cleaned = (name || '').trim().slice(0, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
  return cleaned.length > 0 ? cleaned : fallback;
}

function safeAspectRatio(val: string | undefined): AspectRatio {
  return val && VALID_ASPECT_RATIOS.has(val) ? (val as AspectRatio) : '16:9';
}

function safeShotSize(val: string | undefined): ShotSize {
  return val && VALID_SHOT_SIZES.has(val) ? (val as ShotSize) : 'MS';
}

function safeCameraAngle(val: string | undefined): CameraAngle {
  return val && VALID_ANGLES.has(val) ? (val as CameraAngle) : 'Eye Level';
}

function safeCameraMovement(val: string | undefined): CameraMovement {
  return val && VALID_MOVEMENTS.has(val) ? (val as CameraMovement) : 'Static';
}

function pickAccentColor(uid: string): string {
  let hash = 0;
  for (let i = 0; i < uid.length; i++) {
    hash = (hash * 31 + uid.charCodeAt(i)) >>> 0;
  }
  return COLLABORATOR_COLORS[hash % COLLABORATOR_COLORS.length];
}

function docToScript(snap: QueryDocumentSnapshot<DocumentData>): Screenplay {
  const data = snap.data();
  const elements = Array.isArray(data.elements)
    ? sanitizeScreenplayElements(data.elements)
    : [];
  const createdAtMs = timestampToMs(data.createdAt);
  const updatedAtMs = timestampToMs(data.updatedAt, createdAtMs);

  return {
    id: snap.id,
    title: typeof data.title === 'string' && data.title ? data.title : 'Untitled Screenplay',
    author: typeof data.author === 'string' ? data.author : '',
    logline: typeof data.logline === 'string' ? data.logline : '',
    draftLabel: typeof data.draftLabel === 'string' ? data.draftLabel : 'First Draft',
    contact: typeof data.contact === 'string' ? data.contact : '',
    linkedBoardId: typeof data.linkedBoardId === 'string' ? data.linkedBoardId : '',
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    memberIds: Array.isArray(data.memberIds) ? data.memberIds : [],
    elements,
    sceneCount:
      typeof data.sceneCount === 'number'
        ? data.sceneCount
        : extractScreenplayScenes(elements).length,
    pageCount:
      typeof data.pageCount === 'number' && data.pageCount >= 1
        ? data.pageCount
        : estimateScreenplayPages(elements),
    status: data.status === 'completed' ? 'completed' : 'active',
    source: 'cloud',
    hasPendingWrites: snap.metadata.hasPendingWrites,
    createdAtMs,
    updatedAtMs,
  };
}

function docToBoard(snap: QueryDocumentSnapshot<DocumentData>): Storyboard {
  const data = snap.data();
  const createdAtMs = timestampToMs(data.createdAt);
  const updatedAtMs = timestampToMs(data.updatedAt, createdAtMs);

  return {
    id: snap.id,
    title: typeof data.title === 'string' && data.title ? data.title : 'Untitled Storyboard',
    description: typeof data.description === 'string' ? data.description : '',
    director: typeof data.director === 'string' ? data.director : '',
    aspectRatio: safeAspectRatio(data.aspectRatio),
    ownerId: typeof data.ownerId === 'string' ? data.ownerId : '',
    memberIds: Array.isArray(data.memberIds) ? data.memberIds : [],
    shareCode: typeof data.shareCode === 'string' ? data.shareCode : '',
    lastJoinCode: typeof data.lastJoinCode === 'string' ? data.lastJoinCode : '',
    frameCount: typeof data.frameCount === 'number' ? data.frameCount : 0,
    status: data.status === 'completed' ? 'completed' : 'active',
    linkedScriptId: typeof data.linkedScriptId === 'string' ? data.linkedScriptId : undefined,
    source: 'cloud',
    hasPendingWrites: snap.metadata.hasPendingWrites,
    createdAtMs,
    updatedAtMs,
  };
}

function docToFrame(snap: QueryDocumentSnapshot<DocumentData>): StoryboardFrame {
  const data = snap.data();
  const createdAtMs = timestampToMs(data.createdAt);
  const updatedAtMs = timestampToMs(data.updatedAt, createdAtMs);

  return {
    id: snap.id,
    boardId: typeof data.boardId === 'string' ? data.boardId : '',
    order: typeof data.order === 'number' ? data.order : 0,
    title: typeof data.title === 'string' && data.title ? data.title : 'Shot',
    shotSize: safeShotSize(data.shotSize),
    cameraAngle: safeCameraAngle(data.cameraAngle),
    cameraMovement: safeCameraMovement(data.cameraMovement),
    lens: typeof data.lens === 'string' ? data.lens : '35mm',
    durationSec: sanitizeDuration(typeof data.durationSec === 'number' ? data.durationSec : 3),
    actionDescription: typeof data.actionDescription === 'string' ? data.actionDescription : '',
    dialogue: typeof data.dialogue === 'string' ? data.dialogue : '',
    audioNotes: typeof data.audioNotes === 'string' ? data.audioNotes : '',
    backgroundColor: sanitizeHexColor(data.backgroundColor, '#FFFFFF'),
    strokes: Array.isArray(data.strokes) ? sanitizeStrokes(data.strokes) : [],
    linkedScriptId: typeof data.linkedScriptId === 'string' ? data.linkedScriptId : '',
    linkedSceneId: typeof data.linkedSceneId === 'string' ? data.linkedSceneId : '',
    linkedSceneHeading:
      typeof data.linkedSceneHeading === 'string' ? data.linkedSceneHeading : '',
    authorId: typeof data.authorId === 'string' ? data.authorId : '',
    lastEditedBy: typeof data.lastEditedBy === 'string' ? data.lastEditedBy : '',
    lastEditedByName:
      typeof data.lastEditedByName === 'string' ? data.lastEditedByName : 'Creator',
    createdAtMs,
    updatedAtMs,
  };
}

function buildFrameCreatePayload(
  uid: string,
  displayName: string,
  boardId: string,
  frame: StoryboardFrame,
  order: number
) {
  const payload: Record<string, unknown> = {
    id: frame.id,
    boardId,
    order: Math.max(0, Math.min(500, Math.round(order))),
    title: clampString(frame.title, BLUEPRINT_LIMITS.TITLE_MAX, `Shot ${order + 1}`),
    shotSize: safeShotSize(frame.shotSize),
    cameraAngle: safeCameraAngle(frame.cameraAngle),
    cameraMovement: safeCameraMovement(frame.cameraMovement),
    lens: clampString(frame.lens, BLUEPRINT_LIMITS.LENS_MAX, ''),
    durationSec: sanitizeDuration(frame.durationSec),
    actionDescription: clampString(frame.actionDescription, BLUEPRINT_LIMITS.ACTION_MAX, ''),
    dialogue: clampString(frame.dialogue, BLUEPRINT_LIMITS.DIALOGUE_MAX, ''),
    audioNotes: clampString(frame.audioNotes, BLUEPRINT_LIMITS.AUDIO_MAX, ''),
    backgroundColor: sanitizeHexColor(frame.backgroundColor, '#FFFFFF'),
    strokes: sanitizeStrokes(frame.strokes || []),
    authorId: uid,
    lastEditedBy: uid,
    lastEditedByName: safeDisplayName(displayName),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (frame.linkedScriptId) {
    payload.linkedScriptId = sanitizeOptionalId(frame.linkedScriptId);
  }
  if (frame.linkedSceneId) {
    payload.linkedSceneId = sanitizeOptionalId(frame.linkedSceneId);
  }
  if (frame.linkedSceneHeading) {
    payload.linkedSceneHeading = clampString(frame.linkedSceneHeading, 160, '');
  }

  return payload;
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const profileFields = {
    displayName: safeDisplayName(user.displayName || user.email?.split('@')[0], 'Writer'),
    email: clampString(user.email || '', 160, ''),
    photoURL: clampString(user.photoURL || '', 500, ''),
  };

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ...profileFields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        ...profileFields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserScripts(
  uid: string,
  onData: (scripts: Screenplay[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'screenplays'),
    where('memberIds', 'array-contains', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map(docToScript);
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'screenplays');
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function subscribeUserBoards(
  uid: string,
  onData: (boards: Storyboard[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'storyboards'),
    where('memberIds', 'array-contains', uid),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map(docToBoard);
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'storyboards');
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export function subscribeBoardFrames(
  boardId: string,
  onData: (frames: StoryboardFrame[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `storyboards/${boardId}/frames`;
  const q = query(
    collection(db, 'storyboards', boardId, 'frames'),
    orderBy('order', 'asc'),
    limit(BLUEPRINT_LIMITS.MAX_FRAMES)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const frames = snapshot.docs.map(docToFrame);
      frames.sort((a, b) => a.order - b.order);
      onData(frames);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function fetchBoardFramesOnce(boardId: string): Promise<StoryboardFrame[]> {
  const path = `storyboards/${boardId}/frames`;
  try {
    const q = query(
      collection(db, 'storyboards', boardId, 'frames'),
      orderBy('order', 'asc'),
      limit(BLUEPRINT_LIMITS.MAX_FRAMES)
    );
    const snapshot = await getDocs(q);
    const frames = snapshot.docs.map(docToFrame);
    frames.sort((a, b) => a.order - b.order);
    return frames;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCloudScript(uid: string, script: Screenplay): Promise<void> {
  const path = `screenplays/${script.id}`;
  const sanitizedElements = sanitizeScreenplayElements(script.elements);
  const sceneCount = Math.min(400, Math.max(0, extractScreenplayScenes(sanitizedElements).length));
  const pageCount = Math.min(400, Math.max(1, estimateScreenplayPages(sanitizedElements)));

  try {
    await setDoc(doc(db, 'screenplays', script.id), {
      id: script.id,
      title: clampString(script.title, SCREENPLAY_LIMITS.TITLE_MAX, 'Untitled Screenplay'),
      author: clampString(script.author, SCREENPLAY_LIMITS.AUTHOR_MAX, ''),
      logline: clampString(script.logline, SCREENPLAY_LIMITS.LOGLINE_MAX, ''),
      draftLabel: clampString(script.draftLabel, SCREENPLAY_LIMITS.DRAFT_LABEL_MAX, 'First Draft'),
      contact: clampString(script.contact, SCREENPLAY_LIMITS.CONTACT_MAX, ''),
      linkedBoardId: sanitizeOptionalId(script.linkedBoardId),
      ownerId: uid,
      memberIds: [uid],
      elements: sanitizedElements,
      sceneCount,
      pageCount,
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudScript(
  scriptId: string,
  patch: Partial<
    Pick<
      Screenplay,
      'title' | 'author' | 'logline' | 'draftLabel' | 'contact' | 'linkedBoardId' | 'elements'
    >
  >
): Promise<void> {
  const path = `screenplays/${scriptId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) {
    payload.title = clampString(patch.title, SCREENPLAY_LIMITS.TITLE_MAX, 'Untitled Screenplay');
  }
  if (patch.author !== undefined) {
    payload.author = clampString(patch.author, SCREENPLAY_LIMITS.AUTHOR_MAX, '');
  }
  if (patch.logline !== undefined) {
    payload.logline = clampString(patch.logline, SCREENPLAY_LIMITS.LOGLINE_MAX, '');
  }
  if (patch.draftLabel !== undefined) {
    payload.draftLabel = clampString(patch.draftLabel, SCREENPLAY_LIMITS.DRAFT_LABEL_MAX, '');
  }
  if (patch.contact !== undefined) {
    payload.contact = clampString(patch.contact, SCREENPLAY_LIMITS.CONTACT_MAX, '');
  }
  if (patch.linkedBoardId !== undefined) {
    payload.linkedBoardId = sanitizeOptionalId(patch.linkedBoardId);
  }
  if (patch.elements !== undefined) {
    const cleaned = sanitizeScreenplayElements(patch.elements);
    payload.elements = cleaned;
    payload.sceneCount = Math.min(400, Math.max(0, extractScreenplayScenes(cleaned).length));
    payload.pageCount = Math.min(400, Math.max(1, estimateScreenplayPages(cleaned)));
  }

  try {
    await updateDoc(doc(db, 'screenplays', scriptId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudScript(scriptId: string): Promise<void> {
  const path = `screenplays/${scriptId}`;
  try {
    await deleteDoc(doc(db, 'screenplays', scriptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudBoard(
  uid: string,
  displayName: string,
  board: Storyboard,
  initialFrames: StoryboardFrame[]
): Promise<void> {
  const path = `storyboards/${board.id}`;
  const boundedFrames = initialFrames.slice(0, BLUEPRINT_LIMITS.MAX_FRAMES);
  const boardPayload: Record<string, unknown> = {
    id: board.id,
    title: clampString(board.title, BLUEPRINT_LIMITS.TITLE_MAX, 'Untitled Storyboard'),
    description: clampString(board.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX, ''),
    director: clampString(board.director, BLUEPRINT_LIMITS.DIRECTOR_MAX, ''),
    aspectRatio: safeAspectRatio(board.aspectRatio),
    ownerId: uid,
    memberIds: [uid],
    shareCode: '',
    lastJoinCode: '',
    frameCount: boundedFrames.length,
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (board.linkedScriptId) {
    boardPayload.linkedScriptId = sanitizeOptionalId(board.linkedScriptId);
  }

  const collaboratorPayload = {
    uid,
    boardId: board.id,
    displayName: safeDisplayName(displayName),
    role: 'owner',
    accentColor: pickAccentColor(uid),
    joinedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'storyboards', board.id), boardPayload);
    batch.set(doc(db, 'storyboards', board.id, 'collaborators', uid), collaboratorPayload);

    if (boundedFrames.length === 1) {
      const f = boundedFrames[0];
      batch.set(
        doc(db, 'storyboards', board.id, 'frames', f.id),
        buildFrameCreatePayload(uid, displayName, board.id, f, 0)
      );
      await batch.commit();
      return;
    }

    await batch.commit();

    // Commit remaining frames in bounded batches (for migrations with multiple frames)
    for (let i = 0; i < boundedFrames.length; i += 200) {
      const chunk = boundedFrames.slice(i, i + 200);
      const frameBatch = writeBatch(db);
      chunk.forEach((f, idx) => {
        frameBatch.set(
          doc(db, 'storyboards', board.id, 'frames', f.id),
          buildFrameCreatePayload(uid, displayName, board.id, f, i + idx)
        );
      });
      await frameBatch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudBoard(
  boardId: string,
  patch: Partial<
    Pick<Storyboard, 'title' | 'director' | 'description' | 'aspectRatio' | 'frameCount' | 'linkedScriptId'>
  >
): Promise<void> {
  const path = `storyboards/${boardId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) {
    payload.title = clampString(patch.title, BLUEPRINT_LIMITS.TITLE_MAX, 'Untitled Storyboard');
  }
  if (patch.description !== undefined) {
    payload.description = clampString(patch.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX, '');
  }
  if (patch.director !== undefined) {
    payload.director = clampString(patch.director, BLUEPRINT_LIMITS.DIRECTOR_MAX, '');
  }
  if (patch.aspectRatio !== undefined) {
    payload.aspectRatio = safeAspectRatio(patch.aspectRatio);
  }
  if (patch.frameCount !== undefined) {
    payload.frameCount = Math.max(0, Math.min(BLUEPRINT_LIMITS.MAX_FRAMES, Math.round(patch.frameCount)));
  }
  if (patch.linkedScriptId !== undefined) {
    payload.linkedScriptId = sanitizeOptionalId(patch.linkedScriptId);
  }

  try {
    await updateDoc(doc(db, 'storyboards', boardId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudBoard(boardId: string): Promise<void> {
  const path = `storyboards/${boardId}`;
  try {
    const [framesSnap, collabSnap] = await Promise.all([
      getDocs(query(collection(db, 'storyboards', boardId, 'frames'), limit(BLUEPRINT_LIMITS.MAX_FRAMES))),
      getDocs(query(collection(db, 'storyboards', boardId, 'collaborators'), limit(BLUEPRINT_LIMITS.MAX_MEMBERS))),
    ]);

    const batch = writeBatch(db);
    framesSnap.docs.forEach((d) => batch.delete(d.ref));
    collabSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'storyboards', boardId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createCloudFrame(
  uid: string,
  displayName: string,
  boardId: string,
  frame: StoryboardFrame,
  newFrameCount: number,
  linkedScriptId?: string
): Promise<void> {
  const path = `storyboards/${boardId}/frames/${frame.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'storyboards', boardId, 'frames', frame.id),
      buildFrameCreatePayload(uid, displayName, boardId, frame, frame.order)
    );
    const boardUpdate: Record<string, unknown> = {
      frameCount: Math.max(0, Math.min(BLUEPRINT_LIMITS.MAX_FRAMES, Math.round(newFrameCount))),
      updatedAt: serverTimestamp(),
    };
    if (linkedScriptId !== undefined) {
      boardUpdate.linkedScriptId = sanitizeOptionalId(linkedScriptId);
    }
    batch.update(doc(db, 'storyboards', boardId), boardUpdate);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCloudFrame(
  uid: string,
  displayName: string,
  boardId: string,
  frameId: string,
  patch: Partial<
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
  >
): Promise<void> {
  const path = `storyboards/${boardId}/frames/${frameId}`;
  const payload: Record<string, unknown> = {
    lastEditedBy: uid,
    lastEditedByName: safeDisplayName(displayName),
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) {
    payload.title = clampString(patch.title, BLUEPRINT_LIMITS.TITLE_MAX, 'Shot');
  }
  if (patch.shotSize !== undefined) {
    payload.shotSize = safeShotSize(patch.shotSize);
  }
  if (patch.cameraAngle !== undefined) {
    payload.cameraAngle = safeCameraAngle(patch.cameraAngle);
  }
  if (patch.cameraMovement !== undefined) {
    payload.cameraMovement = safeCameraMovement(patch.cameraMovement);
  }
  if (patch.lens !== undefined) {
    payload.lens = clampString(patch.lens, BLUEPRINT_LIMITS.LENS_MAX, '');
  }
  if (patch.durationSec !== undefined) {
    payload.durationSec = sanitizeDuration(patch.durationSec);
  }
  if (patch.actionDescription !== undefined) {
    payload.actionDescription = clampString(
      patch.actionDescription,
      BLUEPRINT_LIMITS.ACTION_MAX,
      ''
    );
  }
  if (patch.dialogue !== undefined) {
    payload.dialogue = clampString(patch.dialogue, BLUEPRINT_LIMITS.DIALOGUE_MAX, '');
  }
  if (patch.audioNotes !== undefined) {
    payload.audioNotes = clampString(patch.audioNotes, BLUEPRINT_LIMITS.AUDIO_MAX, '');
  }
  if (patch.backgroundColor !== undefined) {
    payload.backgroundColor = sanitizeHexColor(patch.backgroundColor, '#FFFFFF');
  }
  if (patch.strokes !== undefined) {
    payload.strokes = sanitizeStrokes(patch.strokes);
  }
  if (patch.linkedScriptId !== undefined) {
    payload.linkedScriptId = sanitizeOptionalId(patch.linkedScriptId);
  }
  if (patch.linkedSceneId !== undefined) {
    payload.linkedSceneId = sanitizeOptionalId(patch.linkedSceneId);
  }
  if (patch.linkedSceneHeading !== undefined) {
    payload.linkedSceneHeading = clampString(patch.linkedSceneHeading, 160, '');
  }

  try {
    await updateDoc(doc(db, 'storyboards', boardId, 'frames', frameId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reorderCloudFrames(
  uid: string,
  displayName: string,
  boardId: string,
  orderedFrames: StoryboardFrame[]
): Promise<void> {
  const path = `storyboards/${boardId}/frames`;
  try {
    const batch = writeBatch(db);
    const editorName = safeDisplayName(displayName);
    orderedFrames.forEach((f, idx) => {
      batch.update(doc(db, 'storyboards', boardId, 'frames', f.id), {
        order: idx,
        lastEditedBy: uid,
        lastEditedByName: editorName,
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCloudFrame(
  uid: string,
  displayName: string,
  boardId: string,
  frameId: string,
  remainingFrames: StoryboardFrame[]
): Promise<void> {
  const path = `storyboards/${boardId}/frames/${frameId}`;
  try {
    const batch = writeBatch(db);
    const editorName = safeDisplayName(displayName);
    batch.delete(doc(db, 'storyboards', boardId, 'frames', frameId));
    remainingFrames.forEach((f, idx) => {
      batch.update(doc(db, 'storyboards', boardId, 'frames', f.id), {
        order: idx,
        lastEditedBy: uid,
        lastEditedByName: editorName,
        updatedAt: serverTimestamp(),
      });
    });
    batch.update(doc(db, 'storyboards', boardId), {
      frameCount: Math.max(0, Math.min(BLUEPRINT_LIMITS.MAX_FRAMES, remainingFrames.length)),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Automatically uploads any existing local-only projects (created before signing in)
 * into the user's cloud account, preserving all storyboard <-> screenplay links.
 */
export async function migrateLocalDataToCloud(
  uid: string,
  displayName: string,
  localData: LocalStudioData
): Promise<{ boardsMigrated: number; scriptsMigrated: number }> {
  if (localData.boards.length === 0 && localData.scripts.length === 0) {
    return { boardsMigrated: 0, scriptsMigrated: 0 };
  }

  const boardIdMap = new Map<string, string>();
  const scriptIdMap = new Map<string, string>();

  for (const b of localData.boards) {
    boardIdMap.set(b.id, generateSafeId('board'));
  }
  for (const s of localData.scripts) {
    scriptIdMap.set(s.id, generateSafeId('script'));
  }

  let scriptsMigrated = 0;
  for (const s of localData.scripts) {
    const newScriptId = scriptIdMap.get(s.id) || generateSafeId('script');
    const remappedBoardId = s.linkedBoardId ? boardIdMap.get(s.linkedBoardId) || '' : '';
    await createCloudScript(uid, {
      ...s,
      id: newScriptId,
      ownerId: uid,
      memberIds: [uid],
      linkedBoardId: remappedBoardId,
      status: 'active',
      source: 'cloud',
    });
    scriptsMigrated += 1;
  }

  let boardsMigrated = 0;
  for (const b of localData.boards) {
    const newBoardId = boardIdMap.get(b.id) || generateSafeId('board');
    const remappedScriptId = b.linkedScriptId ? scriptIdMap.get(b.linkedScriptId) || '' : '';
    const origFrames = localData.framesByBoard[b.id] || [];
    const remappedFrames: StoryboardFrame[] = origFrames.map((f, idx) => ({
      ...f,
      id: generateSafeId('frame'),
      boardId: newBoardId,
      order: idx,
      linkedScriptId: f.linkedScriptId ? scriptIdMap.get(f.linkedScriptId) || '' : '',
      authorId: uid,
      lastEditedBy: uid,
      lastEditedByName: safeDisplayName(displayName),
    }));

    await createCloudBoard(
      uid,
      displayName,
      {
        ...b,
        id: newBoardId,
        ownerId: uid,
        memberIds: [uid],
        shareCode: '',
        lastJoinCode: '',
        frameCount: remappedFrames.length,
        status: 'active',
        linkedScriptId: remappedScriptId || undefined,
        source: 'cloud',
      },
      remappedFrames
    );
    boardsMigrated += 1;
  }

  return { boardsMigrated, scriptsMigrated };
}
