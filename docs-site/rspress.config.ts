import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type RspressPlugin } from '@rspress/core';
import { pluginLlms } from '@rspress/plugin-llms';
import { RemarkCodeBlockToGlobalComponentPluginFactory } from 'rspress-plugin-devkit';

const here = path.dirname(fileURLToPath(import.meta.url));
const rawBase = process.env.DOCS_BASE_PATH ?? '/';
const basePath = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

function barqMermaidPlugin(): RspressPlugin {
  const remarkMermaid = new RemarkCodeBlockToGlobalComponentPluginFactory({
    components: [
      {
        lang: 'mermaid',
        componentPath: path.join(here, 'theme/components/BarqMermaid.tsx'),
        childrenProvider: () => [],
        propsProvider: (code: string) => ({ code }),
      },
    ],
  });
  return {
    name: 'barq-mermaid',
    markdown: {
      remarkPlugins: [remarkMermaid.remarkPlugin],
      globalComponents: remarkMermaid.mdxComponents,
    },
    builderConfig: remarkMermaid.builderConfig,
  };
}

const SITE_DESCRIPTION =
  'Full-stack web framework with fine-grained signals, a Rust Oxc JSX & atomic CSS compiler, 32+ compile-time diagnostics, typed file routing & server functions, and a 3-tier accessible design system.';

export default defineConfig({
  root: path.join(here, 'docs'),
  base: basePath,
  outDir: 'doc_build',
  title: 'Barq',
  description: SITE_DESCRIPTION,
  lang: 'en',
  icon: '/favicon.svg',
  logo: {
    light: '/logo-light.svg',
    dark: '/logo-dark.svg',
  },
  logoText: '',
  globalStyles: path.join(here, 'theme/theme.css'),
  llms: false,
  plugins: [
    barqMermaidPlugin(),
    pluginLlms({
      exclude: ({ page }) => page.routePath === '/',
      mdFiles: { mdxToMd: true },
      llmsTxt: {
        name: 'llms.txt',
        onTitleGenerate: () =>
          `# Barq\n\n> ${SITE_DESCRIPTION}\n`,
      },
      llmsFullTxt: { name: 'llms-full.txt' },
    }),
  ],
  head: [
    ['meta', { name: 'theme-color', content: '#07090f' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    [
      'link',
      {
        rel: 'preconnect',
        href: 'https://fonts.gstatic.com',
        crossorigin: '',
      },
    ],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap',
      },
    ],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'Barq' }],
    [
      'meta',
      {
        property: 'og:title',
        content: 'Barq — Full-stack web apps, compiled at lightning speed',
      },
    ],
    ['meta', { property: 'og:description', content: SITE_DESCRIPTION }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    [
      'meta',
      {
        name: 'twitter:title',
        content: 'Barq — Full-stack web apps, compiled at lightning speed',
      },
    ],
    ['meta', { name: 'twitter:description', content: SITE_DESCRIPTION }],
  ],
  themeConfig: {
    darkMode: true,
    enableContentAnimation: true,
    enableScrollToTop: true,
    hideNavbar: 'auto',
    lastUpdated: true,
    llmsUI: {
      placement: 'title',
      viewOptions: ['markdownLink', 'chatgpt', 'claude'],
    },
    editLink: {
      docRepoBaseUrl:
        'https://github.com/salamaashoush/barq/edit/main/docs-site/docs',
    },
    socialLinks: [
      {
        icon: 'github',
        mode: 'link',
        content: 'https://github.com/salamaashoush/barq',
      },
    ],
    nav: [
      { text: 'Guide', link: '/guide/getting-started' },
      { text: 'Compiler', link: '/compiler/how-it-works' },
      { text: 'Reference', link: '/reference/packages' },
      {
        text: 'Galleries',
        items: [
          {
            text: 'UI Gallery ↗',
            link: `${basePath}ui/`,
          },
          {
            text: 'Arc Gallery ↗',
            link: `${basePath}arc/`,
          },
          {
            text: 'Design System Guide',
            link: '/guide/design-system',
          },
        ],
      },
    ],
    sidebar: {
      '/': [
        {
          text: 'Guide',
          items: [
            { text: 'Getting Started', link: '/guide/getting-started' },
            { text: 'Reactivity & Signals', link: '/guide/reactivity' },
            { text: 'Components & JSX', link: '/guide/components-and-jsx' },
            { text: 'Styling & Atomic CSS', link: '/guide/styling-and-css' },
            { text: 'Typed File Routing', link: '/guide/routing' },
            {
              text: 'Full-Stack & Start',
              link: '/guide/full-stack-and-start',
            },
            { text: 'Data, Tables & Forms', link: '/guide/data-and-forms' },
            { text: 'Design System (Aria · UI · Arc)', link: '/guide/design-system' },
            { text: 'Testing', link: '/guide/testing' },
            {
              text: 'Three.js & Universal Renderers',
              link: '/guide/three-and-universal',
            },
          ],
        },
        {
          text: 'Compiler & Diagnostics',
          items: [
            { text: 'How the Compiler Works', link: '/compiler/how-it-works' },
            {
              text: 'Build Plugins (Vite & Rsbuild)',
              link: '/compiler/build-plugins',
            },
            {
              text: 'Diagnostics (BARQ001–BARQ035)',
              link: '/compiler/diagnostics',
            },
            {
              text: 'AI, Agents & Diagnostics Artifact',
              link: '/compiler/ai-and-agents',
            },
          ],
        },
        {
          text: 'Reference',
          items: [
            { text: 'Packages Overview', link: '/reference/packages' },
            { text: 'CLI Reference', link: '/reference/cli' },
            { text: 'Benchmarks', link: '/reference/benchmarks' },
            { text: 'Comparison', link: '/reference/comparison' },
          ],
        },
        {
          text: 'Live Galleries',
          items: [
            { text: '@barqjs/ui Gallery ↗', link: `${basePath}ui/` },
            { text: '@barqjs/arc Gallery ↗', link: `${basePath}arc/` },
          ],
        },
      ],
    },
    footer: {
      message: 'Released under the MIT License · © Barq contributors',
    },
  },
  markdown: {
    showLineNumbers: true,
    defaultWrapCode: false,
  },
});
