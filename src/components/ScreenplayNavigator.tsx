import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Clapperboard,
  Clock,
  Film,
  MapPin,
  Plus,
  Search,
  StickyNote,
  Users,
  X,
} from 'lucide-react';
import {
  formatMinutes,
  type ScreenplaySceneSummary,
  type ScreenplayStats,
} from '../types/screenplay';

interface ScreenplayNavigatorProps {
  isOpen: boolean;
  scenes: ScreenplaySceneSummary[];
  stats: ScreenplayStats;
  activeSceneId: string | null;
  linkedShotCountByScene: Record<string, number>;
  showSceneDurations?: boolean;
  onSelectScene: (sceneId: string) => void;
  onSelectElement: (elementId: string) => void;
  onAddScene: () => void;
  onClose: () => void;
}

type NavigatorTab = 'scenes' | 'cast' | 'stats';

export const ScreenplayNavigator: React.FC<ScreenplayNavigatorProps> = ({
  isOpen,
  scenes,
  stats,
  activeSceneId,
  linkedShotCountByScene,
  showSceneDurations = true,
  onSelectScene,
  onSelectElement,
  onAddScene,
  onClose,
}) => {
  const [tab, setTab] = useState<NavigatorTab>('scenes');
  const [query, setQuery] = useState('');
  const [expandedCharacter, setExpandedCharacter] = useState<string | null>(null);

  const sceneById = useMemo(() => {
    const map: Record<string, ScreenplaySceneSummary> = {};
    scenes.forEach((s) => {
      map[s.id] = s;
    });
    return map;
  }, [scenes]);

  const filteredScenes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return scenes;
    return scenes.filter(
      (s) =>
        s.heading.toLowerCase().includes(q) ||
        s.synopsis.toLowerCase().includes(q) ||
        s.previewText.toLowerCase().includes(q) ||
        String(s.sceneNumber) === q
    );
  }, [scenes, query]);

  const filteredCharacters = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stats.characters;
    return stats.characters.filter((c) => c.name.toLowerCase().includes(q));
  }, [stats.characters, query]);

  if (!isOpen) return null;

  const totalActionDialogue = Math.max(1, stats.actionWords + stats.dialogueWords);
  const dialoguePct = Math.round((stats.dialogueWords / totalActionDialogue) * 100);
  const actionPct = 100 - dialoguePct;

  const handleJumpScene = (sceneId: string) => {
    onSelectScene(sceneId);
    if (window.innerWidth < 1024) {
      onClose();
    }
  };

  const handleJumpElement = (elementId: string) => {
    onSelectElement(elementId);
    if (window.innerWidth < 1024) {
      onClose();
    }
  };

  const panelBody = (
    <div className="flex flex-col h-full bg-[var(--md-surface-container-low)] text-[var(--md-on-surface)]">
      {/* Header + Tabs */}
      <div className="shrink-0 px-3.5 pt-3.5 pb-2.5 space-y-2.5 border-b border-[var(--md-outline-variant)]/60">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--md-on-surface-variant)]">
            Navigator
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigator"
            className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container-high)] hover:text-[var(--md-on-surface)] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          role="tablist"
          aria-label="Navigator sections"
          className="grid grid-cols-3 p-1 gap-1 rounded-full bg-[var(--md-surface-container)]"
        >
          {(
            [
              { id: 'scenes', label: 'Scenes', icon: Film },
              { id: 'cast', label: 'Cast', icon: Users },
              { id: 'stats', label: 'Stats', icon: BarChart3 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`min-h-[32px] px-2 rounded-full inline-flex items-center justify-center gap-1 text-[11px] font-bold transition-colors ${
                  active
                    ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                    : 'text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab !== 'stats' && (
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'scenes' ? 'Filter scenes...' : 'Filter characters...'}
              aria-label={tab === 'scenes' ? 'Filter scenes' : 'Filter characters'}
              className="w-full pl-8 pr-7 py-1.5 rounded-full bg-[var(--md-surface-card)] text-xs text-[var(--md-on-surface)] placeholder:text-[var(--md-on-surface-variant)]/60 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear filter"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-[var(--md-on-surface-variant)] hover:text-[var(--md-on-surface)]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-1.5">
        {tab === 'scenes' && (
          <>
            {filteredScenes.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-[var(--md-on-surface-variant)]">
                {scenes.length === 0 ? 'No scenes yet.' : 'No matching scenes.'}
              </div>
            ) : (
              filteredScenes.map((scene) => {
                const isActive = scene.id === activeSceneId;
                const linkedShots = linkedShotCountByScene[scene.id] || 0;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => handleJumpScene(scene.id)}
                    className={`w-full px-3 py-2.5 rounded-2xl text-left transition-colors space-y-1 ${
                      isActive
                        ? 'bg-[var(--md-secondary-container)] text-[var(--md-on-secondary-container)]'
                        : 'hover:bg-[var(--md-surface-container)] text-[var(--md-on-surface)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10px] tabular-nums">
                      <span
                        className={`font-bold uppercase tracking-wider ${
                          isActive ? 'text-[var(--md-primary)]' : 'text-[var(--md-on-surface-variant)]'
                        }`}
                      >
                        Scene {scene.sceneNumber}
                      </span>
                      <div className="flex items-center gap-1.5 text-[var(--md-on-surface-variant)]">
                        {scene.note && <StickyNote className="w-3 h-3" />}
                        {showSceneDurations && scene.durationMin !== undefined && (
                          <span className="inline-flex items-center gap-0.5 text-[var(--md-primary)] font-bold">
                            <Clock className="w-2.5 h-2.5" />
                            {formatMinutes(scene.durationMin)}
                          </span>
                        )}
                        {linkedShots > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-[var(--md-primary)] font-bold">
                            <Clapperboard className="w-3 h-3" />
                            {linkedShots}
                          </span>
                        )}
                        <span>p. {scene.pageNumber}</span>
                      </div>
                    </div>
                    <div className="font-screenplay text-xs font-bold leading-snug line-clamp-2">
                      {scene.heading}
                    </div>
                    {(scene.synopsis || scene.previewText) && (
                      <div className="text-[11px] text-[var(--md-on-surface-variant)] line-clamp-2 leading-snug">
                        {scene.synopsis || scene.previewText}
                      </div>
                    )}
                  </button>
                );
              })
            )}

            <div className="pt-2 px-1">
              <button
                type="button"
                onClick={() => {
                  onAddScene();
                  if (window.innerWidth < 1024) onClose();
                }}
                className="w-full min-h-[38px] px-3 py-2 rounded-full bg-[var(--md-surface-container)] hover:bg-[var(--md-surface-container-high)] text-xs font-bold text-[var(--md-on-surface)] inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Scene</span>
              </button>
            </div>
          </>
        )}

        {tab === 'cast' && (
          <>
            {filteredCharacters.length === 0 ? (
              <div className="px-3 py-8 text-center text-xs text-[var(--md-on-surface-variant)]">
                {stats.characters.length === 0
                  ? 'Add Character blocks to build your cast report.'
                  : 'No matching characters.'}
              </div>
            ) : (
              filteredCharacters.map((char) => {
                const isExpanded = expandedCharacter === char.name;
                return (
                  <div
                    key={char.name}
                    className="rounded-2xl bg-[var(--md-surface-card)] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCharacter((curr) => (curr === char.name ? null : char.name))
                      }
                      className="w-full px-3 py-2.5 text-left hover:bg-[var(--md-surface-container)] transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-screenplay text-xs font-bold text-[var(--md-on-surface)] truncate">
                          {char.name}
                        </span>
                        <span className="text-[10px] font-bold text-[var(--md-primary)] tabular-nums shrink-0">
                          {char.dialogueBlocks} {char.dialogueBlocks === 1 ? 'cue' : 'cues'}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-[var(--md-on-surface-variant)] tabular-nums">
                        {char.wordCount} words · {char.sceneIds.length}{' '}
                        {char.sceneIds.length === 1 ? 'scene' : 'scenes'}
                      </div>
                    </button>

                    {isExpanded && (
                      <div className="px-3 pb-2.5 pt-1 space-y-1 border-t border-[var(--md-outline-variant)]/50">
                        {char.sceneIds.length > 0 ? (
                          char.sceneIds.map((sceneId) => {
                            const s = sceneById[sceneId];
                            if (!s) return null;
                            return (
                              <button
                                key={sceneId}
                                type="button"
                                onClick={() => handleJumpScene(sceneId)}
                                className="w-full px-2 py-1 rounded-lg text-left text-[11px] font-screenplay text-[var(--md-on-surface-variant)] hover:bg-[var(--md-surface-container)] hover:text-[var(--md-on-surface)] truncate"
                              >
                                {s.sceneNumber}. {s.heading}
                              </button>
                            );
                          })
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleJumpElement(char.firstElementId)}
                            className="w-full px-2 py-1 rounded-lg text-left text-[11px] text-[var(--md-primary)] hover:bg-[var(--md-surface-container)]"
                          >
                            Jump to first line
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}

        {tab === 'stats' && (
          <div className="space-y-3 px-1">
            {/* Total Planned Scene Duration (User-entered minutes) */}
            <div className="p-3 rounded-2xl bg-[var(--md-surface-card)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                  Scene Duration
                </span>
                <Clock className="w-3.5 h-3.5 text-[var(--md-primary)]" />
              </div>
              <div className="mt-1 font-headline text-xl tabular-nums text-[var(--md-on-surface)]">
                {formatMinutes(stats.plannedSceneMinutes)}
              </div>
              <div className="mt-0.5 text-[10px] text-[var(--md-on-surface-variant)] tabular-nums">
                {stats.timedSceneCount} / {stats.sceneCount}{' '}
                {stats.sceneCount === 1 ? 'scene' : 'scenes'} timed
              </div>
            </div>

            {/* Core Runtime & Length */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-2xl bg-[var(--md-surface-card)]">
                <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                  Est. Runtime
                </div>
                <div className="mt-1 font-headline text-xl tabular-nums">
                  ~{stats.estimatedMinutes} min
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-[var(--md-surface-card)]">
                <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                  Pages
                </div>
                <div className="mt-1 font-headline text-xl tabular-nums">{stats.pageCount}</div>
              </div>
              <div className="p-3 rounded-2xl bg-[var(--md-surface-card)]">
                <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                  Scenes
                </div>
                <div className="mt-1 font-headline text-xl tabular-nums">{stats.sceneCount}</div>
              </div>
              <div className="p-3 rounded-2xl bg-[var(--md-surface-card)]">
                <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                  Words
                </div>
                <div className="mt-1 font-headline text-xl tabular-nums">
                  {stats.wordCount.toLocaleString()}
                </div>
              </div>
            </div>

            {/* Per-Scene Duration Breakdown */}
            {scenes.length > 0 && (
              <div className="p-3 rounded-2xl bg-[var(--md-surface-card)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                    Duration by Scene
                  </span>
                  <span className="text-[10px] font-bold text-[var(--md-primary)] tabular-nums">
                    {formatMinutes(stats.plannedSceneMinutes)}
                  </span>
                </div>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {scenes.map((scene) => (
                    <button
                      key={scene.id}
                      type="button"
                      onClick={() => handleJumpScene(scene.id)}
                      className="w-full px-2 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[var(--md-surface-container)] transition-colors"
                    >
                      <span className="font-screenplay text-[11px] text-[var(--md-on-surface)] truncate">
                        {scene.sceneNumber}. {scene.heading}
                      </span>
                      <span
                        className={`text-[10px] tabular-nums shrink-0 ${
                          scene.durationMin !== undefined
                            ? 'font-bold text-[var(--md-primary)]'
                            : 'text-[var(--md-on-surface-variant)]/60'
                        }`}
                      >
                        {scene.durationMin !== undefined ? formatMinutes(scene.durationMin) : '—'}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Action vs Dialogue Balance */}
            <div className="p-3 rounded-2xl bg-[var(--md-surface-card)] space-y-2">
              <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                <span>Action {actionPct}%</span>
                <span>Dialogue {dialoguePct}%</span>
              </div>
              <div className="h-2 rounded-full bg-[var(--md-surface-container-high)] overflow-hidden flex">
                <div
                  style={{ width: `${actionPct}%` }}
                  className="h-full bg-[var(--md-on-surface-variant)]/55 transition-all"
                />
                <div
                  style={{ width: `${dialoguePct}%` }}
                  className="h-full bg-[var(--md-primary)] transition-all"
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-[var(--md-on-surface-variant)] tabular-nums">
                <span>{stats.actionWords} words</span>
                <span>{stats.dialogueWords} words</span>
              </div>
            </div>

            {/* Scene Breakdown: INT/EXT & DAY/NIGHT */}
            <div className="p-3 rounded-2xl bg-[var(--md-surface-card)] space-y-2">
              <div className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                Scene Breakdown
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs tabular-nums">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--md-on-surface-variant)]">INT.</span>
                  <span className="font-bold">{stats.intCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--md-on-surface-variant)]">EXT.</span>
                  <span className="font-bold">{stats.extCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--md-on-surface-variant)]">DAY</span>
                  <span className="font-bold">{stats.dayCount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--md-on-surface-variant)]">NIGHT</span>
                  <span className="font-bold">{stats.nightCount}</span>
                </div>
              </div>
            </div>

            {/* Location Report */}
            {stats.locations.length > 0 && (
              <div className="p-3 rounded-2xl bg-[var(--md-surface-card)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] uppercase tracking-wider text-[var(--md-on-surface-variant)]">
                    Locations ({stats.locations.length})
                  </span>
                  <MapPin className="w-3.5 h-3.5 text-[var(--md-on-surface-variant)]" />
                </div>
                <div className="space-y-1">
                  {stats.locations.map((loc) => (
                    <button
                      key={loc.location}
                      type="button"
                      onClick={() => {
                        if (loc.sceneIds[0]) handleJumpScene(loc.sceneIds[0]);
                      }}
                      className="w-full px-2 py-1.5 rounded-xl flex items-center justify-between gap-2 text-left hover:bg-[var(--md-surface-container)] transition-colors"
                    >
                      <span className="font-screenplay text-[11px] text-[var(--md-on-surface)] truncate">
                        {loc.location}
                      </span>
                      <span className="text-[10px] font-bold text-[var(--md-on-surface-variant)] tabular-nums shrink-0">
                        {loc.sceneCount}×
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop docked sidebar */}
      <aside
        aria-label="Screenplay navigator"
        className="hidden lg:flex w-[284px] shrink-0 border-r border-[var(--md-outline-variant)]/60 overflow-hidden"
      >
        <div className="w-full h-full">{panelBody}</div>
      </aside>

      {/* Mobile & Tablet slide-over sheet */}
      <div className="lg:hidden absolute inset-0 z-40 flex">
        <div
          className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
          onClick={onClose}
          aria-hidden="true"
        />
        <aside
          aria-label="Screenplay navigator"
          className="relative z-10 w-[min(86vw,320px)] h-full shadow-2xl overflow-hidden"
        >
          {panelBody}
        </aside>
      </div>
    </>
  );
};
