import { DigitalArchiveEntry } from '../types';

/**
 * Extracts all currently active stylesheet links and inline style tags from the app DOM.
 * This guarantees 100% style, Tailwind, and custom CSS parity between the original module and archived reprints.
 */
export function getCurrentAppStyles(): string {
  if (typeof document === 'undefined') return '';
  
  const styleElements = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map(el => el.outerHTML)
    .join('\n');

  // Universal Google Fonts for Sindhi, Urdu, Arabic calligraphy, and formal English typography
  const googleFonts = `
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Amiri:ital,wght@0,400;0,700;1,400;1,700&family=Cinzel:wght@500;600;700;800;900&family=Noto+Naskh+Arabic:wght@400;500;600;700&family=Noto+Nastaliq+Urdu:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Playfair+Display:ital,wght@0,600;0,700;0,800;1,600&display=swap" rel="stylesheet">
    <script src="https://cdn.tailwindcss.com"></script>
  `;

  return `${googleFonts}\n${styleElements}`;
}

/**
 * Determines whether an archived document is designed for Landscape or Portrait orientation.
 */
export function isDocumentLandscape(entry: { title?: string; category?: string; htmlContent?: string }): boolean {
  const title = (entry.title || '').toLowerCase();
  const cat = (entry.category || '').toLowerCase();
  const html = (entry.htmlContent || '').toLowerCase();

  return (
    cat === 'result' ||
    title.includes('gazette') ||
    title.includes('landscape') ||
    title.includes('outward') ||
    title.includes('timetable') ||
    html.includes('size: a4 landscape') ||
    html.includes('gazette-landscape-page') ||
    html.includes('297mm')
  );
}

/**
 * Builds a complete, standalone, self-sufficient HTML document with all styles, fonts, and print rules.
 * This guarantees zero visual regression when downloaded, opened standalone, or reprinted.
 */
export function buildStandaloneArchiveHtml(
  rawHtml: string, 
  title: string = 'Archived Document',
  landscape?: boolean
): string {
  // If already a full HTML document, return as is
  if (rawHtml.trim().startsWith('<!DOCTYPE html') || rawHtml.trim().startsWith('<html')) {
    return rawHtml;
  }

  const isLandscape = landscape !== undefined ? landscape : isDocumentLandscape({ title, htmlContent: rawHtml });
  const styles = getCurrentAppStyles();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  ${styles}
  <style>
    @page {
      size: A4 ${isLandscape ? 'landscape' : 'portrait'} !important;
      margin: ${isLandscape ? '0mm' : '3mm'} !important;
    }
    *, *::before, *::after {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
      box-sizing: border-box !important;
    }
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #0f172a !important;
      width: 100% !important;
      font-family: 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    }
    .no-print {
      display: none !important;
    }
    .certificate-print-page {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      page-break-after: always !important;
      break-after: page !important;
      margin: 0 auto !important;
      background-color: #fffdfa !important;
    }
    .certificate-print-page:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    .gazette-landscape-page {
      width: 297mm !important;
      height: 210mm !important;
      max-height: 210mm !important;
      page-break-after: always !important;
      break-after: page !important;
      box-sizing: border-box !important;
    }
    .gazette-landscape-page:last-child {
      page-break-after: auto !important;
      break-after: auto !important;
    }
    .exam-slip-sheet {
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      page-break-after: always !important;
      break-after: page !important;
      margin: 0 auto !important;
    }
  </style>
</head>
<body class="${isLandscape ? 'p-0' : 'p-2 print:p-0'}">
  <div class="archive-reprint-wrapper ${isLandscape ? 'w-full' : 'max-w-[210mm] mx-auto'}">
    ${rawHtml}
  </div>
</body>
</html>`;
}

/**
 * Creates a standardized DigitalArchiveEntry object.
 * Encapsulates the entire standalone HTML bundle with zero style omissions.
 */
export function createArchiveEntry({
  title,
  category,
  fileName,
  htmlContent,
  fileUrl,
  metadata,
  studentId,
  studentName,
  grNo
}: {
  title: string;
  category: DigitalArchiveEntry['category'];
  fileName: string;
  htmlContent?: string;
  fileUrl?: string;
  metadata?: DigitalArchiveEntry['metadata'];
  studentId?: string;
  studentName?: string;
  grNo?: string;
}): DigitalArchiveEntry {
  const cleanFileName = fileName.endsWith('.html') || fileName.endsWith('.pdf')
    ? fileName
    : `${fileName}.html`;

  const isLandscape = isDocumentLandscape({ title, category, htmlContent });
  
  // Package into a complete standalone HTML document if raw HTML was provided
  const finalHtml = htmlContent 
    ? (htmlContent.startsWith('<!DOCTYPE') ? htmlContent : buildStandaloneArchiveHtml(htmlContent, title, isLandscape))
    : '';

  const finalUrl = fileUrl || (finalHtml ? `data:text/html;charset=utf-8,${encodeURIComponent(finalHtml)}` : '');

  const mergedMetadata: DigitalArchiveEntry['metadata'] = {
    ...metadata,
    studentId: studentId || metadata?.studentId,
    studentName: studentName || metadata?.studentName,
    grNo: grNo || metadata?.grNo
  };

  return {
    id: `arch-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    title,
    category,
    fileName: cleanFileName,
    fileUrl: finalUrl,
    fileType: finalHtml ? 'text/html' : (fileUrl?.startsWith('data:image') ? 'image/png' : 'application/pdf'),
    fileSize: Math.round((finalHtml.length || finalUrl.length) * 0.75) || 2048,
    uploadedAt: new Date().toISOString(),
    metadata: mergedMetadata,
    htmlContent: finalHtml
  };
}

/**
 * Retrieves the full standalone HTML document for any archive entry (including legacy items).
 */
export function getArchiveFullDocumentHtml(entry: DigitalArchiveEntry): string {
  if (!entry) return '';
  if (entry.htmlContent) {
    if (entry.htmlContent.startsWith('<!DOCTYPE') || entry.htmlContent.startsWith('<html')) {
      return entry.htmlContent;
    }
    return buildStandaloneArchiveHtml(entry.htmlContent, entry.title, isDocumentLandscape(entry));
  }
  return '';
}

/**
 * High-fidelity reprint function that prints any archived document directly.
 * Operates reliably inside iframes with full stylesheet and typography preservation.
 */
export function printArchivedDocument(entry: DigitalArchiveEntry): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }

  const isImage = entry.fileType.startsWith('image/') || entry.fileUrl.startsWith('data:image/');
  const isHtml = Boolean(entry.htmlContent) || entry.fileUrl.startsWith('data:text/html');

  if (isHtml) {
    const fullHtml = getArchiveFullDocumentHtml(entry);

    // Inject print trigger script
    const htmlWithPrintTrigger = fullHtml.replace(
      '</body>',
      `
      <script>
        function triggerAutoPrint() {
          if (document.fonts && document.fonts.ready) {
            document.fonts.ready.then(function() {
              setTimeout(function() {
                try {
                  window.focus();
                  window.print();
                } catch(e) {
                  console.error('Print trigger error:', e);
                }
              }, 300);
            });
          } else {
            setTimeout(function() {
              try {
                window.focus();
                window.print();
              } catch(e) {
                console.error('Print trigger error:', e);
              }
            }, 450);
          }
        }
        if (document.readyState === 'complete') {
          triggerAutoPrint();
        } else {
          window.addEventListener('load', triggerAutoPrint);
        }
      </script>
      </body>
      `
    );

    doc.open();
    doc.write(htmlWithPrintTrigger);
    doc.close();
  } else if (isImage) {
    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>${entry.title}</title>
          <style>
            @page { size: auto; margin: 3mm; }
            body { margin: 0; padding: 0; display: flex; justify-content: center; align-items: flex-start; }
            img { width: 100%; max-width: 100%; height: auto; display: block; }
          </style>
        </head>
        <body>
          <img src="${entry.fileUrl}" onload="setTimeout(function(){ window.focus(); window.print(); }, 300);" />
        </body>
      </html>
    `);
    doc.close();
  } else {
    // If it's a PDF data URI or external URL, embed and trigger
    iframe.src = entry.fileUrl;
    iframe.onload = () => {
      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch (e) {
          const w = window.open(entry.fileUrl, '_blank');
          if (w) {
            w.onload = () => w.print();
          }
        }
      }, 500);
    };
  }

  // Cleanup iframe after printing
  setTimeout(() => {
    try {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    } catch (e) {}
  }, 90000);
}

/**
 * Print multiple archived documents sequentially or combined in one print dialog with zero style loss.
 */
export function printMultipleArchivedDocuments(entries: DigitalArchiveEntry[]): void {
  if (!entries || entries.length === 0) return;
  if (entries.length === 1) {
    printArchivedDocument(entries[0]);
    return;
  }

  const isLandscape = entries.some(e => isDocumentLandscape(e));

  // Combine raw inner contents with clean page breaks
  const combinedBody = entries.map(e => {
    let inner = e.htmlContent || '';
    if (inner.includes('<body') && inner.includes('</body>')) {
      const match = inner.match(/<body[^>]*>([\s\S]*)<\/body>/i);
      if (match && match[1]) {
        inner = match[1];
      }
    }
    return `
      <div style="page-break-after: always; break-after: page; margin-bottom: 20px;">
        ${inner || (e.fileType.startsWith('image/') ? `<img src="${e.fileUrl}" style="max-width: 100%;" />` : `<iframe src="${e.fileUrl}" style="width: 100%; height: 297mm; border: none;"></iframe>`)}
      </div>
    `;
  }).join('\n');

  const combinedEntry: DigitalArchiveEntry = {
    ...entries[0],
    id: `batch-${Date.now()}`,
    title: `Batch Print (${entries.length} Documents)`,
    htmlContent: buildStandaloneArchiveHtml(combinedBody, `Batch Print (${entries.length} Documents)`, isLandscape)
  };

  printArchivedDocument(combinedEntry);
}
