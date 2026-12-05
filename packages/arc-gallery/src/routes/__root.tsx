import { type Child, Show, createEffect } from "@barqjs/core";
import {
  AppShell,
  ArcProvider,
  type CommandMenuGroup,
  CommandMenu,
  ErrorPage,
  Inline,
  NotFoundPage,
  Text,
} from "@barqjs/arc";
import { layout, space } from "@barqjs/arc/style";
import { layer } from "@barqjs/css";
import { on } from "@barqjs/ui/conditions";
import { Home } from "@barqjs/lucide/icons/home";
import { Zap } from "@barqjs/lucide/icons/zap";
import {
  type ErrorProps,
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
  retainSearchParams,
} from "@barqjs/router";
import { getRequestEvent } from "@barqjs/web";

import "@barqjs/ui/theme/reset";
import "../theme.ts";
import { Controls } from "../gallery/controls.tsx";
import { ViewportFrame } from "../gallery/frame.tsx";
import { GROUPS, NAVIGATION, pathOf } from "../gallery/groups.ts";
import { localeOf, readSettings, useSettings } from "../gallery/settings.ts";

const BASE_URL = import.meta.env.BASE_URL ?? "/";
const BOOT_SCRIPT = `${BASE_URL.endsWith("/") ? BASE_URL : `${BASE_URL}/`}theme-boot.js`;

const gallery = layer("gallery");

const shell = gallery({
  "& [data-slot=sidebar-content]": {
    scrollPaddingBlockEnd: space.x6,
  },
});

const sidebarNav = gallery({
  paddingBlockEnd: space.x6,
});

const page = gallery(layout.container, {
  padding: { default: space.x4, [on.md]: space.x8 },
  maxWidth: "80rem",
  marginInline: "auto",
  width: "100%",
});

const solo = gallery(layout.column, { height: "100dvh" });

/** What the address asks for, on the server from the request and in the page from `location`. */
function addressed(): URLSearchParams {
  let url: string | undefined;
  try {
    url = getRequestEvent()?.request.url;
  } catch {
    url = undefined;
  }
  url ??= typeof location === "undefined" ? undefined : location.href;
  return new URL(url ?? "http://localhost/").searchParams;
}

interface ShellProps {
  children: Child;
}

function Shell(props: ShellProps) {
  const settings = readSettings(addressed());
  return (
    <html lang={localeOf(settings.dir)} dir={settings.dir}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <HeadContent />
        <script src={BOOT_SCRIPT} />
      </head>
      <body>
        <div id="app">{props.children}</div>
        <Scripts />
      </body>
    </html>
  );
}

const COMMANDS: readonly CommandMenuGroup[] = [
  {
    heading: "Pages",
    actions: [
      { label: "Overview", to: "/", icon: Home },
      ...GROUPS.map((group) => ({
        label: group.catalog.title,
        to: pathOf(group.catalog),
        icon: group.icon,
      })),
    ],
  },
  {
    heading: "Components",
    actions: GROUPS.flatMap((group) =>
      group.catalog.examples.map((example) => ({
        label: example.title,
        to: pathOf(group.catalog),
        hash: example.id,
        icon: group.icon,
        keywords: [...example.covers, group.catalog.title],
      })),
    ),
  },
];

function Brand() {
  return (
    <Inline gap={2} align="center">
      <Zap />
      <Text weight="strong">arc gallery</Text>
    </Inline>
  );
}

function Gallery() {
  const api = useSettings();
  function settings() {
    return api.settings();
  }

  // The shell sets these on the first paint; a control changes them after.
  createEffect(
    () => [settings().dir, localeOf(settings().dir)] as const,
    ([dir, lang]) => {
      document.documentElement.dir = dir;
      document.documentElement.lang = lang;
      document.getElementById("barq-boot-theme")?.remove();
    },
  );

  // Default tokens live statically in `../theme.ts` (`<head>`) and URL-selected
  // overrides run before first paint via `theme-boot.js`, so skip SSR runtime
  // theme registration to avoid emitting a late `<body>` `#barq-css-late` block
  // that would override `<head>` before hydration.
  const isBrowser = typeof document !== "undefined";

  return (
    <ArcProvider
      theme={isBrowser ? settings().preset.theme : undefined}
      density={isBrowser ? settings().density : undefined}
      contrast={settings().contrast ? "high" : undefined}
      locale={localeOf(settings().dir)}
    >
      <Show
        when={!settings().embedded && settings().solo === undefined}
        fallback={
          <main class={settings().solo === undefined ? page : solo}>
            <Outlet />
          </main>
        }
      >
        <AppShell
          navigation={NAVIGATION}
          header={<Brand />}
          actions={<Controls api={api} />}
          side={settings().dir === "rtl" ? "right" : "left"}
          classes={{ root: shell, nav: sidebarNav }}
        >
          <Show
            when={settings().viewport === "desktop"}
            fallback={
              <ViewportFrame viewport={settings().viewport === "phone" ? "phone" : "tablet"} />
            }
          >
            <div class={page}>
              <Outlet />
            </div>
          </Show>
        </AppShell>
        <CommandMenu groups={COMMANDS} placeholder="Search components..." />
      </Show>
    </ArcProvider>
  );
}

function GalleryError(props: ErrorProps) {
  return (
    <main class={page}>
      <ErrorPage error={props.error} reset={props.reset} />
    </main>
  );
}

function GalleryNotFound() {
  return (
    <main class={page}>
      <NotFoundPage />
    </main>
  );
}

export const Route = createRootRoute({
  shellComponent: Shell,
  head: {
    meta: [
      { title: "arc gallery" },
      { name: "description", content: "Every @barqjs/arc component, working." },
    ],
  },
  component: Gallery,
  errorComponent: GalleryError,
  notFoundComponent: GalleryNotFound,
  search: {
    middlewares: [retainSearchParams(["theme", "density", "dir", "contrast", "viewport", "embed"])],
  },
});
