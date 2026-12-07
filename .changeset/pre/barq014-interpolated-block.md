---
"@barqjs/compiler": patch
---

BARQ014 says why when a `css` block is interpolated where a declaration goes (`` css`${base}; padding: 4px` ``): a block is a class name, so the classes join on the element or the shared properties move to `atoms`. It used to report only the parser's "expect token `:`".
