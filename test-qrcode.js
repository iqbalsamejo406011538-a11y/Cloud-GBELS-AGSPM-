import QRCode from 'qrcode';
console.log(QRCode.toString('test', {type: 'svg'}, function (err, url) {
  console.log(url)
}))
