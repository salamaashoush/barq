import type { Demos } from "../../gallery/types.ts";
import Account from "./account.tsx";
import account from "./account.tsx?raw";
import Connect from "./connect.tsx";
import connect from "./connect.tsx?raw";
import Review from "./review.tsx";
import review from "./review.tsx?raw";
import Themes from "./themes.tsx";
import themes from "./themes.tsx?raw";

export const demos: Demos = {
  connect: { component: Connect, code: connect },
  account: { component: Account, code: account },
  review: { component: Review, code: review },
  themes: { component: Themes, code: themes },
};
