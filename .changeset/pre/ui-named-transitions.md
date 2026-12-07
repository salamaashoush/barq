---
"@barqjs/ui": patch
---

Button, Badge, Toggle, Tabs, Switch, Progress, Accordion, Sidebar's rail, NavigationMenu's links and InputOTP's slots transition the properties they change (colours, border, shadow, opacity, translate, and `transform` for Progress's fill) rather than `all`, so a press no longer runs a paint transition on every property that differs.
