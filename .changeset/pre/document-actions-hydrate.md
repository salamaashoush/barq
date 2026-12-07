---
"@barqjs/arc-workbench": patch
---

`DocumentArea` builds the shown editor's actions where the tab strip draws them, and asks the editor whether it has any without building them, so a server-rendered editor with actions hydrates in place.
