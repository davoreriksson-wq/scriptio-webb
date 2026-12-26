import {
  normalizeCharacterName,
  type ScreenplayElement,
  type ScreenplayElementType,
} from '../types/screenplay';

export interface NextStepSuggestion {
  id: string;
  type: ScreenplayElementType;
  label: string;
  reason: string;
  /** Optional prefilled text (e.g., reply speaker name, 'INT. ', or '()'). */
  initialText?: string;
  /** True when pressing Enter executes this exact next step by default. */
  isEnterDefault?: boolean;
  /** Number key (1..7) corresponding to Final Draft element shortcuts. */
  shortcutDigit: number;
}

export const ELEMENT_SHORTCUT_ORDER: ScreenplayElementType[] = [
  'scene_heading',
  'action',
  'character',
  'parenthetical',
  'dialogue',
  'transition',
  'shot',
];

export function getElementShortcutDigit(type: ScreenplayElementType): number {
  const idx = ELEMENT_SHORTCUT_ORDER.indexOf(type);
  return idx >= 0 ? idx + 1 : 2;
}

export function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform || navigator.platform || navigator.userAgent || '';
  return /mac|iphone|ipad|ipod/i.test(platform);
}

/**
 * Finds the previous distinct speaking character in the current scene
 * (useful for suggesting the natural reply speaker during a dialogue exchange).
 */
function findPreviousSpeakerInScene(
  elements: ScreenplayElement[],
  activeIndex: number
): { currentSpeaker: string | null; replySpeaker: string | null } {
  let currentSpeaker: string | null = null;
  let replySpeaker: string | null = null;

  for (let i = activeIndex; i >= 0; i--) {
    const el = elements[i];
    if (el.type === 'scene_heading' && i !== activeIndex) break;
    if (el.type === 'character') {
      const name = normalizeCharacterName(el.text);
      if (!name) continue;
      if (!currentSpeaker) {
        currentSpeaker = name;
      } else if (name !== currentSpeaker) {
        replySpeaker = name;
        break;
      }
    }
  }

  return { currentSpeaker, replySpeaker };
}

/**
 * Checks if an action line mentions a known character name from the script,
 * so we can offer jumping straight into that character's cue.
 */
function findMentionedCharacter(
  actionText: string,
  knownCharacters: string[]
): string | null {
  if (!actionText.trim() || knownCharacters.length === 0) return null;
  const upper = actionText.toUpperCase();
  for (const name of knownCharacters) {
    if (name.length < 2) continue;
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`);
    if (regex.test(upper)) {
      return name;
    }
  }
  return null;
}

/**
 * Context-aware screenplay grammar engine:
 * Suggests the most likely next screenplay elements (Dialogue, Action, Parenthetical,
 * Character/Reply Speaker, Shot, Transition, Scene Heading) based on the active line
 * and surrounding scene context.
 */
export function getNextStepSuggestions(
  elements: ScreenplayElement[],
  activeIndex: number,
  knownCharacters: string[]
): {
  mode: 'next' | 'switch';
  suggestions: NextStepSuggestion[];
} {
  const active = activeIndex >= 0 ? elements[activeIndex] : null;
  if (!active) {
    return {
      mode: 'next',
      suggestions: [
        {
          id: 'start-scene',
          type: 'scene_heading',
          label: 'Scene Heading',
          reason: 'Start a new scene',
          initialText: 'INT. ',
          isEnterDefault: true,
          shortcutDigit: 1,
        },
        {
          id: 'start-action',
          type: 'action',
          label: 'Action',
          reason: 'Describe visual action',
          shortcutDigit: 2,
        },
      ],
    };
  }

  const trimmed = active.text.trim();
  const isEmpty = trimmed.length === 0;
  const prevEl = activeIndex > 0 ? elements[activeIndex - 1] : null;

  // When the current line is empty, look at the preceding element to suggest
  // what this empty line is most likely meant to become.
  const referenceEl = isEmpty && prevEl ? prevEl : active;
  const refType = referenceEl.type;
  const mode: 'next' | 'switch' = isEmpty && active.type !== 'scene_heading' ? 'switch' : 'next';

  const { currentSpeaker, replySpeaker } = findPreviousSpeakerInScene(elements, activeIndex);

  // Count how many blocks are already in the current scene
  let sceneBlockCount = 0;
  for (let i = activeIndex; i >= 0; i--) {
    sceneBlockCount += 1;
    if (elements[i].type === 'scene_heading') break;
  }

  const suggestions: NextStepSuggestion[] = [];
  const pushUnique = (s: NextStepSuggestion) => {
    if (suggestions.some((item) => item.id === s.id)) return;
    suggestions.push(s);
  };

  switch (refType) {
    case 'scene_heading': {
      pushUnique({
        id: 'next-action',
        type: 'action',
        label: 'Action',
        reason: 'Establish setting & action',
        isEnterDefault: mode === 'next',
        shortcutDigit: 2,
      });
      pushUnique({
        id: 'next-shot',
        type: 'shot',
        label: 'Shot',
        reason: 'Open on a specific camera angle',
        shortcutDigit: 7,
      });
      pushUnique({
        id: 'next-character',
        type: 'character',
        label: 'Character',
        reason: 'Start with dialogue or V.O.',
        shortcutDigit: 3,
      });
      break;
    }

    case 'character': {
      pushUnique({
        id: 'next-dialogue',
        type: 'dialogue',
        label: 'Dialogue',
        reason: 'Spoken line',
        isEnterDefault: mode === 'next',
        shortcutDigit: 5,
      });
      pushUnique({
        id: 'next-parenthetical',
        type: 'parenthetical',
        label: 'Parenthetical',
        reason: 'Delivery cue (beat, quietly)',
        initialText: '()',
        shortcutDigit: 4,
      });
      pushUnique({
        id: 'next-action',
        type: 'action',
        label: 'Action',
        reason: 'Visual beat before speaking',
        shortcutDigit: 2,
      });
      break;
    }

    case 'parenthetical': {
      pushUnique({
        id: 'next-dialogue',
        type: 'dialogue',
        label: 'Dialogue',
        reason: 'Continue spoken line',
        isEnterDefault: mode === 'next',
        shortcutDigit: 5,
      });
      pushUnique({
        id: 'next-action',
        type: 'action',
        label: 'Action',
        reason: 'Return to visual action',
        shortcutDigit: 2,
      });
      break;
    }

    case 'dialogue': {
      pushUnique({
        id: 'next-action',
        type: 'action',
        label: 'Action',
        reason: 'Reaction or visual beat',
        isEnterDefault: mode === 'next',
        shortcutDigit: 2,
      });
      if (replySpeaker) {
        pushUnique({
          id: `reply-${replySpeaker}`,
          type: 'character',
          label: replySpeaker,
          reason: 'Next speaker in scene',
          initialText: replySpeaker,
          shortcutDigit: 3,
        });
      }
      pushUnique({
        id: 'next-character',
        type: 'character',
        label: replySpeaker ? 'Other Character' : 'Character',
        reason: 'Next speaker cue',
        shortcutDigit: 3,
      });
      pushUnique({
        id: 'next-parenthetical',
        type: 'parenthetical',
        label: 'Parenthetical',
        reason: 'Mid-speech direction (beat)',
        initialText: '()',
        shortcutDigit: 4,
      });
      if (sceneBlockCount >= 4) {
        pushUnique({
          id: 'next-scene',
          type: 'scene_heading',
          label: 'New Scene',
          reason: 'Move to next scene',
          initialText: 'INT. ',
          shortcutDigit: 1,
        });
      }
      break;
    }

    case 'shot': {
      pushUnique({
        id: 'next-action',
        type: 'action',
        label: 'Action',
        reason: 'Describe what happens in the shot',
        isEnterDefault: mode === 'next',
        shortcutDigit: 2,
      });
      pushUnique({
        id: 'next-character',
        type: 'character',
        label: 'Character',
        reason: 'Dialogue over shot',
        shortcutDigit: 3,
      });
      pushUnique({
        id: 'next-shot',
        type: 'shot',
        label: 'Shot',
        reason: 'Cut to another angle',
        shortcutDigit: 7,
      });
      pushUnique({
        id: 'next-scene',
        type: 'scene_heading',
        label: 'New Scene',
        reason: 'Start next scene',
        initialText: 'INT. ',
        shortcutDigit: 1,
      });
      break;
    }

    case 'transition': {
      const isFadeOut = /^FADE\s+OUT\.?$/i.test(referenceEl.text.trim());
      if (isFadeOut) {
        pushUnique({
          id: 'next-action',
          type: 'action',
          label: 'Action',
          reason: 'Closing note or beat',
          isEnterDefault: mode === 'next',
          shortcutDigit: 2,
        });
        pushUnique({
          id: 'next-scene',
          type: 'scene_heading',
          label: 'New Scene',
          reason: 'Start next scene',
          initialText: 'INT. ',
          shortcutDigit: 1,
        });
      } else {
        pushUnique({
          id: 'next-scene',
          type: 'scene_heading',
          label: 'New Scene',
          reason: 'Start next scene',
          initialText: 'INT. ',
          isEnterDefault: mode === 'next',
          shortcutDigit: 1,
        });
        pushUnique({
          id: 'next-action',
          type: 'action',
          label: 'Action',
          reason: 'Continue action',
          shortcutDigit: 2,
        });
        pushUnique({
          id: 'next-shot',
          type: 'shot',
          label: 'Shot',
          reason: 'Cut to specific shot',
          shortcutDigit: 7,
        });
      }
      break;
    }

    case 'action':
    default: {
      const mentioned = findMentionedCharacter(referenceEl.text, knownCharacters);
      if (mentioned) {
        pushUnique({
          id: `speak-${mentioned}`,
          type: 'character',
          label: mentioned,
          reason: 'Character mentioned in action',
          initialText: mentioned,
          shortcutDigit: 3,
        });
      } else if (currentSpeaker && sceneBlockCount >= 3) {
        pushUnique({
          id: `continue-${currentSpeaker}`,
          type: 'character',
          label: currentSpeaker,
          reason: 'Continue dialogue',
          initialText: currentSpeaker,
          shortcutDigit: 3,
        });
      }
      pushUnique({
        id: 'next-character',
        type: 'character',
        label: mentioned || (currentSpeaker && sceneBlockCount >= 3) ? 'Other Character' : 'Character',
        reason: 'Start dialogue',
        shortcutDigit: 3,
      });
      pushUnique({
        id: 'next-action',
        type: 'action',
        label: 'Action',
        reason: 'Continue visual description',
        isEnterDefault: mode === 'next',
        shortcutDigit: 2,
      });
      pushUnique({
        id: 'next-shot',
        type: 'shot',
        label: 'Shot',
        reason: 'Highlight camera angle',
        shortcutDigit: 7,
      });
      if (sceneBlockCount >= 3) {
        pushUnique({
          id: 'next-transition',
          type: 'transition',
          label: 'Transition',
          reason: 'End scene with CUT TO:',
          initialText: 'CUT TO:',
          shortcutDigit: 6,
        });
        pushUnique({
          id: 'next-scene',
          type: 'scene_heading',
          label: 'New Scene',
          reason: 'Start next scene',
          initialText: 'INT. ',
          shortcutDigit: 1,
        });
      }
      break;
    }
  }

  // If switching an empty line, don't suggest switching to the exact same type with no prefill
  const filtered =
    mode === 'switch'
      ? suggestions.filter((s) => s.type !== active.type || Boolean(s.initialText))
      : suggestions;

  return {
    mode,
    suggestions: filtered.slice(0, 5),
  };
}

/**
 * Final Draft-inspired Tab transition for the current active line.
 * Forward Tab moves through the most natural formatting pivot;
 * Shift+Tab steps backward cleanly.
 */
export function getFinalDraftTabTarget(
  current: ScreenplayElementType,
  shiftKey: boolean,
  isCurrentLineEmpty: boolean
): ScreenplayElementType {
  if (shiftKey) {
    const reverseOrder: ScreenplayElementType[] = [
      'scene_heading',
      'action',
      'character',
      'parenthetical',
      'dialogue',
      'transition',
      'shot',
    ];
    const idx = reverseOrder.indexOf(current);
    return reverseOrder[(idx - 1 + reverseOrder.length) % reverseOrder.length];
  }

  switch (current) {
    case 'scene_heading':
      return 'action';
    case 'action':
      return 'character';
    case 'character':
      return isCurrentLineEmpty ? 'transition' : 'parenthetical';
    case 'dialogue':
      return 'parenthetical';
    case 'parenthetical':
      return 'dialogue';
    case 'transition':
      return 'scene_heading';
    case 'shot':
      return 'character';
    default:
      return 'character';
  }
}
