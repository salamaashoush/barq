---
"@barqjs/aria": minor
"@barqjs/ui": minor
---

`@barqjs/aria`'s `drawerDrag` and `toastSwipe` sit on `pan`. `drawerDrag`'s `start`, `move` and `end` take pan events and `end` reads the pan's release velocity; `toastSwipe` returns `swipeProps` for the toast's element, and `track` and `release` are gone, along with `start`, `move`, `end` and `cancel`, since the pan owns the pointer and its cleanup. It takes `isDisabled` and `now`. Speeds are in px/s: the drawer's `velocity` default 0.4 px/ms is 400 px/s and the toast's 0.11 is 110.

`@barqjs/ui`'s `Drawer`, `Toast` and `Toaster` follow a pointer once it has moved 3px with a mouse, 6 with a pen or 10 with a finger, measured from where it went down. A drag that starts on a button inside a drawer now moves it, as Vaul's does, while a tap on the button is still the button's, and the click after a drag is swallowed.
