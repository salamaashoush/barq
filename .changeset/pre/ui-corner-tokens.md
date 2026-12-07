---
"@barqjs/ui": patch
---

Every corner reads ui's radius tokens (`--radius-sm`, `--radius-md`, `--radius-xl`, `--radius-2xl`, `--radius-4xl`) rather than its own multiple of `--radius`, so a scale that sets the tokens sets every corner; the values are unchanged. A small button's and a small toggle's text is `--text-xs` rather than 12.8px, and `Toggle`, `ToggleGroup` and `NativeSelect` take `size="xs"`, 24px, for an editor's bars.
