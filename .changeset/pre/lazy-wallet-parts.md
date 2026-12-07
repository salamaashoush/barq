---
"@barqjs/arc": minor
---

Three parts fetch the code a first press does not need when they are first used. `ContextPicker`'s filter and list (command and combobox code) load when it opens, starting on hover or focus, and take focus when they land; `quickPick`'s dialog loads when it asks. `ResponsiveOverlay` loads its drawer only when it draws a sheet, on a phone or under a finger, and a tap on its trigger in the meantime opens the sheet once it lands. `QrCode` loads its encoder with the first code it draws, holding its size meanwhile. `encodeQrMatrix`, `QR_MAX_BYTES` and `QrMatrix` are exported as before.
