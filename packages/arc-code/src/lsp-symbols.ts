import type * as lsp from "vscode-languageserver-protocol";

/** One line of a symbol outline, structurally compatible with `OutlineNode` from `@barqjs/arc-workbench`. */
export interface SymbolOutlineNode {
  id: string;
  label: string;
  children?: SymbolOutlineNode[];
}

/**
 * A file's symbols as `OutlineView` nodes, nested as the server nested
 * them, each id its path of indexes.
 *
 * ```tsx
 * <OutlineView aria-label="Outline" nodes={symbolNodes(server.symbols(uri) ?? [])} />
 * ```
 */
export function symbolNodes(
  symbols: readonly lsp.DocumentSymbol[],
  path = "",
): SymbolOutlineNode[] {
  return symbols.map((symbol, index) => {
    const id = path === "" ? String(index) : `${path}.${String(index)}`;
    const children = symbol.children ?? [];
    return {
      id,
      label: symbol.name,
      ...(children.length === 0 ? {} : { children: symbolNodes(children, id) }),
    };
  });
}
