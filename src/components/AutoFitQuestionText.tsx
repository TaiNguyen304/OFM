import { useLayoutEffect, useRef, useState } from 'react';

interface AutoFitQuestionTextProps {
  text: string;
  maxLines?: number;
  fontSizes?: number[];
  className?: string;
}

const FONT_SIZES = [24, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9, 8];
const LINE_HEIGHT = 1.4;

export default function AutoFitQuestionText({
  text,
  maxLines = 6,
  fontSizes = FONT_SIZES,
  className = '',
}: AutoFitQuestionTextProps) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [fontSize, setFontSize] = useState<number>(fontSizes[0] ?? 24);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;

    const fit = () => {
      for (const size of fontSizes) {
        el.style.fontSize = `${size}px`;
        el.style.lineHeight = String(LINE_HEIGHT);
        const maxAllowedHeight = Math.ceil(size * LINE_HEIGHT * maxLines) + 2;
        if (el.scrollHeight <= maxAllowedHeight) {
          setFontSize(size);
          return;
        }
      }
      setFontSize(fontSizes[fontSizes.length - 1] ?? 8);
    };

    fit();

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    observer?.observe(el);
    return () => observer?.disconnect();
  }, [text, maxLines, fontSizes]);

  const maxVisibleHeight = Math.ceil(fontSize * LINE_HEIGHT * maxLines) + 2;

  return (
    <div
      style={{ maxHeight: `${maxVisibleHeight}px` }}
      className={`w-full overflow-hidden ${className}`}
    >
      <div
        ref={innerRef}
        style={{
          fontSize: `${fontSize}px`,
          lineHeight: LINE_HEIGHT,
        }}
        className="w-full whitespace-pre-wrap break-words text-left [overflow-wrap:anywhere]"
      >
        {text}
      </div>
    </div>
  );
}
