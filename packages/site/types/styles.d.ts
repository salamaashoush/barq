/**
 * Side-effect CSS imports for the two default style sheets statically linked in
 * `__root.tsx` (`nova`) and `home.tsx` (`rhea`). Kept explicit rather than a
 * blanket `*.css` wildcard so missing stylesheets still fail type-checking.
 */
declare module "*/ui/styles/nova.css" {}
declare module "*/ui/styles/rhea.css" {}
