import {
  createScreenplayElement,
  isLeftAlignedTransition,
  sanitizeScreenplayElements,
  SCREENPLAY_LIMITS,
  type Screenplay,
  type ScreenplayElement,
  type ScreenplayElementType,
} from '../types/screenplay';

export interface ImportedScreenplayDraft {
  title: string;
  author: string;
  draftLabel: string;
  contact: string;
  logline: string;
  elements: ScreenplayElement[];
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function makeSlug(title: string): string {
  return (
    (title || 'screenplay')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'screenplay'
  );
}

function downloadTextFile(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const FDX_TYPE_BY_ELEMENT: Record<ScreenplayElementType, string> = {
  scene_heading: 'Scene Heading',
  action: 'Action',
  character: 'Character',
  parenthetical: 'Parenthetical',
  dialogue: 'Dialogue',
  transition: 'Transition',
  shot: 'Shot',
};

function mapFdxTypeToElement(fdxType: string): ScreenplayElementType {
  const normalized = fdxType.trim().toLowerCase();
  if (normalized === 'scene heading' || normalized === 'slugline') return 'scene_heading';
  if (normalized === 'character') return 'character';
  if (normalized === 'parenthetical') return 'parenthetical';
  if (normalized === 'dialogue') return 'dialogue';
  if (normalized === 'transition') return 'transition';
  if (normalized === 'shot') return 'shot';
  return 'action';
}

/**
 * Generates a Final Draft (.fdx) XML document compatible with Final Draft,
 * Fade In, WriterDuet, Highland, and Beat.
 */
export function buildFinalDraftXml(script: Screenplay): string {
  const paragraphsXml: string[] = [];

  for (const el of script.elements) {
    const fdxType = FDX_TYPE_BY_ELEMENT[el.type] || 'Action';
    let text = el.text;
    if (el.type === 'scene_heading' || el.type === 'character' || el.type === 'transition' || el.type === 'shot') {
      text = text.toUpperCase();
    } else if (el.type === 'parenthetical' && text.trim()) {
      const t = text.trim();
      text = t.startsWith('(') && t.endsWith(')') ? t : `(${t.replace(/^\(|\)$/g, '')})`;
    }

    const lines = text.split('\n');
    const textNodes = lines
      .map((line, idx) => `<Text>${escapeXml(line)}${idx < lines.length - 1 ? '&#10;' : ''}</Text>`)
      .join('');

    const scenePropsXml =
      el.type === 'scene_heading' && (el.synopsis?.trim() || el.note?.trim())
        ? `<SceneProperties Title="${escapeXml((el.synopsis || '').trim())}">${
            el.note?.trim()
              ? `<Summary><Paragraph><Text>${escapeXml(el.note.trim())}</Text></Paragraph></Summary>`
              : ''
          }</SceneProperties>`
        : '';

    paragraphsXml.push(
      `    <Paragraph Type="${escapeXml(fdxType)}">${scenePropsXml}${textNodes}</Paragraph>`
    );
  }

  const titleXml = escapeXml((script.title || 'UNTITLED SCREENPLAY').toUpperCase());
  const authorXml = escapeXml(script.author || 'Writer');
  const draftXml = escapeXml(script.draftLabel || '');
  const contactLinesXml = (script.contact || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<Paragraph Alignment="Left"><Text>${escapeXml(line)}</Text></Paragraph>`)
    .join('\n      ');

  return `<?xml version="1.0" encoding="UTF-8" standalone="no" ?>
<FinalDraft DocumentType="Script" Template="No" Version="5">
  <PageLayout BackgroundColor="#FFFFFFFFFFFF" BottomMargin="72" BreakDialogueAndActionAtSentences="Yes" DocumentLeading="Normal" FooterMargin="36" ForegroundColor="#000000000000" HeaderMargin="36" InvisiblesColor="#808080808080" TopMargin="72" UsesSmartQuotes="No">
    <AutoCastList AddParentheses="Yes" AutomaticallyGenerate="Yes" CastListElement="Cast List"/>
  </PageLayout>
  <TitlePage>
    <Content>
      <Paragraph Alignment="Center">
        <Text>${titleXml}</Text>
      </Paragraph>
      <Paragraph Alignment="Center">
        <Text>Written by</Text>
      </Paragraph>
      <Paragraph Alignment="Center">
        <Text>${authorXml}</Text>
      </Paragraph>
      ${contactLinesXml}
      ${
        draftXml
          ? `<Paragraph Alignment="Right"><Text>${draftXml}</Text></Paragraph>`
          : ''
      }
    </Content>
  </TitlePage>
  <Content>
${paragraphsXml.join('\n')}
  </Content>
</FinalDraft>
`;
}

export function exportScreenplayToFdx(script: Screenplay): void {
  const xml = buildFinalDraftXml(script);
  downloadTextFile(xml, `${makeSlug(script.title)}.fdx`, 'application/xml;charset=utf-8');
}

/**
 * Generates an open-standard Fountain (.fountain) plain-text screenplay.
 */
export function buildFountainText(script: Screenplay): string {
  const headerLines: string[] = [];
  headerLines.push(`Title: ${script.title || 'Untitled Screenplay'}`);
  headerLines.push(`Credit: Written by`);
  headerLines.push(`Author: ${script.author || 'Writer'}`);
  if (script.draftLabel?.trim()) {
    headerLines.push(`Draft date: ${script.draftLabel.trim()}`);
  }
  if (script.contact?.trim()) {
    headerLines.push(`Contact: ${script.contact.trim()}`);
  }
  if (script.logline?.trim()) {
    headerLines.push(`Notes: ${script.logline.trim()}`);
  }

  const bodyChunks: string[] = [];
  const elements = script.elements;

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const raw = el.text.trim();
    if (!raw && el.type !== 'scene_heading') continue;
    const prevType = i > 0 ? elements[i - 1].type : null;

    if (el.type === 'scene_heading') {
      const heading = (raw || 'INT. LOCATION - DAY').toUpperCase();
      const needsForcedDot = !/^(INT\.|EXT\.|INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.)/i.test(heading);
      const formatted = needsForcedDot ? `.${heading}` : heading;
      const lines = [formatted];
      if (el.synopsis?.trim()) {
        lines.push(`= ${el.synopsis.trim()}`);
      }
      if (el.note?.trim()) {
        lines.push(`[[${el.note.trim()}]]`);
      }
      bodyChunks.push((bodyChunks.length > 0 ? '\n' : '') + lines.join('\n'));
    } else if (el.type === 'character') {
      const upper = raw.toUpperCase();
      bodyChunks.push(`\n${upper}`);
    } else if (el.type === 'parenthetical') {
      const paren =
        raw.startsWith('(') && raw.endsWith(')') ? raw : `(${raw.replace(/^\(|\)$/g, '')})`;
      const prefix = prevType === 'character' || prevType === 'dialogue' ? '' : '\n';
      bodyChunks.push(`${prefix}${paren}`);
    } else if (el.type === 'dialogue') {
      const prefix = prevType === 'character' || prevType === 'parenthetical' ? '' : '\n';
      bodyChunks.push(`${prefix}${raw}`);
    } else if (el.type === 'transition') {
      const upper = raw.toUpperCase();
      if (isLeftAlignedTransition(upper)) {
        bodyChunks.push(`\n${upper}`);
      } else {
        const formatted = upper.endsWith('TO:') ? upper : `> ${upper}`;
        bodyChunks.push(`\n${formatted}`);
      }
    } else if (el.type === 'shot') {
      bodyChunks.push(`\n.${raw.toUpperCase()}`);
    } else {
      bodyChunks.push(`\n${raw}`);
    }
  }

  return `${headerLines.join('\n')}\n\n${bodyChunks.join('\n').trim()}\n`;
}

export function exportScreenplayToFountain(script: Screenplay): void {
  const text = buildFountainText(script);
  downloadTextFile(text, `${makeSlug(script.title)}.fountain`, 'text/plain;charset=utf-8');
}

/**
 * Parses a Final Draft (.fdx) XML file into a Scriptio: Screenplay & Storyboard draft.
 */
export function parseFinalDraftXml(xmlText: string, fallbackTitle: string): ImportedScreenplayDraft {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parseError = doc.querySelector('parsererror');
  if (parseError) {
    throw new Error('Could not parse .fdx XML file.');
  }

  let title = fallbackTitle;
  let author = 'Writer';
  let draftLabel = 'Imported FDX';
  let contact = '';

  // Extract basic title page strings if available
  const titlePageParagraphs = Array.from(doc.querySelectorAll('TitlePage > Content > Paragraph'));
  const titleStrings = titlePageParagraphs
    .map((p) =>
      Array.from(p.querySelectorAll('Text'))
        .map((t) => t.textContent || '')
        .join('')
        .trim()
    )
    .filter(Boolean);

  if (titleStrings.length > 0) {
    title = titleStrings[0].slice(0, SCREENPLAY_LIMITS.TITLE_MAX);
    const writtenByIdx = titleStrings.findIndex((s) => /^written by$/i.test(s) || /^by$/i.test(s));
    if (writtenByIdx >= 0 && titleStrings[writtenByIdx + 1]) {
      author = titleStrings[writtenByIdx + 1].slice(0, SCREENPLAY_LIMITS.AUTHOR_MAX);
    }
    const lastLine = titleStrings[titleStrings.length - 1];
    if (lastLine && (lastLine.includes('@') || /\d{3}/.test(lastLine))) {
      contact = lastLine.slice(0, SCREENPLAY_LIMITS.CONTACT_MAX);
    }
  }

  // Main script content paragraphs (direct children of root FinalDraft > Content)
  const rootContent = doc.querySelector('FinalDraft > Content') || doc.querySelector('Content');
  const paragraphs = rootContent
    ? Array.from(rootContent.children).filter((el) => el.tagName === 'Paragraph')
    : [];

  const elements: ScreenplayElement[] = [];

  for (const p of paragraphs) {
    const fdxType = p.getAttribute('Type') || 'Action';
    const elType = mapFdxTypeToElement(fdxType);
    const textNodes = Array.from(p.children).filter((c) => c.tagName === 'Text');
    const combinedText = textNodes.map((t) => t.textContent || '').join('').trim();

    if (!combinedText && elType !== 'scene_heading') continue;

    const created = createScreenplayElement(elType, combinedText);
    const sceneProps = Array.from(p.children).find((c) => c.tagName === 'SceneProperties');
    if (sceneProps) {
      const synTitle = sceneProps.getAttribute('Title')?.trim();
      if (synTitle) created.synopsis = synTitle.slice(0, SCREENPLAY_LIMITS.SYNOPSIS_MAX);
      const summaryText = sceneProps.querySelector('Summary')?.textContent?.trim();
      if (summaryText) created.note = summaryText.slice(0, SCREENPLAY_LIMITS.NOTE_MAX);
    }

    elements.push(created);
  }

  if (elements.length === 0) {
    elements.push(createScreenplayElement('scene_heading', 'INT. '));
    elements.push(createScreenplayElement('action', ''));
  }

  return {
    title: title || fallbackTitle || 'Imported Screenplay',
    author,
    draftLabel,
    contact,
    logline: '',
    elements: sanitizeScreenplayElements(elements),
  };
}

/**
 * Parses a Fountain (.fountain) or plain-text screenplay file into a Scriptio: Screenplay & Storyboard draft.
 */
export function parseFountainText(rawText: string, fallbackTitle: string): ImportedScreenplayDraft {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');

  let title = fallbackTitle;
  let author = 'Writer';
  let draftLabel = 'Imported Draft';
  let contact = '';
  let logline = '';

  // Parse optional Fountain title-page metadata block at top of file
  let idx = 0;
  const metaPattern = /^(Title|Credit|Author|Authors|Source|Draft date|Contact|Notes)\s*:\s*(.*)$/i;
  let sawMeta = false;
  while (idx < lines.length) {
    const line = lines[idx];
    if (!line.trim()) {
      if (sawMeta) {
        idx += 1;
        break;
      }
      idx += 1;
      continue;
    }
    const match = line.match(metaPattern);
    if (!match) break;
    sawMeta = true;
    const key = match[1].toLowerCase();
    const val = match[2].trim();
    if (key === 'title' && val) title = val.slice(0, SCREENPLAY_LIMITS.TITLE_MAX);
    else if ((key === 'author' || key === 'authors') && val)
      author = val.slice(0, SCREENPLAY_LIMITS.AUTHOR_MAX);
    else if (key === 'draft date' && val)
      draftLabel = val.slice(0, SCREENPLAY_LIMITS.DRAFT_LABEL_MAX);
    else if (key === 'contact' && val) contact = val.slice(0, SCREENPLAY_LIMITS.CONTACT_MAX);
    else if (key === 'notes' && val) logline = val.slice(0, SCREENPLAY_LIMITS.LOGLINE_MAX);
    idx += 1;
  }

  const elements: ScreenplayElement[] = [];
  let inDialogueBlock = false;

  const isSceneHeadingLine = (line: string) =>
    /^(INT\.|EXT\.|INT\.\/EXT\.|EXT\.\/INT\.|I\/E\.|EST\.)\s/i.test(line) ||
    (/^\.[A-Z0-9]/.test(line) && !line.startsWith('..'));

  const isTransitionLine = (line: string) =>
    (/^>\s*/.test(line) && !line.endsWith('<')) ||
    (/^[A-Z0-9\s]+TO:$/.test(line) && line.length <= 40);

  const isCharacterCue = (line: string, prevBlank: boolean, nextLine: string) => {
    if (!prevBlank || !nextLine.trim()) return false;
    if (line.startsWith('@')) return true;
    if (line.length > 48) return false;
    if (isSceneHeadingLine(line) || isTransitionLine(line)) return false;
    const stripped = line.replace(/\^$/, '').trim();
    return /^[A-Z0-9][A-Z0-9\s.'-]*(\s*\([^)]+\))?$/.test(stripped) && /[A-Z]/.test(stripped);
  };

  let prevWasBlank = true;

  for (; idx < lines.length; idx++) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      prevWasBlank = true;
      inDialogueBlock = false;
      continue;
    }

    // Fountain synopsis line (= Synopsis) attached to preceding scene heading
    if (trimmed.startsWith('=') && !trimmed.startsWith('===')) {
      const syn = trimmed.replace(/^=+\s*/, '').trim();
      const lastScene = [...elements].reverse().find((e) => e.type === 'scene_heading');
      if (lastScene && syn) {
        lastScene.synopsis = syn.slice(0, SCREENPLAY_LIMITS.SYNOPSIS_MAX);
      }
      continue;
    }

    // Fountain note [[note]] attached to preceding scene heading
    const noteMatch = trimmed.match(/^\[\[(.+)\]\]$/);
    if (noteMatch) {
      const lastScene = [...elements].reverse().find((e) => e.type === 'scene_heading');
      if (lastScene) {
        lastScene.note = noteMatch[1].trim().slice(0, SCREENPLAY_LIMITS.NOTE_MAX);
      }
      continue;
    }

    // Section headers (# Act I) skipped cleanly
    if (trimmed.startsWith('#')) {
      continue;
    }

    const nextLine = idx + 1 < lines.length ? lines[idx + 1] : '';

    if (isSceneHeadingLine(trimmed)) {
      const cleaned = trimmed.startsWith('.') ? trimmed.slice(1).trim() : trimmed;
      elements.push(createScreenplayElement('scene_heading', cleaned.toUpperCase()));
      inDialogueBlock = false;
    } else if (isTransitionLine(trimmed)) {
      const cleaned = trimmed.replace(/^>\s*/, '').trim();
      elements.push(createScreenplayElement('transition', cleaned.toUpperCase()));
      inDialogueBlock = false;
    } else if (inDialogueBlock) {
      if (trimmed.startsWith('(') && trimmed.endsWith(')')) {
        elements.push(createScreenplayElement('parenthetical', trimmed));
      } else {
        const last = elements[elements.length - 1];
        if (last && last.type === 'dialogue') {
          last.text = `${last.text}\n${trimmed}`;
        } else {
          elements.push(createScreenplayElement('dialogue', trimmed));
        }
      }
    } else if (isCharacterCue(trimmed, prevWasBlank, nextLine)) {
      const cleaned = trimmed.replace(/^@/, '').replace(/\^$/, '').trim();
      elements.push(createScreenplayElement('character', cleaned.toUpperCase()));
      inDialogueBlock = true;
    } else {
      const last = elements[elements.length - 1];
      if (!prevWasBlank && last && last.type === 'action') {
        last.text = `${last.text}\n${trimmed}`;
      } else {
        elements.push(createScreenplayElement('action', trimmed));
      }
    }

    prevWasBlank = false;
  }

  if (elements.length === 0) {
    elements.push(createScreenplayElement('scene_heading', 'INT. '));
    elements.push(createScreenplayElement('action', ''));
  }

  return {
    title: title || fallbackTitle || 'Imported Screenplay',
    author,
    draftLabel,
    contact,
    logline,
    elements: sanitizeScreenplayElements(elements),
  };
}

/**
 * Auto-detects .fdx vs .fountain/.txt and parses into a Scriptio: Screenplay & Storyboard draft.
 */
export function parseImportedScreenplayFile(
  fileName: string,
  content: string
): ImportedScreenplayDraft {
  const baseName = fileName.replace(/\.(fdx|fountain|txt)$/i, '').replace(/[-_]+/g, ' ').trim();
  const fallbackTitle = baseName || 'Imported Screenplay';

  if (/\.fdx$/i.test(fileName) || content.trimStart().startsWith('<?xml') || content.includes('<FinalDraft')) {
    return parseFinalDraftXml(content, fallbackTitle);
  }
  return parseFountainText(content, fallbackTitle);
}
