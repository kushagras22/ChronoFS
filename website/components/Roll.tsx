import type { CSSProperties } from 'react';

/* Rollup label: the text is split into letters that roll up and are replaced by
   a copy from below when the parent button (.has-roll) is hovered or focused.
   Screen readers get the plain text from the .sr span. */
export function Roll({ text, className = '' }: { text: string; className?: string }) {
  return (
    <span className={className ? `${className} lbl` : 'lbl'}>
      <span className="sr">{text}</span>
      <span className="rl" aria-hidden="true">
        {[...text].map((ch, i) => {
          const glyph = ch === ' ' ? '\u00a0' : ch;
          return (
            <span className="rl-c" style={{ '--i': i } as CSSProperties} key={i}>
              <span data-c={glyph}>{glyph}</span>
            </span>
          );
        })}
      </span>
    </span>
  );
}
