import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { DigitalArchiveEntry } from '../types';

export async function captureElementToPdf(
  element: HTMLElement,
  fileName: string,
  title: string,
  category: DigitalArchiveEntry['category'],
  metadata?: DigitalArchiveEntry['metadata']
): Promise<DigitalArchiveEntry | null> {
  if (!element) {
    return null;
  }

  try {
    // Hide buttons or elements that shouldn't be in the PDF
    const printButtons = element.querySelectorAll('.no-print');
    printButtons.forEach(btn => (btn as HTMLElement).style.display = 'none');

    const canvas = await html2canvas(element, {
      scale: 1.1, // Optimized scale to reduce image memory and file size dramatically
      useCORS: true,
      logging: false,
      backgroundColor: '#ffffff',
      onclone: (_clonedDoc, clonedElement) => {
        if (clonedElement && clonedElement.id === 'letterhead-printable-canvas') {
          clonedElement.style.transform = 'none';
        }
      }
    });

    // Restore hidden elements
    printButtons.forEach(btn => (btn as HTMLElement).style.display = '');

    const imgData = canvas.toDataURL('image/jpeg', 0.65); // High compression ratio to prevent local storage quota issues
    const pdf = new jsPDF({
      orientation: canvas.width > canvas.height ? 'landscape' : 'portrait',
      unit: 'px',
      format: [canvas.width, canvas.height]
    });

    pdf.addImage(imgData, 'JPEG', 0, 0, canvas.width, canvas.height);
    
    // Get the data URL
    const pdfDataUrl = pdf.output('datauristring');
    
    const entry: DigitalArchiveEntry = {
      id: `arch-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      title,
      category,
      fileName: fileName.endsWith('.pdf') ? fileName : `${fileName}.pdf`,
      fileUrl: pdfDataUrl,
      fileType: 'application/pdf',
      fileSize: Math.round(pdfDataUrl.length * 0.75),
      uploadedAt: new Date().toISOString(),
      metadata
    };

    return entry;
  } catch (error) {
    console.error('Error capturing element to PDF:', error);
    return null;
  }
}

export async function captureToPdf(
  elementId: string, 
  fileName: string, 
  title: string, 
  category: DigitalArchiveEntry['category'],
  metadata?: DigitalArchiveEntry['metadata']
): Promise<DigitalArchiveEntry | null> {
  const element = document.getElementById(elementId);
  if (!element) {
    console.error(`Element with id ${elementId} not found`);
    return null;
  }

  return captureElementToPdf(element, fileName, title, category, metadata);
}

