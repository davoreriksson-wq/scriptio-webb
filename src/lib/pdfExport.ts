import { jsPDF } from 'jspdf';
import {
  formatDurationMinutes,
  formatTimecode,
  type PdfExportOptions,
  type Storyboard,
  type StoryboardFrame,
} from '../types/storyboard';
import { getAspectDimensions, renderFrameToDataUrl } from './sketchRenderer';

// Neutral monochrome ink palette matching screenplay PDF export (12pt Courier style)
const INK_PRIMARY: [number, number, number] = [17, 17, 17];
const INK_SECONDARY: [number, number, number] = [70, 70, 70];
const INK_MUTED: [number, number, number] = [95, 95, 95];
const FRAME_STROKE: [number, number, number] = [34, 34, 34];

function buildStoryboardPdf(
  board: Storyboard,
  frames: StoryboardFrame[],
  options: PdfExportOptions
): { doc: jsPDF; fileName: string } {
  const doc = new jsPDF({
    orientation: options.orientation,
    unit: 'mm',
    format: options.paperSize,
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const headerHeight = options.includeHeaderAndPages ? 15 : 0;

  const contentW = pageWidth - margin * 2;
  const contentH = pageHeight - margin * 2 - headerHeight;

  let cols = 2;
  let rows = 2;
  if (options.layout === '3x2') {
    cols = options.orientation === 'landscape' ? 3 : 2;
    rows = options.orientation === 'landscape' ? 2 : 3;
  } else if (options.layout === '1x2') {
    cols = 1;
    rows = 2;
  }

  const perPage = cols * rows;
  const totalPages = Math.max(1, Math.ceil(frames.length / perPage));
  const totalRuntime = frames.reduce((acc, f) => acc + (f.durationSec || 0), 0);
  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  // Precompute cumulative start timecodes
  const startTimes: number[] = [];
  let running = 0;
  for (const frame of frames) {
    startTimes.push(running);
    running += frame.durationSec || 0;
  }

  const aspectDims = getAspectDimensions(board.aspectRatio);
  const aspectRatioNum = aspectDims.width / aspectDims.height;

  const drawPageHeader = (pageIndex: number) => {
    if (!options.includeHeaderAndPages) return;

    // Page number top-right, matching screenplay PDF simplicity
    doc.setFont('courier', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...INK_PRIMARY);
    const pageLabel = `${pageIndex + 1} / ${totalPages}`;
    doc.text(pageLabel, pageWidth - margin, margin + 4, { align: 'right' });

    // Storyboard title top-left in bold Courier uppercase (matches screenplay title styling)
    doc.setFont('courier', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...INK_PRIMARY);
    const titleText = (board.title || 'UNTITLED STORYBOARD').toUpperCase();
    const maxHeaderTitleW = contentW - 24;
    const clippedHeaderTitle = (doc.splitTextToSize(titleText, maxHeaderTitleW) as string[])[0] || titleText;
    doc.text(clippedHeaderTitle, margin, margin + 4);

    // Subheader metadata in neutral Courier (no colored rule underneath)
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK_MUTED);
    const metaParts = [
      board.director ? `Director: ${board.director}` : null,
      board.aspectRatio,
      `${frames.length} ${frames.length === 1 ? 'Shot' : 'Shots'}`,
      options.includeTimecodes && totalRuntime > 0 ? formatDurationMinutes(totalRuntime) : null,
      dateStr,
    ].filter(Boolean);
    const metaLine = (doc.splitTextToSize(metaParts.join('  ·  '), contentW) as string[])[0] || '';
    doc.text(metaLine, margin, margin + 9.2);
  };

  if (frames.length === 0) {
    drawPageHeader(0);
    doc.setFont('courier', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(...INK_MUTED);
    doc.text('No frames in this storyboard yet.', margin, margin + headerHeight + 12);
  } else {
    const gapX = 8;
    const gapY = options.layout === '1x2' ? 9 : 7;
    const cellW = (contentW - gapX * (cols - 1)) / cols;
    const cellH = (contentH - gapY * (rows - 1)) / rows;

    for (let page = 0; page < totalPages; page++) {
      if (page > 0) doc.addPage();
      drawPageHeader(page);

      const sliceStart = page * perPage;
      const pageFrames = frames.slice(sliceStart, sliceStart + perPage);

      pageFrames.forEach((frame, idx) => {
        const globalIdx = sliceStart + idx;
        const r = Math.floor(idx / cols);
        const c = idx % cols;
        const x = margin + c * (cellW + gapX);
        const y = margin + headerHeight + r * (cellH + gapY);

        // Render sketch PNG at high resolution
        const imgData = renderFrameToDataUrl(
          frame.strokes || [],
          frame.backgroundColor || '#FFFFFF',
          board.aspectRatio,
          options.includeGridOverlay,
          960
        );

        if (options.layout === '1x2') {
          // Detailed horizontal split: Sketch on left, clean Courier notes on right
          const headerBarH = 5.5;
          const maxSketchW = cellW * 0.52;
          const maxSketchH = cellH - headerBarH;
          let drawW = maxSketchW;
          let drawH = drawW / aspectRatioNum;
          if (drawH > maxSketchH) {
            drawH = maxSketchH;
            drawW = drawH * aspectRatioNum;
          }

          // Top shot headline in bold Courier
          const timeLabel = options.includeTimecodes
            ? frame.durationSec > 0
              ? `${formatTimecode(startTimes[globalIdx])}  ·  ${formatDurationMinutes(frame.durationSec)}`
              : formatTimecode(startTimes[globalIdx])
            : '';
          let timeReserve = 0;
          if (timeLabel) {
            doc.setFont('courier', 'normal');
            doc.setFontSize(8.5);
            timeReserve = doc.getTextWidth(timeLabel) + 4;
          }

          doc.setFont('courier', 'bold');
          doc.setFontSize(10);
          doc.setTextColor(...INK_PRIMARY);
          const shotHeader = `${String(globalIdx + 1).padStart(2, '0')}. ${(frame.title || 'Untitled Shot').toUpperCase()}`;
          const maxTitleW = Math.max(24, cellW - timeReserve);
          const clippedTitle = (doc.splitTextToSize(shotHeader, maxTitleW) as string[])[0] || shotHeader;
          doc.text(clippedTitle, x, y + 3.4);

          if (timeLabel) {
            doc.setFont('courier', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(...INK_MUTED);
            doc.text(timeLabel, x + cellW, y + 3.4, { align: 'right' });
          }

          const imgY = y + headerBarH;
          doc.addImage(imgData, 'PNG', x, imgY, drawW, drawH);
          doc.setDrawColor(...FRAME_STROKE);
          doc.setLineWidth(0.25);
          doc.rect(x, imgY, drawW, drawH);

          // Right text column
          const textX = x + drawW + 7;
          const textW = Math.max(20, cellW - drawW - 7);
          const maxBottomY = y + cellH;
          let cursorY = imgY + 3.4;

          if (options.includeCameraSpecs) {
            const specs = [
              frame.shotSize,
              frame.lens,
              frame.cameraAngle,
              frame.cameraMovement,
            ]
              .filter(Boolean)
              .join(' · ')
              .toUpperCase();
            if (specs) {
              doc.setFont('courier', 'bold');
              doc.setFontSize(8.5);
              doc.setTextColor(...INK_PRIMARY);
              const specLines = doc.splitTextToSize(specs, textW) as string[];
              doc.text(specLines, textX, cursorY);
              cursorY += specLines.length * 3.8 + 3;
            }
          }

          if (cursorY < maxBottomY - 6) {
            doc.setFont('courier', 'bold');
            doc.setFontSize(7.5);
            doc.setTextColor(...INK_MUTED);
            doc.text('ACTION', textX, cursorY);
            cursorY += 3.6;

            doc.setFont('courier', 'normal');
            doc.setFontSize(8.5);
            doc.setTextColor(...INK_PRIMARY);
            const actionText = frame.actionDescription.trim() || '-';
            const availLines = Math.max(1, Math.floor((maxBottomY - cursorY) / 3.8));
            const actionLines = (doc.splitTextToSize(actionText, textW) as string[]).slice(
              0,
              Math.min(7, availLines)
            );
            doc.text(actionLines, textX, cursorY);
            cursorY += actionLines.length * 3.8 + 3;
          }

          if (options.includeDialogueAndAudio && cursorY < maxBottomY - 6) {
            if (frame.dialogue.trim()) {
              doc.setFont('courier', 'bold');
              doc.setFontSize(7.5);
              doc.setTextColor(...INK_MUTED);
              doc.text('DIALOGUE', textX, cursorY);
              cursorY += 3.6;

              doc.setFont('courier', 'normal');
              doc.setFontSize(8.5);
              doc.setTextColor(...INK_PRIMARY);
              const availLines = Math.max(1, Math.floor((maxBottomY - cursorY) / 3.8));
              const dlgLines = (doc.splitTextToSize(frame.dialogue.trim(), textW) as string[]).slice(
                0,
                Math.min(4, availLines)
              );
              doc.text(dlgLines, textX, cursorY);
              cursorY += dlgLines.length * 3.8 + 3;
            }
            if (frame.audioNotes.trim() && cursorY < maxBottomY - 6) {
              doc.setFont('courier', 'bold');
              doc.setFontSize(7.5);
              doc.setTextColor(...INK_MUTED);
              doc.text('AUDIO / SFX', textX, cursorY);
              cursorY += 3.6;

              doc.setFont('courier', 'italic');
              doc.setFontSize(8);
              doc.setTextColor(...INK_SECONDARY);
              const availLines = Math.max(1, Math.floor((maxBottomY - cursorY) / 3.6));
              const audLines = (doc.splitTextToSize(frame.audioNotes.trim(), textW) as string[]).slice(
                0,
                Math.min(3, availLines)
              );
              doc.text(audLines, textX, cursorY);
            }
          }
        } else {
          // Grid layout (2x2 or 3x2): Crisp framed sketch on top, simple Courier notes beneath
          const headerBarH = 5;
          const reservedTextH = options.layout === '3x2' ? 21 : 25;
          const availSketchH = Math.max(16, cellH - headerBarH - reservedTextH);

          let drawW = cellW;
          let drawH = drawW / aspectRatioNum;
          if (drawH > availSketchH) {
            drawH = availSketchH;
            drawW = drawH * aspectRatioNum;
          }

          // Align text block cleanly to the sketch edges when the sketch spans most of the cell
          const alignToSketch = drawW >= cellW * 0.65;
          const imgX = alignToSketch ? x + (cellW - drawW) / 2 : x;
          const imgY = y + headerBarH;
          const blockX = alignToSketch ? imgX : x;
          const blockW = alignToSketch ? drawW : cellW;

          // Shot title row in bold Courier
          const durLabel =
            options.includeTimecodes && frame.durationSec > 0
              ? formatDurationMinutes(frame.durationSec)
              : '';
          let durReserve = 0;
          if (durLabel) {
            doc.setFont('courier', 'normal');
            doc.setFontSize(7.5);
            durReserve = doc.getTextWidth(durLabel) + 3;
          }

          doc.setFont('courier', 'bold');
          doc.setFontSize(options.layout === '3x2' ? 8.5 : 9.5);
          doc.setTextColor(...INK_PRIMARY);
          const titleLabel = `${String(globalIdx + 1).padStart(2, '0')}. ${(frame.title || 'Untitled Shot').toUpperCase()}`;
          const maxTitleW = Math.max(18, blockW - durReserve);
          const clippedTitle = (doc.splitTextToSize(titleLabel, maxTitleW) as string[])[0] || titleLabel;
          doc.text(clippedTitle, blockX, y + 3.2);

          if (durLabel) {
            doc.setFont('courier', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(...INK_MUTED);
            doc.text(durLabel, blockX + blockW, y + 3.2, {
              align: 'right',
            });
          }

          // Sketch image with crisp thin neutral frame
          doc.addImage(imgData, 'PNG', imgX, imgY, drawW, drawH);
          doc.setDrawColor(...FRAME_STROKE);
          doc.setLineWidth(0.25);
          doc.rect(imgX, imgY, drawW, drawH);

          // Text block below sketch
          let cursorY = imgY + drawH + 3.8;
          const maxBottomY = y + cellH;

          if (options.includeCameraSpecs && cursorY < maxBottomY - 1.5) {
            const specStr = [frame.shotSize, frame.lens, frame.cameraAngle, frame.cameraMovement]
              .filter(Boolean)
              .join(' · ')
              .toUpperCase();
            if (specStr) {
              doc.setFont('courier', 'bold');
              doc.setFontSize(7.2);
              doc.setTextColor(...INK_SECONDARY);
              const specClipped = (doc.splitTextToSize(specStr, blockW) as string[])[0] || specStr;
              doc.text(specClipped, blockX, cursorY);
              cursorY += 3.6;
            }
          }

          if (frame.actionDescription.trim() && cursorY < maxBottomY - 1.5) {
            doc.setFont('courier', 'normal');
            doc.setFontSize(7.5);
            doc.setTextColor(...INK_PRIMARY);
            const maxLines = options.layout === '3x2' ? 3 : 4;
            const availLines = Math.max(1, Math.floor((maxBottomY - cursorY) / 3.3));
            const lines = (
              doc.splitTextToSize(frame.actionDescription.trim(), blockW) as string[]
            ).slice(0, Math.min(maxLines, availLines));
            doc.text(lines, blockX, cursorY);
            cursorY += lines.length * 3.3 + 1.5;
          }

          if (options.includeDialogueAndAudio && cursorY < maxBottomY - 1.5) {
            const extraParts: string[] = [];
            if (frame.dialogue.trim()) extraParts.push(`DLG: ${frame.dialogue.trim()}`);
            if (frame.audioNotes.trim()) extraParts.push(`SFX: ${frame.audioNotes.trim()}`);
            if (extraParts.length > 0) {
              doc.setFont('courier', 'italic');
              doc.setFontSize(7.2);
              doc.setTextColor(...INK_MUTED);
              const availLines = Math.max(1, Math.floor((maxBottomY - cursorY) / 3.2));
              const extraLines = (
                doc.splitTextToSize(extraParts.join('  |  '), blockW) as string[]
              ).slice(0, Math.min(2, availLines));
              doc.text(extraLines, blockX, cursorY);
            }
          }
        }
      });
    }
  }

  const safeSlug = (board.title || 'storyboard')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);

  const fileName = `${safeSlug || 'storyboard'}-storyboard.pdf`;
  return { doc, fileName };
}

export function exportStoryboardToPdf(
  board: Storyboard,
  frames: StoryboardFrame[],
  options: PdfExportOptions
): void {
  const { doc, fileName } = buildStoryboardPdf(board, frames, options);
  doc.save(fileName);
}

export function generateStoryboardPdfBlob(
  board: Storyboard,
  frames: StoryboardFrame[],
  options: PdfExportOptions
): { blob: Blob; fileName: string } {
  const { doc, fileName } = buildStoryboardPdf(board, frames, options);
  const blob = doc.output('blob');
  return { blob, fileName };
}
