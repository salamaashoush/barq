---
"@barqjs/compiler": patch
"@barqjs/lexical": patch
"@barqjs/arc": minor
---

A part passed by name as a choice, `actions={x() ? <b /> : undefined}`, follows its condition when the component draws it with `{props.actions}`; it was built once and kept its first arm. Named parts are now compiled the way children are.

`ContentEditable` writes its `serverContent` in any server render, including one run in a process with a DOM, so the page hydrating it agrees with what was written.

`ResponsiveOverlay` takes `size` (`sm` to `xl`) and hands it to its dialog; a popover and a sheet keep their own widths.
