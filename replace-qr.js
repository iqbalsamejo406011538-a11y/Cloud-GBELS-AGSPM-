const fs = require('fs');

const files = [
  'src/views/StudentsView.tsx',
  'src/views/OMRScannerView.tsx',
  'src/views/CertificateCenterView.tsx',
  'src/views/ProgressReportView.tsx',
  'src/views/OfficeLettersView.tsx',
  'src/views/ExamSlipView.tsx',
  'src/components/AdmissionFormModal.tsx',
  'src/components/TeacherReportDocument.tsx',
  'src/components/TeacherLeaveDocument.tsx',
  'src/components/BatchStudentIDCardModal.tsx'
];

files.forEach(file => {
  if (!fs.existsSync(file)) return;
  let content = fs.readFileSync(file, 'utf-8');
  
  if (content.includes('generateQrUrl(')) {
    if (!content.includes('QRCodeSVG')) {
      content = "import { QRCodeSVG } from 'qrcode.react';\n" + content;
    }
    
    content = content.replace(/<img[^>]*src=\{generateQrUrl\(([\s\S]*?)\)\}[^>]*className="([^"]*)"[^>]*\/>/g, '<QRCodeSVG value={$1} className="$2" />');
    // Also try if className is first:
    content = content.replace(/<img[^>]*className="([^"]*)"[^>]*src=\{generateQrUrl\(([\s\S]*?)\)\}[^>]*\/>/g, '<QRCodeSVG value={$2} className="$1" />');

    // Remove the unused generateQrUrl import
    content = content.replace(/generateQrUrl,?\s*/g, '');
    
    fs.writeFileSync(file, content, 'utf-8');
    console.log('Processed', file);
  }
});
