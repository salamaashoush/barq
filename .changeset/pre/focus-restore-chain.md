---
"@barqjs/aria": patch
---

A dialog opened by a command palette's command, such as `confirm()` or `quickPick()` from arc's `CommandMenu`, gives focus back to what opened the palette when it closes, rather than to `<body>`. A focus scope that outlives the scope it opened from stays the active one, and a scope opened while another is closing takes that one's restore target instead of an element on its way out.
