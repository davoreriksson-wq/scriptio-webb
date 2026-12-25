import React, { useMemo } from 'react';
import { ExternalLink, FileText, Unlink } from 'lucide-react';
import {
  extractScreenplayScenes,
  type Screenplay,
} from '../types/screenplay';
import {
  BLUEPRINT_LIMITS,
  CAMERA_ANGLES,
  CAMERA_MOVEMENTS,
  formatDurationMinutes,
  formatRuntime,
  LENS_PRESETS,
  minutesToSeconds,
  secondsToMinutes,
  SHOT_SIZES,
  type CameraAngle,
  type CameraMovement,
  type ShotSize,
  type StoryboardFrame,
} from '../types/storyboard';

interface ShotInspectorProps {
  frame: StoryboardFrame;
  shotIndex: number;
  readOnly?: boolean;
  screenplays?: Screenplay[];
  defaultScriptId?: string;
  onOpenScriptScene?: (scriptId: string, sceneId: string) => void;
  onUpdate: (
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
        | 'linkedScriptId'
        | 'linkedSceneId'
        | 'linkedSceneHeading'
      >
    >
  ) => void;
}

export const ShotInspector: React.FC<ShotInspectorProps> = ({
  frame,
  shotIndex,
  readOnly = false,
  screenplays = [],
  defaultScriptId = '',
  onOpenScriptScene,
  onUpdate,
}) => {
  const inputBase =
    'w-full min-h-[40px] px-3 py-2 rounded-xl bg-[var(--md-surface-container-low)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/55 focus:outline-none focus:bg-[var(--md-surface-container)] disabled:opacity-60 transition-colors';

  const labelBase = 'block text-[11px] font-bold text-[var(--md-on-surface-variant)] mb-1';

  const selectedScriptId = frame.linkedScriptId || defaultScriptId || screenplays[0]?.id || '';
  const selectedScript = useMemo(
    () => screenplays.find((s) => s.id === selectedScriptId) || null,
    [screenplays, selectedScriptId]
  );
  const availableScenes = useMemo(
    () => (selectedScript ? extractScreenplayScenes(selectedScript.elements) : []),
    [selectedScript]
  );
  const linkedScene = useMemo(
    () => availableScenes.find((s) => s.id === frame.linkedSceneId) || null,
    [availableScenes, frame.linkedSceneId]
  );

  const handleScriptChange = (nextScriptId: string) => {
    if (!nextScriptId) {
      onUpdate({ linkedScriptId: '', linkedSceneId: '', linkedSceneHeading: '' });
      return;
    }
    onUpdate({ linkedScriptId: nextScriptId, linkedSceneId: '', linkedSceneHeading: '' });
  };

  const handleSceneChange = (nextSceneId: string) => {
    if (!nextSceneId || !selectedScript) {
      onUpdate({
        linkedScriptId: selectedScript?.id || '',
        linkedSceneId: '',
        linkedSceneHeading: '',
      });
      return;
    }
    const found = availableScenes.find((s) => s.id === nextSceneId);
    onUpdate({
      linkedScriptId: selectedScript.id,
      linkedSceneId: nextSceneId,
      linkedSceneHeading: found?.heading || '',
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-[var(--md-outline-variant)]/70">
        <h2 className="font-headline text-base text-[var(--md-on-surface)]">
          Shot {String(shotIndex + 1).padStart(2, '0')}
        </h2>
        <span className="text-[11px] text-[var(--md-on-surface-variant)] tabular-nums">
          {frame.shotSize} · {frame.lens}
          {frame.durationSec > 0 ? ` · ${formatDurationMinutes(frame.durationSec)}` : ''}
        </span>
      </div>

      {/* Screenplay Scene Reference */}
      {screenplays.length > 0 && (
        <div className="space-y-2 pb-3.5 border-b border-[var(--md-outline-variant)]/60">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--md-on-surface-variant)]">
              <FileText className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              Script Scene
            </span>
            {frame.linkedScriptId && frame.linkedSceneId && (
              <div className="flex items-center gap-1">
                {onOpenScriptScene && (
                  <button
                    type="button"
                    onClick={() => onOpenScriptScene(frame.linkedScriptId!, frame.linkedSceneId!)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--md-primary)] hover:underline"
                  >
                    Open
                    <ExternalLink className="w-3 h-3" />
                  </button>
                )}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({ linkedScriptId: '', linkedSceneId: '', linkedSceneHeading: '' })
                    }
                    aria-label="Unlink scene"
                    title="Unlink scene"
                    className="p-1 rounded-lg text-[var(--md-on-surface-variant)] hover:text-[var(--md-primary)]"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-2">
            {screenplays.length > 1 && (
              <select
                value={frame.linkedScriptId || (frame.linkedSceneId ? selectedScriptId : '')}
                disabled={readOnly}
                onChange={(e) => handleScriptChange(e.target.value)}
                aria-label="Select screenplay"
                className={inputBase}
              >
                <option value="">Choose screenplay...</option>
                {screenplays.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            )}

            <select
              value={frame.linkedSceneId || ''}
              disabled={readOnly || !selectedScript || availableScenes.length === 0}
              onChange={(e) => handleSceneChange(e.target.value)}
              aria-label="Select screenplay scene"
              className={`${inputBase} font-screenplay`}
            >
              <option value="">
                {availableScenes.length === 0
                  ? 'No scenes in script yet'
                  : 'Link to screenplay scene...'}
              </option>
              {availableScenes.map((scene) => (
                <option key={scene.id} value={scene.id}>
                  {scene.sceneNumber}. {scene.heading}
                </option>
              ))}
            </select>
          </div>

          {linkedScene && (
            <div className="text-[11px] font-screenplay text-[var(--md-on-surface-variant)] line-clamp-2 leading-relaxed">
              {linkedScene.previewText || linkedScene.heading}
            </div>
          )}
        </div>
      )}

      {/* Shot Title */}
      <div>
        <label htmlFor="shot-title" className={labelBase}>
          Shot Title
        </label>
        <input
          id="shot-title"
          type="text"
          value={frame.title}
          maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
          disabled={readOnly}
          onChange={(e) => onUpdate({ title: e.target.value })}
          placeholder="e.g., Wide establishing shot"
          className={inputBase}
        />
      </div>

      {/* Technical Camera Grid */}
      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="shot-size" className={labelBase}>
            Shot Size
          </label>
          <select
            id="shot-size"
            value={frame.shotSize}
            disabled={readOnly}
            onChange={(e) => onUpdate({ shotSize: e.target.value as ShotSize })}
            className={inputBase}
          >
            {SHOT_SIZES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="camera-angle" className={labelBase}>
            Camera Angle
          </label>
          <select
            id="camera-angle"
            value={frame.cameraAngle}
            disabled={readOnly}
            onChange={(e) => onUpdate({ cameraAngle: e.target.value as CameraAngle })}
            className={inputBase}
          >
            {CAMERA_ANGLES.map((angle) => (
              <option key={angle} value={angle}>
                {angle}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="camera-movement" className={labelBase}>
            Movement
          </label>
          <select
            id="camera-movement"
            value={frame.cameraMovement}
            disabled={readOnly}
            onChange={(e) => onUpdate({ cameraMovement: e.target.value as CameraMovement })}
            className={inputBase}
          >
            {CAMERA_MOVEMENTS.map((mv) => (
              <option key={mv} value={mv}>
                {mv}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="shot-lens" className={labelBase}>
            Lens
          </label>
          <input
            id="shot-lens"
            type="text"
            list="lens-presets"
            value={frame.lens}
            maxLength={BLUEPRINT_LIMITS.LENS_MAX}
            disabled={readOnly}
            onChange={(e) => onUpdate({ lens: e.target.value })}
            placeholder="35mm"
            className={inputBase}
          />
          <datalist id="lens-presets">
            {LENS_PRESETS.map((l) => (
              <option key={l} value={l} />
            ))}
          </datalist>
        </div>
      </div>

      {/* Duration Control (Minutes) */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="shot-duration" className="text-[11px] font-bold text-[var(--md-on-surface-variant)]">
            Duration (min)
          </label>
          <span className="text-[11px] font-bold text-[var(--md-primary)] tabular-nums">
            {formatDurationMinutes(frame.durationSec)}
            {frame.durationSec > 0 && frame.durationSec % 60 !== 0 && (
              <span className="ml-1 font-normal text-[var(--md-on-surface-variant)]">
                ({formatRuntime(frame.durationSec)})
              </span>
            )}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={readOnly || frame.durationSec <= 0}
            onClick={() => {
              const nextMins = Math.max(
                0,
                Math.round((secondsToMinutes(frame.durationSec) - 0.5) * 100) / 100
              );
              onUpdate({ durationSec: minutesToSeconds(nextMins) });
            }}
            aria-label="Decrease duration by 0.5 minutes"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--md-surface-container)] font-bold text-sm disabled:opacity-40 hover:bg-[var(--md-surface-container-high)]"
          >
            -
          </button>
          <input
            id="shot-duration"
            type="number"
            min={0}
            max={BLUEPRINT_LIMITS.MAX_DURATION_MIN}
            step={0.5}
            disabled={readOnly}
            value={frame.durationSec > 0 ? secondsToMinutes(frame.durationSec) : ''}
            placeholder="0"
            onChange={(e) => {
              const normalized = e.target.value.replace(',', '.').trim();
              if (normalized === '') {
                onUpdate({ durationSec: 0 });
                return;
              }
              const parsed = parseFloat(normalized);
              if (Number.isFinite(parsed)) {
                onUpdate({ durationSec: minutesToSeconds(parsed) });
              }
            }}
            className={`${inputBase} text-center tabular-nums`}
          />
          <button
            type="button"
            disabled={readOnly || frame.durationSec >= BLUEPRINT_LIMITS.MAX_DURATION_SEC}
            onClick={() => {
              const nextMins = Math.min(
                BLUEPRINT_LIMITS.MAX_DURATION_MIN,
                Math.round((secondsToMinutes(frame.durationSec) + 0.5) * 100) / 100
              );
              onUpdate({ durationSec: minutesToSeconds(nextMins) });
            }}
            aria-label="Increase duration by 0.5 minutes"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-[var(--md-surface-container)] font-bold text-sm disabled:opacity-40 hover:bg-[var(--md-surface-container-high)]"
          >
            +
          </button>
        </div>
      </div>

      {/* Action / Visual Blocking */}
      <div>
        <label htmlFor="shot-action" className={labelBase}>
          Action &amp; Blocking
        </label>
        <textarea
          id="shot-action"
          rows={3}
          value={frame.actionDescription}
          maxLength={BLUEPRINT_LIMITS.ACTION_MAX}
          disabled={readOnly}
          onChange={(e) => onUpdate({ actionDescription: e.target.value })}
          placeholder="Subject blocking, lighting, visual beat..."
          className={`${inputBase} resize-y leading-relaxed`}
        />
      </div>

      {/* Dialogue / Voiceover */}
      <div>
        <label htmlFor="shot-dialogue" className={labelBase}>
          Dialogue / Voiceover
        </label>
        <textarea
          id="shot-dialogue"
          rows={2}
          value={frame.dialogue}
          maxLength={BLUEPRINT_LIMITS.DIALOGUE_MAX}
          disabled={readOnly}
          onChange={(e) => onUpdate({ dialogue: e.target.value })}
          placeholder="CHARACTER: Spoken lines or VO..."
          className={`${inputBase} resize-y leading-relaxed`}
        />
      </div>

      {/* Audio / SFX */}
      <div>
        <label htmlFor="shot-audio" className={labelBase}>
          Audio, Music &amp; SFX
        </label>
        <textarea
          id="shot-audio"
          rows={2}
          value={frame.audioNotes}
          maxLength={BLUEPRINT_LIMITS.AUDIO_MAX}
          disabled={readOnly}
          onChange={(e) => onUpdate({ audioNotes: e.target.value })}
          placeholder="Room tone, foley, score..."
          className={`${inputBase} resize-y leading-relaxed`}
        />
      </div>
    </div>
  );
};
