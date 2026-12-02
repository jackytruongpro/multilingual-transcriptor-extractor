import { baseName, formatDuration } from './format';
import { isRtl, languageLabel, type LanguageCode } from './languages';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function downloadTxt(text: string, sourceName: string) {
  const body = text.endsWith('\n') ? text : `${text}\n`;
  const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
  triggerDownload(blob, `${baseName(sourceName)}.txt`);
}

type DocxOptions = {
  text: string;
  sourceName: string;
  language: LanguageCode;
  duration: number | null;
  demo: boolean;
};

export async function downloadDocx({ text, sourceName, language, duration, demo }: DocxOptions) {
  const { AlignmentType, BorderStyle, Document, Packer, Paragraph, TextRun } = await import('docx');

  const rtl = isRtl(language);
  const alignment = rtl ? AlignmentType.RIGHT : AlignmentType.LEFT;
  const durationLabel = formatDuration(duration);
  const dateLabel = new Date().toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const metadata = [
    `Fichier : ${sourceName}`,
    `Langue : ${languageLabel(language)}`,
    durationLabel ? `Durée : ${durationLabel}` : null,
    `Date : ${dateLabel}`,
  ]
    .filter(Boolean)
    .join('   •   ');

  const bodyRuns = (block: string) =>
    block.split('\n').map(
      (line, index) =>
        new TextRun({
          text: line,
          font: 'Calibri',
          size: 23,
          color: '1E293B',
          rightToLeft: rtl,
          break: index === 0 ? undefined : 1,
        }),
    );

  const paragraphs = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        new Paragraph({
          alignment,
          spacing: { after: 220, line: 360 },
          children: bodyRuns(block),
        }),
    );

  const children: InstanceType<typeof Paragraph>[] = [
    new Paragraph({
      alignment,
      spacing: { after: 100 },
      children: [
        new TextRun({ text: 'Transcription', bold: true, size: 52, color: '0F172A', font: 'Calibri' }),
      ],
    }),
    new Paragraph({
      alignment,
      spacing: { after: 160 },
      children: [
        new TextRun({ text: sourceName, size: 22, color: '475569', font: 'Calibri', rightToLeft: rtl }),
      ],
    }),
    new Paragraph({
      alignment,
      spacing: { after: 300 },
      children: [
        new TextRun({ text: metadata, size: 18, color: '94A3B8', font: 'Calibri', rightToLeft: rtl }),
      ],
    }),
    new Paragraph({
      spacing: { after: 320 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'E2E8F0', space: 8 } },
      children: [],
    }),
  ];

  if (demo) {
    children.push(
      new Paragraph({
        alignment,
        spacing: { after: 260 },
        children: [
          new TextRun({
            text: 'Document de démonstration : aucun moteur de transcription n’était configuré.',
            italics: true,
            size: 19,
            color: 'B45309',
            font: 'Calibri',
          }),
        ],
      }),
    );
  }

  children.push(...paragraphs);

  const document = new Document({
    creator: 'AudioScribe',
    title: `Transcription — ${baseName(sourceName)}`,
    description: metadata,
    sections: [
      {
        properties: {
          page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } },
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(document);
  triggerDownload(blob, `${baseName(sourceName)}.docx`);
}
