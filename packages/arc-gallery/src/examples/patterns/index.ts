import type { Demos } from "../../gallery/types.ts";
import CiOpsActivity from "./ci-ops-activity.tsx";
import ciOpsActivity from "./ci-ops-activity.tsx?raw";
import CollabConflict from "./collab-conflict.tsx";
import collabConflict from "./collab-conflict.tsx?raw";
import DocsBilling from "./docs-billing.tsx";
import docsBilling from "./docs-billing.tsx?raw";
import MediaFocus from "./media-focus.tsx";
import mediaFocus from "./media-focus.tsx?raw";
import MonacoCoverage from "./monaco-coverage.tsx";
import monacoCoverage from "./monaco-coverage.tsx?raw";
import MonacoLanguage from "./monaco-language.tsx";
import monacoLanguage from "./monaco-language.tsx?raw";
import MonacoThemes from "./monaco-themes.tsx";
import monacoThemes from "./monaco-themes.tsx?raw";
import OnboardingTriage from "./onboarding-triage.tsx";
import onboardingTriage from "./onboarding-triage.tsx?raw";
import ScheduleLearning from "./schedule-learning.tsx";
import scheduleLearning from "./schedule-learning.tsx?raw";
import SecurityQr from "./security-qr.tsx";
import securityQr from "./security-qr.tsx?raw";
import Wallet from "./wallet.tsx";
import wallet from "./wallet.tsx?raw";

export const demos: Demos = {
  "onboarding-triage": { component: OnboardingTriage, code: onboardingTriage },
  "media-focus": { component: MediaFocus, code: mediaFocus },
  "collab-conflict": { component: CollabConflict, code: collabConflict },
  "security-qr": { component: SecurityQr, code: securityQr },
  wallet: { component: Wallet, code: wallet },
  "docs-billing": { component: DocsBilling, code: docsBilling },
  "schedule-learning": { component: ScheduleLearning, code: scheduleLearning },
  "ci-ops-activity": { component: CiOpsActivity, code: ciOpsActivity },
  "monaco-themes": { component: MonacoThemes, code: monacoThemes },
  "monaco-language": { component: MonacoLanguage, code: monacoLanguage },
  "monaco-coverage": { component: MonacoCoverage, code: monacoCoverage },
};
