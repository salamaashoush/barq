import type { CodeLanguage } from '../data/landingData';

interface Token {
  type:
    | 'plain'
    | 'comment'
    | 'string'
    | 'keyword'
    | 'type'
    | 'number'
    | 'attr'
    | 'fn'
    | 'key'
    | 'tag';
  value: string;
}

const TS_KEYWORDS = new Set([
  'as',
  'async',
  'await',
  'const',
  'default',
  'else',
  'export',
  'extends',
  'false',
  'for',
  'from',
  'function',
  'if',
  'import',
  'in',
  'interface',
  'let',
  'new',
  'null',
  'of',
  'return',
  'true',
  'try',
  'type',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
]);

const RUST_KEYWORDS = new Set([
  'as',
  'async',
  'await',
  'const',
  'crate',
  'else',
  'enum',
  'false',
  'fn',
  'for',
  'if',
  'impl',
  'in',
  'let',
  'loop',
  'match',
  'mod',
  'mut',
  'pub',
  'ref',
  'return',
  'self',
  'Self',
  'struct',
  'trait',
  'true',
  'type',
  'use',
  'where',
  'while',
]);

const BASH_KEYWORDS = new Set([
  'barq',
  'barq-ui',
  'bun',
  'npm',
  'pnpm',
  'npx',
  'cd',
  'create',
  'run',
  'check',
  'build',
  'dev',
  'add',
]);

function tokenizeLine(line: string, language: CodeLanguage): Token[] {
  if (language === 'json') {
    const tokens: Token[] = [];
    const regex = /("[^"]*")(\s*:)?|\b(true|false|null)\b|\b\d+(?:\.\d+)?\b/g;
    let lastIndex = 0;
    let match = regex.exec(line);
    while (match !== null) {
      if (match.index > lastIndex) {
        tokens.push({
          type: 'plain',
          value: line.slice(lastIndex, match.index),
        });
      }
      if (match[1] && match[2]) {
        tokens.push({ type: 'key', value: match[1] });
        tokens.push({ type: 'plain', value: match[2] });
      } else if (match[1]) {
        tokens.push({ type: 'string', value: match[1] });
      } else if (match[3]) {
        tokens.push({ type: 'keyword', value: match[3] });
      } else {
        tokens.push({ type: 'number', value: match[0] });
      }
      lastIndex = regex.lastIndex;
      match = regex.exec(line);
    }
    if (lastIndex < line.length) {
      tokens.push({ type: 'plain', value: line.slice(lastIndex) });
    }
    return tokens.length > 0 ? tokens : [{ type: 'plain', value: '' }];
  }

  if (language === 'bash') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('#')) {
      return [{ type: 'comment', value: line }];
    }
    const tokens: Token[] = [];
    const regex =
      /("[^"]*"|'[^']*'|--?[a-zA-Z0-9-]+|\$[A-Z0-9_]+|\b[a-z][a-zA-Z0-9_-]*\b)/g;
    let lastIndex = 0;
    let match = regex.exec(line);
    while (match !== null) {
      if (match.index > lastIndex) {
        tokens.push({
          type: 'plain',
          value: line.slice(lastIndex, match.index),
        });
      }
      const val = match[0];
      if (val.startsWith('"') || val.startsWith("'")) {
        tokens.push({ type: 'string', value: val });
      } else if (val.startsWith('-')) {
        tokens.push({ type: 'attr', value: val });
      } else if (val.startsWith('$')) {
        tokens.push({ type: 'type', value: val });
      } else if (BASH_KEYWORDS.has(val)) {
        tokens.push({ type: 'keyword', value: val });
      } else {
        tokens.push({ type: 'plain', value: val });
      }
      lastIndex = regex.lastIndex;
      match = regex.exec(line);
    }
    if (lastIndex < line.length) {
      tokens.push({ type: 'plain', value: line.slice(lastIndex) });
    }
    return tokens.length > 0 ? tokens : [{ type: 'plain', value: '' }];
  }

  if (language === 'css') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('/*') || trimmed.startsWith('*')) {
      return [{ type: 'comment', value: line }];
    }
    const tokens: Token[] = [];
    const regex =
      /(--[a-zA-Z0-9-]+|#[0-9a-fA-F]{3,8}\b|@[a-z-]+|&:[a-z-]+|\b[a-z-]+(?=\s*:)|\b\d+(?:\.\d+)?(?:px|rem|em|%|ms|s)?\b)/g;
    let lastIndex = 0;
    let match = regex.exec(line);
    while (match !== null) {
      if (match.index > lastIndex) {
        tokens.push({
          type: 'plain',
          value: line.slice(lastIndex, match.index),
        });
      }
      const val = match[0];
      if (val.startsWith('--') || val.startsWith('@') || val.startsWith('&:')) {
        tokens.push({ type: 'attr', value: val });
      } else if (val.startsWith('#')) {
        tokens.push({ type: 'string', value: val });
      } else if (/^\d/.test(val)) {
        tokens.push({ type: 'number', value: val });
      } else {
        tokens.push({ type: 'key', value: val });
      }
      lastIndex = regex.lastIndex;
      match = regex.exec(line);
    }
    if (lastIndex < line.length) {
      tokens.push({ type: 'plain', value: line.slice(lastIndex) });
    }
    return tokens.length > 0 ? tokens : [{ type: 'plain', value: '' }];
  }

  // TSX, TS, and Rust tokenizer
  const kwSet = language === 'rust' ? RUST_KEYWORDS : TS_KEYWORDS;
  const tokens: Token[] = [];
  const regex =
    /(\/\/.*$|\/\*.*?\*\/|"[^"]*"|'[^']*'|`[^`]*`|<\/?[A-Za-z][A-Za-z0-9.]*|\b\d+(?:\.\d+)?\b|\b[A-Z][A-Za-z0-9_]*\b|\b[a-z_][a-zA-Z0-9_-]*(?=\s*=)|\b[a-z_][a-zA-Z0-9_]*!?(?=\s*\()|\b[a-z_][a-zA-Z0-9_]*\b)/g;
  let lastIndex = 0;
  let match = regex.exec(line);
  while (match !== null) {
    if (match.index > lastIndex) {
      tokens.push({
        type: 'plain',
        value: line.slice(lastIndex, match.index),
      });
    }
    const val = match[0];
    if (val.startsWith('//') || val.startsWith('/*')) {
      tokens.push({ type: 'comment', value: val });
    } else if (
      val.startsWith('"') ||
      val.startsWith("'") ||
      val.startsWith('`')
    ) {
      tokens.push({ type: 'string', value: val });
    } else if (val.startsWith('<')) {
      tokens.push({ type: 'tag', value: val });
    } else if (/^\d/.test(val)) {
      tokens.push({ type: 'number', value: val });
    } else if (kwSet.has(val)) {
      tokens.push({ type: 'keyword', value: val });
    } else if (/^[A-Z]/.test(val)) {
      tokens.push({ type: 'type', value: val });
    } else if (val.endsWith('!') || line[regex.lastIndex] === '(') {
      tokens.push({ type: 'fn', value: val });
    } else if (line[regex.lastIndex] === '=') {
      tokens.push({ type: 'attr', value: val });
    } else {
      tokens.push({ type: 'plain', value: val });
    }
    lastIndex = regex.lastIndex;
    match = regex.exec(line);
  }
  if (lastIndex < line.length) {
    tokens.push({ type: 'plain', value: line.slice(lastIndex) });
  }
  return tokens.length > 0 ? tokens : [{ type: 'plain', value: '' }];
}

interface CodeLineEntry {
  number: number;
  tokens: Array<Token & { offset: number }>;
}

function buildLines(code: string, language: CodeLanguage): CodeLineEntry[] {
  const rawLines = code.split('\n');
  const result: CodeLineEntry[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const rawTokens = tokenizeLine(rawLines[i]!, language);
    let offset = 0;
    const tokens = rawTokens.map((tok) => {
      const entry = { ...tok, offset };
      offset += tok.value.length || 1;
      return entry;
    });
    result.push({ number: i + 1, tokens });
  }
  return result;
}

interface CodeViewProps {
  code: string;
  language: CodeLanguage;
  showLineNumbers?: boolean;
  highlightLine?: number;
}

export function CodeView({
  code,
  language,
  showLineNumbers = true,
  highlightLine,
}: CodeViewProps) {
  const lines = buildLines(code, language);

  return (
    <pre className="bq-codeview" data-lang={language}>
      <code>
        {lines.map((line) => (
          <span
            key={line.number}
            className={`bq-code-line${highlightLine === line.number ? ' is-highlighted' : ''}`}
          >
            {showLineNumbers && (
              <span className="bq-code-ln" aria-hidden="true">
                {line.number}
              </span>
            )}
            <span className="bq-code-content">
              {line.tokens.map((tok) =>
                tok.type === 'plain' ? (
                  <span key={tok.offset}>{tok.value}</span>
                ) : (
                  <span key={tok.offset} className={`bq-tok-${tok.type}`}>
                    {tok.value}
                  </span>
                ),
              )}
            </span>
          </span>
        ))}
      </code>
    </pre>
  );
}
