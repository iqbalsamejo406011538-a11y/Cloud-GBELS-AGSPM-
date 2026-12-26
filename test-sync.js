import QRCode from 'qrcode';
try {
  const str = QRCode.toString('test', {type: 'svg'});
  console.log("SYNC WORKS:", typeof str);
} catch (e) {
  console.error("SYNC FAILED", e);
}
