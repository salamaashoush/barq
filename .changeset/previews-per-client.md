---
"@barqjs/arc-playground": patch
---

Any number of previews run on one page. The preview origin's service worker sends each request through the port of the page that made it, a page load or a worker taking the port of the page that started it, rather than through whichever playground connected last; and each `PreviewFrame` answers only its own frame and the tabs it opened. Each preview keeps its own build, console, updates and address, as does a tab opened from it.
