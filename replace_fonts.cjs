const fs = require('fs');
let file = fs.readFileSync('src/views/ExamSlipView.tsx', 'utf8');

const regex = /text-\[([0-9\.]+)px\]/g;
file = file.replace(regex, (match, p1) => {
    let size = parseFloat(p1);
    let emSize = (size / 10).toFixed(2); // Base size 10px = 1em
    
    // Format perfectly (e.g. 1.00em -> 1em)
    emSize = parseFloat(emSize).toString();
    return `text-[${emSize}em]`;
});

fs.writeFileSync('src/views/ExamSlipView.tsx', file);
