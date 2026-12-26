const fs = require('fs');
let file = fs.readFileSync('src/views/ExamSlipView.tsx', 'utf8');

const regex = /text-\[([0-9\.]+)px\]/g;
file = file.replace(regex, (match, p1) => {
    let size = parseFloat(p1);
    let emSize = (size / 10).toFixed(2); // Base size 10px = 1em
    return `text-[${emSize}em]`;
});

// Also replace `text-xs` inside the slip to `text-[1.2em]` but only in the print region (roughly lines 650 to 980)
// To be safe, just leave text-xs or manually fix it.
fs.writeFileSync('src/views/ExamSlipView.tsx', file);
