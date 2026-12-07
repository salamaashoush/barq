---
"@barqjs/arc": minor
"@barqjs/arc-workbench": minor
---

`TreeView` takes `openOn="enter"`: a press or the arrows select, Enter or a double press runs `onAction`, and `onPreview` hears the single press. `FileExplorer` uses it, so `onOpen(path, { preview })` previews on a press and keeps the file on Enter or a double press.
