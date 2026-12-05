import type { IslandOptions, IslandScheme } from "@barqjs/arc";
import type { ArcThemeSelection } from "@barqjs/arc/theme";
import { type ThemeDefinition, neutralTheme } from "@barqjs/ui/theme";

export type WalletThemeMode = "auto" | "light" | "dark";
export type WalletRadius = "none" | "sm" | "md" | "lg" | "full" | (string & {});

/** Tokens by name, without the leading `--`, for each scheme. */
export interface WalletThemeTokens {
  readonly light?: Readonly<Record<string, string>>;
  readonly dark?: Readonly<Record<string, string>>;
}

/**
 * How the wallet parts look, in the few choices a brand makes: its scheme,
 * its neutrals, its accent, its corners and its fonts. Everything else is a
 * token, set by name under `tokens`.
 */
export interface WalletTheme {
  /** Light, dark, or `"auto"` to follow the page and the system. @default "auto" */
  readonly mode?: WalletThemeMode;
  /** The neutral palette: one of arc's base themes by its own export. @default neutral */
  readonly base?: ThemeDefinition;
  /** The accent palette: one of arc's accent themes by its own export. */
  readonly accent?: ThemeDefinition;
  /** Any CSS colour, over `accent`: the primary button and the focus ring. */
  readonly accentColor?: string;
  /** The text on `accentColor`. */
  readonly accentForeground?: string;
  /** `"none" | "sm" | "md" | "lg" | "full"` or a CSS length. @default "lg" */
  readonly radius?: WalletRadius;
  /** @default "comfortable" */
  readonly density?: "compact" | "comfortable" | "spacious";
  readonly fontFamily?: string;
  /** For addresses and code. */
  readonly monoFontFamily?: string;
  /** For amounts, where a brand sets its figures in a face of their own. */
  readonly numericFontFamily?: string;
  readonly tokens?: WalletThemeTokens;
}

const RADIUS: Readonly<Record<string, string>> = {
  none: "0rem",
  sm: "0.25rem",
  md: "0.5rem",
  lg: "0.75rem",
  full: "1rem",
};

const SCHEMES: Readonly<Record<WalletThemeMode, IslandScheme>> = {
  auto: "host",
  light: "light",
  dark: "dark",
};

/** The arc theme a wallet theme comes to. */
export function walletThemeSelection(theme: WalletTheme = {}): ArcThemeSelection {
  const light: Record<string, string> = {};
  const dark: Record<string, string> = {};
  for (const tokens of [light, dark]) {
    if (theme.accentColor !== undefined) {
      tokens.primary = theme.accentColor;
      tokens.ring = theme.accentColor;
    }
    if (theme.accentForeground !== undefined) tokens["primary-foreground"] = theme.accentForeground;
    if (theme.numericFontFamily !== undefined) tokens["font-numeric"] = theme.numericFontFamily;
  }
  const radius = theme.radius ?? "lg";
  return {
    base: theme.base ?? neutralTheme,
    ...(theme.accent === undefined ? {} : { accent: theme.accent }),
    radius: RADIUS[radius] ?? radius,
    density: theme.density ?? "comfortable",
    fonts: {
      ...(theme.fontFamily === undefined ? {} : { sans: theme.fontFamily }),
      ...(theme.monoFontFamily === undefined ? {} : { mono: theme.monoFontFamily }),
    },
    tokens: {
      light: { ...light, ...theme.tokens?.light },
      dark: { ...dark, ...theme.tokens?.dark },
    },
  };
}

/**
 * The parts of a wallet island a page styles with `::part()`, over arc's
 * `dialog` and `footer`: the connect and account button is the `trigger`,
 * the account's menu the `popover`.
 */
export const WALLET_PARTS: Readonly<Record<string, string>> = {
  // By an attribute of its own: a sheet's trigger takes the sheet's slot name.
  trigger: "[data-wallet]",
  popover: '[data-slot="responsive-overlay"]:has([data-slot="account-menu"])',
};

export interface WalletIslandOptions<P> {
  /**
   * The island's compiled stylesheet, for a page with none of barq's styles.
   * Left out, the document's own styles are mirrored into the island.
   */
  styles?: string;
  /** The theme, from the mounted part's props. */
  theme: (props: P) => WalletTheme | undefined;
}

/**
 * What `mountIsland` and `defineIsland` take to draw wallet parts in a
 * shadow root of their own, themed apart from the page around them.
 *
 * ```ts
 * mountIsland(slot, props, view, walletIsland({ theme: (props) => props.theme }));
 * ```
 */
export function walletIsland<P>(options: WalletIslandOptions<P>): IslandOptions<P> {
  return {
    ...(options.styles === undefined ? {} : { styles: options.styles }),
    theme: (props) => walletThemeSelection(options.theme(props)),
    scheme: (props) => SCHEMES[options.theme(props)?.mode ?? "auto"],
    parts: WALLET_PARTS,
  };
}
