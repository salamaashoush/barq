/**
 * Default `@barqjs/arc` theme (`neutral` + `comfortable`), folded into `<head>`
 * at build time so every statically prerendered page arrives styled on frame 0
 * instead of waiting for `#barq-css-late` at the end of `<body>`.
 */

import { globalCss } from "@barqjs/css";

globalCss`
@layer barq.theme {
:root {
  --background: oklch(1 0 0);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --card-foreground: oklch(0.145 0 0);
  --popover: oklch(1 0 0);
  --popover-foreground: oklch(0.145 0 0);
  --primary: oklch(0.205 0 0);
  --primary-foreground: oklch(0.985 0 0);
  --secondary: oklch(0.97 0 0);
  --secondary-foreground: oklch(0.205 0 0);
  --muted: oklch(0.97 0 0);
  --muted-foreground: oklch(0.556 0 0);
  --accent: oklch(0.97 0 0);
  --accent-foreground: oklch(0.205 0 0);
  --destructive: oklch(0.577 0.245 27.325);
  --border: oklch(0.922 0 0);
  --input: oklch(0.922 0 0);
  --ring: oklch(0.708 0 0);
  --chart-1: oklch(0.25 0 0);
  --chart-2: oklch(0.44 0 0);
  --chart-3: oklch(0.6 0 0);
  --chart-4: oklch(0.74 0 0);
  --chart-5: oklch(0.84 0 0);
  --radius: 0.625rem;
  --sidebar: oklch(0.985 0 0);
  --sidebar-foreground: oklch(0.145 0 0);
  --sidebar-primary: oklch(0.205 0 0);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.97 0 0);
  --sidebar-accent-foreground: oklch(0.205 0 0);
  --sidebar-border: oklch(0.922 0 0);
  --sidebar-ring: oklch(0.708 0 0);
  --sunken: oklch(0.985 0 0);
  --link: oklch(0.5 0.2 258);
  --faint-foreground: oklch(0.62 0 0);
  --border-strong: oklch(0.85 0 0);
  --selection: oklch(0.5 0.2 258 / 0.18);
  --success: oklch(0.6 0.15 150);
  --success-foreground: oklch(0.49 0.13 150);
  --success-subtle: oklch(0.965 0.03 150);
  --warning: oklch(0.62 0.16 60);
  --warning-foreground: oklch(0.52 0.13 60);
  --warning-subtle: oklch(0.975 0.035 85);
  --danger: oklch(0.56 0.21 25);
  --danger-foreground: oklch(0.52 0.2 25);
  --danger-subtle: oklch(0.97 0.02 25);
  --info: oklch(0.58 0.2 258);
  --info-foreground: oklch(0.5 0.2 258);
  --info-subtle: oklch(0.97 0.02 258);
  --neutral: oklch(0.6 0 0);
  --neutral-foreground: oklch(0.47 0 0);
  --neutral-subtle: oklch(0.96 0 0);
  --code-keyword: oklch(0.5 0.17 300);
  --code-string: oklch(0.49 0.1 186);
  --code-number: oklch(0.5 0.14 250);
  --code-function: oklch(0.48 0.19 258);
  --code-property: oklch(0.46 0.09 237);
  --code-type: oklch(0.51 0.18 345);
  --code-tag: oklch(0.49 0.15 300);
  --overlay: oklch(0 0 0 / 0.4);
  --shadow-color: oklch(0 0 0 / 0.06);
  --shadow-color-strong: oklch(0 0 0 / 0.08);
  --duration-fast: 150ms;
  --duration-base: 200ms;
  --duration-slow: 300ms;
  --ease-standard: cubic-bezier(0.2, 0, 0, 1);
  --ease-emphasized: cubic-bezier(0.05, 0.7, 0.1, 1);
  --z-sticky: 10;
  --z-header: 20;
  --z-popover: 40;
  --z-overlay: 50;
  --z-toast: 60;
  --spacing: 0.25rem;
  --card-spacing: calc(var(--spacing) * 4);
}
.dark {
  --background: oklch(0.145 0 0);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.205 0 0);
  --card-foreground: oklch(0.985 0 0);
  --popover: oklch(0.205 0 0);
  --popover-foreground: oklch(0.985 0 0);
  --primary: oklch(0.922 0 0);
  --primary-foreground: oklch(0.205 0 0);
  --secondary: oklch(0.269 0 0);
  --secondary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.269 0 0);
  --muted-foreground: oklch(0.708 0 0);
  --accent: oklch(0.269 0 0);
  --accent-foreground: oklch(0.985 0 0);
  --destructive: oklch(0.704 0.191 22.216);
  --border: oklch(1 0 0 / 10%);
  --input: oklch(1 0 0 / 15%);
  --ring: oklch(0.556 0 0);
  --chart-1: oklch(0.92 0 0);
  --chart-2: oklch(0.80 0 0);
  --chart-3: oklch(0.69 0 0);
  --chart-4: oklch(0.59 0 0);
  --chart-5: oklch(0.50 0 0);
  --sidebar: oklch(0.205 0 0);
  --sidebar-foreground: oklch(0.985 0 0);
  --sidebar-primary: oklch(0.488 0.243 264.376);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.269 0 0);
  --sidebar-accent-foreground: oklch(0.985 0 0);
  --sidebar-border: oklch(1 0 0 / 10%);
  --sidebar-ring: oklch(0.556 0 0);
  --sunken: oklch(0.175 0 0);
  --link: oklch(0.72 0.14 250);
  --faint-foreground: oklch(0.64 0 0);
  --border-strong: oklch(0.48 0 0);
  --selection: oklch(0.72 0.14 250 / 0.3);
  --success: oklch(0.68 0.15 150);
  --success-foreground: oklch(0.76 0.15 150);
  --success-subtle: oklch(0.21 0.04 150);
  --warning: oklch(0.8 0.15 75);
  --warning-foreground: oklch(0.83 0.14 78);
  --warning-subtle: oklch(0.21 0.035 70);
  --danger: oklch(0.64 0.2 25);
  --danger-foreground: oklch(0.72 0.17 22);
  --danger-subtle: oklch(0.21 0.045 25);
  --info: oklch(0.66 0.16 252);
  --info-foreground: oklch(0.74 0.13 250);
  --info-subtle: oklch(0.21 0.045 258);
  --neutral: oklch(0.68 0 0);
  --neutral-foreground: oklch(0.72 0 0);
  --neutral-subtle: oklch(0.27 0 0);
  --code-keyword: oklch(0.77 0.13 300);
  --code-string: oklch(0.8 0.1 186);
  --code-number: oklch(0.79 0.11 250);
  --code-function: oklch(0.79 0.12 258);
  --code-property: oklch(0.83 0.06 237);
  --code-type: oklch(0.79 0.13 345);
  --code-tag: oklch(0.77 0.13 300);
  --overlay: oklch(0 0 0 / 0.6);
  --shadow-color: oklch(0 0 0 / 0.32);
  --shadow-color-strong: oklch(0 0 0 / 0.5);
}
[data-density="compact"] {
  --spacing: 0.225rem;
  --card-spacing: calc(var(--spacing) * 4);
}
[data-density="comfortable"] {
  --spacing: 0.25rem;
  --card-spacing: calc(var(--spacing) * 4);
}
[data-density="spacious"] {
  --spacing: 0.285rem;
  --card-spacing: calc(var(--spacing) * 4);
}
}
`;
