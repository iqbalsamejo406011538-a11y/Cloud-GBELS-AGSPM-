import React from 'react';

interface SemisBarcodeProps {
  value: string; // e.g. "406011538"
  height?: number;
  className?: string;
}

// Code 39 character patterns (1 = bar/space wide or narrow)
const CODE39_MAP: Record<string, string> = {
  '0': '101001101101',
  '1': '110100101011',
  '2': '101100101011',
  '3': '110110010101',
  '4': '101001101011',
  '5': '110100110101',
  '6': '101100110101',
  '7': '101001001101',
  '8': '110100100101',
  '9': '101100100101',
  '-': '100101011011',
  ' ': '100110101101',
  '*': '100101101101',
};

export const SemisBarcode: React.FC<SemisBarcodeProps> = ({ value, height = 36, className = '' }) => {
  const cleanVal = (value || '406011538').trim();
  const textToEncode = `*${cleanVal}*`;

  // Build binary sequence of 1s and 0s
  let binaryStr = '';
  for (let i = 0; i < textToEncode.length; i++) {
    const char = textToEncode[i].toUpperCase();
    const pattern = CODE39_MAP[char] || CODE39_MAP['0'];
    binaryStr += pattern + '0'; // narrow gap between characters
  }

  const barWidth = 2; // px per bit module
  const svgWidth = binaryStr.length * barWidth;

  return (
    <div className={`flex flex-col items-center justify-center shrink-0 ${className}`}>
      <svg 
        width={svgWidth} 
        height={height} 
        viewBox={`0 0 ${svgWidth} ${height}`} 
        className="block" 
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect width="100%" height="100%" fill="#ffffff" />
        {binaryStr.split('').map((bit, idx) => {
          if (bit === '1') {
            return (
              <rect
                key={idx}
                x={idx * barWidth}
                y={0}
                width={barWidth}
                height={height}
                fill="#000000"
              />
            );
          }
          return null;
        })}
      </svg>
      <div className="font-mono text-[10px] font-bold text-slate-900 tracking-widest mt-0.5">
        SEMIS CODE: {cleanVal}
      </div>
    </div>
  );
};
