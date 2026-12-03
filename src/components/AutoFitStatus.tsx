import { useLayoutEffect, useRef, useState } from 'react';

interface AutoFitStatusProps {
  lines: string[];
  className?: string;
}

const FONT_SIZES = [13, 12, 11, 10, 9, 8];

export default function AutoFitStatus({ lines, className = '' }: AutoFitStatusProps) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [fontSize, setFontSize] = useState<number>(FONT_SIZES[0]);

  const joinedKey = lines.join('\n');

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;

    const fit = () => {
      for (const size of FONT_SIZES) {
        el.style.fontSize = `${size}px`;
        el.style.lineHeight = '1.35';
        const maxAllowedHeight = Math.ceil(size * 1.35 * 3) + 2;
        if (el.scrollHeight <= maxAllowedHeight) {
          setFontSize(size);
          return;
        }
      }
      setFontSize(FONT_SIZES[FONT_SIZES.length - 1]);
    };

    fit();

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [joinedKey]);

  const maxVisibleHeight = Math.ceil(fontSize * 1.35 * 3);

  return (
    <div className={`h-[4.75rem] overflow-hidden ${className}`}>
      <div
        style={{ maxHeight: `${maxVisibleHeight}px` }}
        className="overflow-hidden"
      >
        <div
          ref={innerRef}
          style={{
            fontSize: `${fontSize}px`,
            lineHeight: 1.35,
          }}
          className="break-words [overflow-wrap:anywhere]"
        >
          {lines.map((line, idx) => (
            <div key={idx}>{line}</div>
          ))}
        </div>
      </div>
    </div>
  );
}
