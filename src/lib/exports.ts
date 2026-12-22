import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { MeetingRecord, TaskRecord } from '../types';
import { formatShortDate } from './storage';

function escapeCsvCell(value: string | number | undefined | null): string {
  let str = String(value ?? '');
  // Guard against spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFileName(name: string): string {
  return (
    name
      .replace(/[^\w\- ]+/g, '')
      .trim()
      .replace(/\s+/g, '_')
      .slice(0, 64) || 'meetmind_export'
  );
}

export function exportTasksToCsv(tasks: TaskRecord[], fileLabel = 'meetmind_tasks'): void {
  const headers = [
    'Task Description',
    'Assigned Person',
    'Priority',
    'Deadline',
    'Status',
    'Confirmation Status',
    'Confidence',
    'Related Meeting',
    'Supporting Sentence',
  ];

  const rows = tasks.map((t) => [
    t.description,
    t.assignedTo,
    t.priority,
    t.deadline || 'Not set',
    t.status,
    t.confirmationStatus,
    t.confidence,
    t.meetingTitle || 'Standalone Task',
    t.supportingSentence || '',
  ]);

  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];

  // UTF-8 BOM helps Excel preserve Telugu and international characters cleanly.
  const blob = new Blob([`\uFEFF${csvLines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });
  downloadBlob(blob, `${sanitizeFileName(fileLabel)}.csv`);
}

export function exportMeetingReportPdf(meeting: MeetingRecord, tasks: TaskRecord[]): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 48;

  const ensureSpace = (needed: number) => {
    const pageHeight = doc.internal.pageSize.getHeight();
    if (y + needed > pageHeight - 48) {
      doc.addPage();
      y = 48;
    }
  };

  // Top Header Band
  doc.setFillColor(109, 40, 217);
  doc.rect(0, 0, pageWidth, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(109, 40, 217);
  doc.text('MEETMIND AI  ·  MEETING INTELLIGENCE REPORT', margin, y);
  y += 22;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(23, 20, 34);
  const titleLines = doc.splitTextToSize(meeting.title, maxWidth);
  doc.text(titleLines, margin, y);
  y += titleLines.length * 22 + 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(94, 90, 110);
  const metaParts = [
    `Date: ${formatShortDate(meeting.date)}`,
    `Language: ${meeting.language}`,
    `Category: ${meeting.category}`,
    meeting.isSample ? 'Sample Data' : `Source: ${meeting.sourceType}`,
  ];
  doc.text(metaParts.join('  ·  '), margin, y);
  y += 14;

  if (meeting.participants.length > 0) {
    const partLines = doc.splitTextToSize(`Participants: ${meeting.participants.join(', ')}`, maxWidth);
    doc.text(partLines, margin, y);
    y += partLines.length * 14 + 4;
  }

  doc.setDrawColor(232, 229, 240);
  doc.line(margin, y, pageWidth - margin, y);
  y += 20;

  const drawSectionTitle = (title: string) => {
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(76, 29, 149);
    doc.text(title, margin, y);
    y += 16;
  };

  const drawBulletList = (items: string[], emptyLabel: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(35, 32, 46);
    if (items.length === 0) {
      ensureSpace(18);
      doc.setTextColor(120, 115, 134);
      doc.text(emptyLabel, margin, y);
      y += 16;
      return;
    }
    for (const item of items) {
      const wrapped = doc.splitTextToSize(`•  ${item}`, maxWidth - 8);
      ensureSpace(wrapped.length * 14 + 6);
      doc.text(wrapped, margin + 4, y);
      y += wrapped.length * 14 + 4;
    }
    y += 8;
  };

  if (meeting.report) {
    drawSectionTitle('1. Five-Line Executive Summary');
    drawBulletList(meeting.report.executiveSummary, 'No executive summary recorded.');

    drawSectionTitle('2. Important Discussion Points');
    drawBulletList(
      meeting.report.discussionPoints.map((d) =>
        d.uncertaintyNote ? `${d.topic}: ${d.details} (Note: ${d.uncertaintyNote})` : `${d.topic}: ${d.details}`,
      ),
      'No discussion points recorded.',
    );

    drawSectionTitle('3. Decisions & Tentative Suggestions');
    drawBulletList(
      meeting.report.finalDecisions.map(
        (d) =>
          `[${d.status === 'finalized' ? 'FINALIZED' : 'SUGGESTION'}${d.needsReview ? ' · NEEDS REVIEW' : ''}] ${d.decision}${d.owner ? ` (Owner: ${d.owner})` : ''}`,
      ),
      'No finalized decisions or suggestions recorded.',
    );

    drawSectionTitle('4. Announcements');
    drawBulletList(
      meeting.report.announcements.map((a) => a.announcement),
      'No announcements recorded.',
    );

    drawSectionTitle('5. Follow-Up Requirements & Unresolved Questions');
    const combined = [
      ...meeting.report.followUpRequirements.map(
        (f) => `Follow-up: ${f.requirement}${f.owner ? ` (${f.owner})` : ''}`,
      ),
      ...meeting.report.unresolvedQuestions.map((q) => `Unresolved: ${q.question}`),
    ];
    drawBulletList(combined, 'No open follow-ups or unresolved questions recorded.');
  } else {
    drawSectionTitle('Meeting Transcript (Not Yet Analyzed)');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(45, 42, 58);
    const transcriptLines = doc.splitTextToSize(meeting.transcript.slice(0, 6000), maxWidth);
    for (const line of transcriptLines) {
      ensureSpace(14);
      doc.text(line, margin, y);
      y += 13;
    }
    y += 10;
  }

  drawSectionTitle('Action Items');
  if (tasks.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(120, 115, 134);
    doc.text('No action items associated with this meeting.', margin, y);
  } else {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Action Item', 'Responsible', 'Priority', 'Deadline', 'Status']],
      body: tasks.map((t) => [
        t.description,
        t.assignedTo,
        t.priority,
        t.deadline ? formatShortDate(t.deadline) : 'Not set',
        t.status,
      ]),
      styles: {
        font: 'helvetica',
        fontSize: 9,
        cellPadding: 6,
        textColor: [23, 20, 34],
        lineColor: [232, 229, 240],
        lineWidth: 0.5,
      },
      headStyles: {
        fillColor: [109, 40, 217],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [247, 246, 250],
      },
    });
  }

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(138, 133, 153);
    doc.text(
      `Generated by MEETMIND AI · Note: Standard PDF fonts may substitute complex Telugu glyphs; use CSV or web view for exact Telugu rendering.`,
      margin,
      doc.internal.pageSize.getHeight() - 24,
    );
    doc.text(
      `Page ${i} of ${pageCount}`,
      pageWidth - margin - 52,
      doc.internal.pageSize.getHeight() - 24,
    );
  }

  doc.save(`${sanitizeFileName(meeting.title)}_report.pdf`);
}

export function exportTaskListPdf(tasks: TaskRecord[], title = 'MEETMIND AI — Task Register'): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;

  doc.setFillColor(109, 40, 217);
  doc.rect(0, 0, pageWidth, 8, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(23, 20, 34);
  doc.text(title, margin, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(94, 90, 110);
  doc.text(
    `Exported ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}  ·  ${tasks.length} tasks`,
    margin,
    66,
  );

  autoTable(doc, {
    startY: 86,
    margin: { left: margin, right: margin },
    head: [['Task', 'Assigned To', 'Meeting', 'Priority', 'Deadline', 'Status']],
    body: tasks.map((t) => [
      t.description,
      t.assignedTo,
      t.meetingTitle || 'Standalone',
      t.priority,
      t.deadline ? formatShortDate(t.deadline) : 'Not set',
      t.status,
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 5,
      textColor: [23, 20, 34],
      lineColor: [232, 229, 240],
      lineWidth: 0.5,
    },
    headStyles: {
      fillColor: [109, 40, 217],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [247, 246, 250],
    },
  });

  doc.save(`${sanitizeFileName(title)}.pdf`);
}

export function exportFullBackupJson(data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  downloadBlob(blob, `meetmind_backup_${new Date().toISOString().slice(0, 10)}.json`);
}
