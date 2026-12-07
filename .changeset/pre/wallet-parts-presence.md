---
"@barqjs/arc": patch
---

`AccountCard`, `ProviderPicker` and `ApprovalReview` ask whether a part draws without building it, so a part given conditionally no longer leaves an empty line, a lost default heading or avatar, or a refused look on a group that refuses nothing, and a server render hydrates in order. `ProviderPicker` lists a provider's `accounts` when it is chosen, with Back, connects the one picked (`connect(id, account)`) and, with `createAccount`, offers a new one.
