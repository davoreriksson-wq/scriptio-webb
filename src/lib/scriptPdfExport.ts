import { jsPDF } from 'jspdf';
import {
  formatMinutes,
  isLeftAlignedTransition,
  sanitizeSceneDurationMin,
  type Screenplay,
  type ScreenplayPdfOptions,
} from '../types/screenplay';
import type { StoryboardFrame } from '../types/storyboard';

/**
 * Industry-standard screenplay PDF exporter following Screenplay.com Basic Screenplay Format:
 * - Paper: US Letter (8.5" x 11") default, or A4
 * - Font: 12pt Courier ONLY (6 lines/inch = 4.2333mm line height, 10 chars/inch)
 * - Margins: 1.5" left (38.1mm), 1.0" right/top/bottom (25.4mm)
 * - Page Numbers: Top-right at 0.5" from top edge, flush right (7.5"), followed by a period (2.), omitted on Title Page and Page 1
 * - Element indents from left page edge (US Letter):
 *   - Scene Heading / Action / Shot: 1.5" left, 7.5" right (6.0" width)
 *   - Character: 3.7" left (ALL CAPS)
 *   - Parenthetical: 3.1" left, 5.5" right (2.4" width), wrapped in (...)
 *   - Dialogue: 2.5" left, 6.0" right (3.5" width)
 *   - Transition: Flush right at 7.5" (ALL CAPS), except FADE IN: flush left at 1.5"
 * - Page Breaks: Splits long dialogue across pages with (MORE) and CHARACTER (CONT'D)
 */
const MM_PER_INCH = 25.4;
const LINE_HEIGHT_MM = MM_PER_INCH / 6; // Exact 6 lines per inch (4.2333mm)

function findBestDialogueSplit(lines: string[], maxLinesOnPage: number): number {
  const limit = Math.min(lines.length - 1, maxLinesOnPage);
  // Prefer breaking at the end of a sentence when at least 2 lines fit
  for (let i = limit; i >= 2; i--) {
    const candidate = lines[i - 1].trim();
    if (/[.!?]["')\]]*$/.test(candidate)) {
      return i;
    }
  }
  return limit;
}

function buildScreenplayPdf(
  script: Screenplay,
  options: ScreenplayPdfOptions,
  linkedShotsByScene?: Record<string, StoryboardFrame[]>
): { doc: jsPDF; fileName: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: options.paperSize,
    compress: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const marginLeft = 1.5 * MM_PER_INCH; // 38.1mm
  const marginRight = 1.0 * MM_PER_INCH; // 25.4mm
  const marginTop = 1.0 * MM_PER_INCH; // 25.4mm
  const marginBottom = 1.0 * MM_PER_INCH; // 25.4mm
  const rightEdge = pageW - marginRight;
  const contentWidth = rightEdge - marginLeft;
  const firstBaselineY = marginTop + LINE_HEIGHT_MM * 0.78;
  const bottomLimitY = pageH - marginBottom;

  // Scale horizontal indents proportionally if paper is narrower than US Letter (e.g. A4)
  const scaleFactor = Math.min(1, contentWidth / (6.0 * MM_PER_INCH));
  const xAction = marginLeft;
  const wAction = contentWidth;
  const xDialogue = marginLeft + 1.0 * MM_PER_INCH * scaleFactor; // 2.5" from left edge
  const wDialogue = 3.5 * MM_PER_INCH * scaleFactor; // 2.5" -> 6.0"
  const xParen = marginLeft + 1.6 * MM_PER_INCH * scaleFactor; // 3.1" from left edge
  const wParen = 2.4 * MM_PER_INCH * scaleFactor; // 3.1" -> 5.5"
  const xCharacter = marginLeft + 2.2 * MM_PER_INCH * scaleFactor; // 3.7" from left edge
  const wCharacter = Math.max(40, rightEdge - xCharacter);

  const resetBodyFont = (style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('courier', style);
    doc.setFontSize(12);
    doc.setTextColor(0, 0, 0);
  };

  resetBodyFont('normal');

  // Standard Spec-Script Title Page (strictly 12pt Courier, unnumbered, no logline/graphics)
  if (options.includeTitlePage) {
    const centerX = pageW / 2;
    let titleY = pageH * 0.36;

    const titleLines = doc.splitTextToSize(
      (script.title || 'UNTITLED SCREENPLAY').toUpperCase(),
      contentWidth
    ) as string[];
    titleLines.forEach((line) => {
      doc.text(line, centerX, titleY, { align: 'center' });
      titleY += LINE_HEIGHT_MM;
    });

    titleY += LINE_HEIGHT_MM * 2;
    doc.text('Written by', centerX, titleY, { align: 'center' });
    titleY += LINE_HEIGHT_MM * 2;
    doc.text(script.author?.trim() || 'Screenwriter', centerX, titleY, { align: 'center' });

    // Contact details in bottom-left corner (1.5" left margin, 12pt Courier)
    const contactRaw = script.contact?.trim() || '';
    const contactLines = contactRaw
      ? (doc.splitTextToSize(contactRaw, contentWidth * 0.55) as string[]).slice(0, 5)
      : [];
    if (contactLines.length > 0) {
      const contactStartY = bottomLimitY - (contactLines.length - 1) * LINE_HEIGHT_MM;
      contactLines.forEach((line, idx) => {
        doc.text(line, marginLeft, contactStartY + idx * LINE_HEIGHT_MM);
      });
    }

    // Optional draft label in bottom-right corner (12pt Courier)
    const draftLine = script.draftLabel?.trim() || '';
    if (draftLine) {
      doc.text(draftLine, rightEdge, bottomLimitY, { align: 'right' });
    }

    doc.addPage();
    resetBodyFont('normal');
  }

  let scriptPageNumber = 1;
  let cursorY = firstBaselineY;
  let sceneNumber = 0;
  let lastSpeakerInScene = '';
  let currentSpeakerBase = '';
  let hadInterveningAction = false;

  const isTopOfPage = () => cursorY <= firstBaselineY + 0.1;

  const remainingLinesOnPage = () =>
    Math.max(0, Math.floor((bottomLimitY - cursorY + 0.2) / LINE_HEIGHT_MM) + 1);

  const drawPageNumber = () => {
    if (!options.includePageNumbers || scriptPageNumber < 2) return;
    resetBodyFont('normal');
    // 0.5" from top edge, flush against right margin, followed by a period
    const pageNumY = 0.5 * MM_PER_INCH + LINE_HEIGHT_MM * 0.65;
    doc.text(`${scriptPageNumber}.`, rightEdge, pageNumY, { align: 'right' });
  };

  const startNewPage = () => {
    doc.addPage();
    scriptPageNumber += 1;
    cursorY = firstBaselineY;
    drawPageNumber();
  };

  const ensureSpace = (neededLines: number) => {
    if (cursorY + (neededLines - 1) * LINE_HEIGHT_MM > bottomLimitY + 0.2) {
      startNewPage();
    }
  };

  const elements = script.elements;
  const useBoldHeadings = Boolean(options.boldSceneHeadings);
  const useAutoContd = options.autoContd !== false;
  const usePageBreakContd = options.pageBreakContd !== false;

  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    const rawText = el.text.trim();
    if (!rawText && el.type !== 'scene_heading') continue;

    // Find nearest previous non-empty element type for accurate spacing
    let prevType: Screenplay['elements'][number]['type'] | null = null;
    for (let p = i - 1; p >= 0; p--) {
      if (elements[p].text.trim() || elements[p].type === 'scene_heading') {
        prevType = elements[p].type;
        break;
      }
    }

    // Standard vertical spacing before element (single-spaced within blocks)
    let spaceBeforeLines = 0;
    if (!isTopOfPage()) {
      if (el.type === 'scene_heading') {
        spaceBeforeLines = 2;
      } else if (el.type === 'parenthetical') {
        spaceBeforeLines = prevType === 'character' || prevType === 'dialogue' ? 0 : 1;
      } else if (el.type === 'dialogue') {
        spaceBeforeLines = prevType === 'character' || prevType === 'parenthetical' ? 0 : 1;
      } else {
        spaceBeforeLines = 1;
      }
    }

    let text = rawText;
    let x = xAction;
    let width = wAction;
    let fontStyle: 'normal' | 'bold' = 'normal';
    let align: 'left' | 'right' = 'left';

    switch (el.type) {
      case 'scene_heading':
        sceneNumber += 1;
        lastSpeakerInScene = '';
        currentSpeakerBase = '';
        hadInterveningAction = false;
        text = (rawText || `SCENE ${sceneNumber}`).toUpperCase();
        fontStyle = useBoldHeadings ? 'bold' : 'normal';
        break;
      case 'character': {
        const upperChar = rawText.toUpperCase();
        const baseName = upperChar.replace(/\s*\([^)]*\)\s*$/g, '').trim();
        const alreadyHasExt = /\([^)]*\)$/.test(upperChar);
        if (
          useAutoContd &&
          baseName &&
          baseName === lastSpeakerInScene &&
          hadInterveningAction &&
          !alreadyHasExt
        ) {
          text = `${upperChar} (CONT'D)`;
        } else {
          text = upperChar;
        }
        lastSpeakerInScene = baseName;
        currentSpeakerBase = baseName || upperChar;
        hadInterveningAction = false;
        x = xCharacter;
        width = wCharacter;
        break;
      }
      case 'parenthetical': {
        const inner = rawText.replace(/^\(+|\)+$/g, '').trim();
        text = `(${inner})`;
        x = xParen;
        width = wParen;
        break;
      }
      case 'dialogue':
        x = xDialogue;
        width = wDialogue;
        break;
      case 'transition':
        hadInterveningAction = true;
        currentSpeakerBase = '';
        text = rawText.toUpperCase();
        if (isLeftAlignedTransition(text)) {
          align = 'left';
          x = xAction;
          width = wAction;
        } else {
          align = 'right';
          x = rightEdge;
          width = contentWidth * 0.5;
        }
        break;
      case 'shot':
        hadInterveningAction = true;
        currentSpeakerBase = '';
        text = rawText.toUpperCase();
        fontStyle = useBoldHeadings ? 'bold' : 'normal';
        break;
      case 'action':
      default:
        hadInterveningAction = true;
        currentSpeakerBase = '';
        break;
    }

    const sceneDur =
      el.type === 'scene_heading' && options.includeSceneDurations
        ? sanitizeSceneDurationMin(el.durationMin)
        : undefined;
    const sceneDurLabel = sceneDur !== undefined ? `[${formatMinutes(sceneDur)}]` : '';

    if (sceneDurLabel) {
      resetBodyFont('normal');
      const durReserve = doc.getTextWidth(sceneDurLabel) + 4;
      width = Math.max(40, wAction - durReserve);
    }

    resetBodyFont(fontStyle);
    const wrapped = doc.splitTextToSize(text, width) as string[];

    // Orphan prevention:
    // - Scene Heading: keep with at least 2 lines of following content
    // - Character: keep with at least 2 lines of dialogue/parenthetical (plus room for (MORE) if split)
    // - Parenthetical: keep with at least 1 line of following dialogue
    const orphanLookaheadLines =
      el.type === 'scene_heading'
        ? 3
        : el.type === 'character'
        ? 3
        : el.type === 'parenthetical'
        ? 2
        : 0;

    const neededBeforeStart = spaceBeforeLines + wrapped.length + orphanLookaheadLines;
    if (
      el.type !== 'dialogue' &&
      !isTopOfPage() &&
      cursorY + (neededBeforeStart - 1) * LINE_HEIGHT_MM > bottomLimitY + 0.2
    ) {
      startNewPage();
      spaceBeforeLines = 0;
    } else if (
      el.type === 'dialogue' &&
      !isTopOfPage() &&
      cursorY + (spaceBeforeLines + Math.min(2, wrapped.length) - 1) * LINE_HEIGHT_MM >
        bottomLimitY + 0.2
    ) {
      // Not enough room for even 2 lines of dialogue on current page
      if (usePageBreakContd && currentSpeakerBase && prevType === 'parenthetical') {
        doc.text('(MORE)', xCharacter, cursorY);
        startNewPage();
        doc.text(`${currentSpeakerBase} (CONT'D)`, xCharacter, cursorY);
        cursorY += LINE_HEIGHT_MM;
        spaceBeforeLines = 0;
      } else {
        startNewPage();
        spaceBeforeLines = 0;
      }
    }

    cursorY += spaceBeforeLines * LINE_HEIGHT_MM;

    // Optional shooting-script scene numbers in left & right margins
    if (el.type === 'scene_heading' && options.includeSceneNumbers) {
      resetBodyFont(fontStyle);
      doc.text(String(sceneNumber), marginLeft - 10, cursorY);
      doc.text(String(sceneNumber), rightEdge + 6, cursorY);
    }

    resetBodyFont(fontStyle);

    // Dialogue rendering with industry-standard (MORE) / CHARACTER (CONT'D) page breaks
    if (el.type === 'dialogue' && usePageBreakContd && currentSpeakerBase) {
      let remaining = [...wrapped];
      while (remaining.length > 0) {
        const avail = remainingLinesOnPage();
        if (remaining.length <= avail) {
          for (const line of remaining) {
            doc.text(line, x, cursorY);
            cursorY += LINE_HEIGHT_MM;
          }
          break;
        }

        // Reserve 1 line at bottom for (MORE)
        const maxBeforeMore = avail - 1;
        if (maxBeforeMore >= 2) {
          const splitAt = findBestDialogueSplit(remaining, maxBeforeMore);
          const chunk = remaining.slice(0, splitAt);
          for (const line of chunk) {
            doc.text(line, x, cursorY);
            cursorY += LINE_HEIGHT_MM;
          }
          doc.text('(MORE)', xCharacter, cursorY);
          startNewPage();
          doc.text(`${currentSpeakerBase} (CONT'D)`, xCharacter, cursorY);
          cursorY += LINE_HEIGHT_MM;
          remaining = remaining.slice(splitAt);
        } else {
          // Too close to bottom to split cleanly: break now with (MORE) + (CONT'D)
          if (avail >= 1) {
            doc.text('(MORE)', xCharacter, cursorY);
          }
          startNewPage();
          doc.text(`${currentSpeakerBase} (CONT'D)`, xCharacter, cursorY);
          cursorY += LINE_HEIGHT_MM;
        }
      }
    } else {
      for (let lineIdx = 0; lineIdx < wrapped.length; lineIdx++) {
        ensureSpace(1);
        if (align === 'right') {
          doc.text(wrapped[lineIdx], rightEdge, cursorY, { align: 'right' });
        } else {
          doc.text(wrapped[lineIdx], x, cursorY);
        }
        if (lineIdx === 0 && sceneDurLabel) {
          resetBodyFont('normal');
          doc.text(sceneDurLabel, rightEdge, cursorY, { align: 'right' });
          resetBodyFont(fontStyle);
        }
        cursorY += LINE_HEIGHT_MM;
      }
    }

    // Optional storyboard cross-reference note right under Scene Heading (only if toggled on)
    if (
      el.type === 'scene_heading' &&
      options.includeLinkedShotTags &&
      linkedShotsByScene &&
      linkedShotsByScene[el.id] &&
      linkedShotsByScene[el.id].length > 0
    ) {
      const linkedShots = linkedShotsByScene[el.id];
      const tagSummary = linkedShots
        .map((s) => `#${String(s.order + 1).padStart(2, '0')} ${s.shotSize} ${s.title}`)
        .join(' · ');
      resetBodyFont('normal');
      const refLines = doc.splitTextToSize(`[Storyboard: ${tagSummary}]`, wAction) as string[];
      refLines.slice(0, 2).forEach((line) => {
        ensureSpace(1);
        doc.text(line, xAction, cursorY);
        cursorY += LINE_HEIGHT_MM;
      });
    }
  }

  const safeSlug = (script.title || 'screenplay')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  return {
    doc,
    fileName: `${safeSlug || 'screenplay'}-screenplay.pdf`,
  };
}

export function exportScreenplayToPdf(
  script: Screenplay,
  options: ScreenplayPdfOptions,
  linkedShotsByScene?: Record<string, StoryboardFrame[]>
): void {
  const { doc, fileName } = buildScreenplayPdf(script, options, linkedShotsByScene);
  doc.save(fileName);
}

export function generateScreenplayPdfBlob(
  script: Screenplay,
  options: ScreenplayPdfOptions,
  linkedShotsByScene?: Record<string, StoryboardFrame[]>
): { blob: Blob; fileName: string } {
  const { doc, fileName } = buildScreenplayPdf(script, options, linkedShotsByScene);
  return {
    blob: doc.output('blob'),
    fileName,
  };
}
