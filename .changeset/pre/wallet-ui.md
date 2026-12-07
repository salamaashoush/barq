---
"@barqjs/arc": minor
---

`@barqjs/arc` adds what a wallet's UI repeats. `mountIsland` and `defineIsland` mount arc in a shadow root with its own theme and overlays, its scheme following the page's, for a widget on a React, Vue or plain page. `ProviderPicker` connects a wallet: the ones found, the ones to get, connecting, why one failed with Try again or another to use, and a pairing view with Back. `AccountCard` shows an account's name, status, address, balance and actions, and `AccountAvatar` draws one from its address. `ApprovalReview` takes facts, content, a refusal and a box to tick per group, items with media and a box, a notice's actions and `options` in its foot, and `requestApproval` asks for one in a dialog, answering an open one `false` when another arrives. `FormattedNumber` formats a decimal's text exactly.

A form-level error from the server no longer holds a form's submit: the next submission sends the same values and takes it off, in `FormDialog`, `FormSheet`, `FormPage`, `SettingsSection`, `Wizard` and `SubmitButton`.
