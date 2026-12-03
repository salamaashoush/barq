/**
 * The document, and the chrome every page renders inside.
 *
 * `__root.tsx` is the root by name and the only route that may declare a
 * `shellComponent`, because the shell renders `<html>`.
 */

import { type Child } from "@barqjs/core";
import { globalCss } from "@barqjs/css";
import { createRootRoute, HeadContent, retainSearchParams, Scripts } from "@barqjs/router";

/**
 * The base stylesheets and bundled fonts every page needs, imported from the
 * ROOT so they land in `<head>` on every prerendered page before first paint —
 * preventing font swaps, spacing jumps, or late style loads when navigating or
 * hovering links.
 */
import "@fontsource-variable/geist/index.css";
import "@fontsource-variable/geist-mono/index.css";
import "@barqjs/ui/theme/reset.ts";
import "@barqjs/ui/theme/base.ts";
import "../../../ui/styles/nova.css";
import "../theme.ts";
import { SiteLayout } from "../site.tsx";

globalCss`
  body {
    margin: 0;
    background: var(--background);
    color: var(--foreground);
    font-family: var(--font-sans);
  }
`;

/**
 * Synchronous pre-paint dark-mode bootstrap for statically prerendered pages.
 * Static HTML has no query string at build time, so reading `?dark=1` before
 * first paint prevents a light-to-dark flash on hydration.
 */
const DARK_INIT =
  '(function(){try{var q=new URLSearchParams(location.search).get("dark");var d=q==="1"||(q!=="0"&&localStorage.getItem("barq-ui-dark")==="1");if(d){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}}catch(e){}})();';

interface ShellProps {
  children: Child;
}

function Shell(props: ShellProps) {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script innerHTML={DARK_INIT} />
        <HeadContent />
      </head>
      <body>
        <div id="app">{props.children}</div>
        <Scripts />
      </body>
    </html>
  );
}

const head = {
  meta: [
    { title: "@barqjs/ui: components you can own" },
    {
      name: "description",
      content:
        "Accessible components for barq apps, with styles compiled to a stylesheet at build time. Install the package or copy the source into your project.",
    },
  ],
};

/**
 * `retainSearchParams(true)` is what keeps the design across a navigation.
 *
 * A `<Link to="/blocks">` mentions no search, and without the middleware the
 * router builds a URL with none — so every page would open in the default
 * theme and the configuration you were looking at would be gone.
 */
export const Route = createRootRoute({
  shellComponent: Shell,
  head,
  component: SiteLayout,
  search: { middlewares: [retainSearchParams(true)] },
});
