import { Fragment } from 'react';

interface InlineTextProps {
  text: string;
}

/**
 * Renders inline `code` spans inside plain-text data strings without showing
 * raw Markdown backticks. Double backticks used in literal template syntax
 * like `css\`\`` are preserved verbatim.
 */
export function InlineText({ text }: InlineTextProps) {
  const parts: Array<{ kind: 'text' | 'code'; value: string; offset: number }> =
    [];
  const regex = /`([^`]+)`/g;
  let lastIndex = 0;
  let match = regex.exec(text);

  while (match !== null) {
    if (match.index > lastIndex) {
      parts.push({
        kind: 'text',
        value: text.slice(lastIndex, match.index),
        offset: lastIndex,
      });
    }
    parts.push({
      kind: 'code',
      value: match[1]!,
      offset: match.index,
    });
    lastIndex = regex.lastIndex;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    parts.push({
      kind: 'text',
      value: text.slice(lastIndex),
      offset: lastIndex,
    });
  }

  if (parts.length === 0) {
    return <>{text}</>;
  }

  return (
    <>
      {parts.map((part) =>
        part.kind === 'code' ? (
          <code
            key={part.offset}
            style={{
              fontFamily: 'var(--rp-font-family-mono)',
              fontSize: '0.9em',
            }}
          >
            {part.value}
          </code>
        ) : (
          <Fragment key={part.offset}>{part.value}</Fragment>
        ),
      )}
    </>
  );
}
