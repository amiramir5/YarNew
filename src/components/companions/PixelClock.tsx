import React from 'react';
import { fmtClock } from '../../lib/jalali';

const DIGITS: Record<string, string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  ':': ['0', '1', '0', '1', '0'],
};

export function PixelClock({ seconds }: { seconds: number }) {
  const text = fmtClock(Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0);
  let offset = 0;
  const pixels: React.ReactNode[] = [];
  const pixelText = text.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
  for (const [index, char] of [...pixelText].entries()) {
    const glyph = DIGITS[char];
    glyph.forEach((row, y) => [...row].forEach((on, x) => {
      if (on === '1') pixels.push(<rect key={`${index}-${y}-${x}`} x={offset + x} y={y} width={1} height={1} />);
    }));
    offset += char === ':' ? 2 : 4;
  }
  return (
    <svg className="companion-pixel-clock" viewBox={`0 0 ${offset - 1} 5`} role="img"
      aria-label={`تایمر مطالعه ${text}`} shapeRendering="crispEdges" data-seconds={seconds}>
      {pixels}
    </svg>
  );
}
