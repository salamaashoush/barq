---
"@barqjs/core": minor
"@barqjs/arc": minor
"@barqjs/arc-workbench": minor
"@barqjs/arc-monaco": patch
"@barqjs/arc-code": patch
"@barqjs/aria": patch
"@barqjs/ui": patch
---

`@barqjs/core`'s `children()` carries `isEmpty()`: whether the resolved parts draw nothing, which a conditional JSX prop compiled to a Block cannot say through `!== undefined`.

`@barqjs/arc` adds `Given`, which draws a wrapper around a part only while it has content, resolved where it is drawn; `ContextPicker`, `DetailSheet`, `ResponsiveOverlay`, `FormDialog`, `FormSheet`, `Tearsheet` and `Coachmark` use it. `confirm()` text fields take `secret` for a password. `CommandMenu` opens on F1 as well as Mod+K. `Meter` fills the line it sits in.

`@barqjs/arc-workbench`'s `ReplCommand.args` also receives a `ReplArgument`, the index of the argument typed and the ones before it. Enter runs a REPL command typed in full. A view's or panel's Show command moves focus into it.

`@barqjs/arc-monaco` leaves F1 to the page's palette. `@barqjs/arc-code`'s gutter paints the surface colour, `--code-surface`, so scrolled code does not show through it.

`@barqjs/ui` draws page-wide hosts in the first `<Hosts />` only, and `@barqjs/aria`'s `ariaHideOutside` keeps a target's shadow hosts visible, so a second provider in a shadow root no longer locks the page.
