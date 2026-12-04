/** What drag and drop says, to a screen reader and in descriptions. */

import { type LocaleLoader, StringDictionary } from "../i18n.ts";
import { text } from "./strings/text.ts";

export type DndMessage =
  | "dragItem"
  | "dragSelectedItems"
  | "dragDescriptionKeyboard"
  | "dragDescriptionKeyboardAlt"
  | "dragDescriptionTouch"
  | "dragDescriptionVirtual"
  | "dragDescriptionLongPress"
  | "dragSelectedKeyboard"
  | "dragSelectedKeyboardAlt"
  | "dragSelectedLongPress"
  | "dragStartedKeyboard"
  | "dragStartedTouch"
  | "dragStartedVirtual"
  | "endDragKeyboard"
  | "endDragTouch"
  | "endDragVirtual"
  | "dropDescriptionKeyboard"
  | "dropDescriptionTouch"
  | "dropDescriptionVirtual"
  | "dropCanceled"
  | "dropComplete"
  | "dropIndicator"
  | "dropOnRoot"
  | "dropOnItem"
  | "insertBefore"
  | "insertBetween"
  | "insertAfter";

// Every locale but the fallback is a module of its own, fetched the first
// time a page reads it.
const LOADERS: Record<string, LocaleLoader<DndMessage>> = {
  "ar-AE": () => import("./strings/ar-AE.ts").then((module) => module.strings),
  "bg-BG": () => import("./strings/bg-BG.ts").then((module) => module.strings),
  "cs-CZ": () => import("./strings/cs-CZ.ts").then((module) => module.strings),
  "da-DK": () => import("./strings/da-DK.ts").then((module) => module.strings),
  "de-DE": () => import("./strings/de-DE.ts").then((module) => module.strings),
  "el-GR": () => import("./strings/el-GR.ts").then((module) => module.strings),
  "es-ES": () => import("./strings/es-ES.ts").then((module) => module.strings),
  "et-EE": () => import("./strings/et-EE.ts").then((module) => module.strings),
  "fi-FI": () => import("./strings/fi-FI.ts").then((module) => module.strings),
  "fr-FR": () => import("./strings/fr-FR.ts").then((module) => module.strings),
  "he-IL": () => import("./strings/he-IL.ts").then((module) => module.strings),
  "hr-HR": () => import("./strings/hr-HR.ts").then((module) => module.strings),
  "hu-HU": () => import("./strings/hu-HU.ts").then((module) => module.strings),
  "it-IT": () => import("./strings/it-IT.ts").then((module) => module.strings),
  "ja-JP": () => import("./strings/ja-JP.ts").then((module) => module.strings),
  "ko-KR": () => import("./strings/ko-KR.ts").then((module) => module.strings),
  "lt-LT": () => import("./strings/lt-LT.ts").then((module) => module.strings),
  "lv-LV": () => import("./strings/lv-LV.ts").then((module) => module.strings),
  "nb-NO": () => import("./strings/nb-NO.ts").then((module) => module.strings),
  "nl-NL": () => import("./strings/nl-NL.ts").then((module) => module.strings),
  "pl-PL": () => import("./strings/pl-PL.ts").then((module) => module.strings),
  "pt-BR": () => import("./strings/pt-BR.ts").then((module) => module.strings),
  "pt-PT": () => import("./strings/pt-PT.ts").then((module) => module.strings),
  "ro-RO": () => import("./strings/ro-RO.ts").then((module) => module.strings),
  "ru-RU": () => import("./strings/ru-RU.ts").then((module) => module.strings),
  "sk-SK": () => import("./strings/sk-SK.ts").then((module) => module.strings),
  "sl-SI": () => import("./strings/sl-SI.ts").then((module) => module.strings),
  "sr-SP": () => import("./strings/sr-SP.ts").then((module) => module.strings),
  "sv-SE": () => import("./strings/sv-SE.ts").then((module) => module.strings),
  "tr-TR": () => import("./strings/tr-TR.ts").then((module) => module.strings),
  "uk-UA": () => import("./strings/uk-UA.ts").then((module) => module.strings),
  "zh-CN": () => import("./strings/zh-CN.ts").then((module) => module.strings),
  "zh-TW": () => import("./strings/zh-TW.ts").then((module) => module.strings),
};

export const dndStrings: StringDictionary<DndMessage> = new StringDictionary<DndMessage>(
  {
    "en-US": {
      dragItem: (v) => `Drag ${text(v?.itemText)}`,
      dragSelectedItems: (v, f) =>
        `Drag ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} selected item`, other: () => `${f.number(Number(v?.count))} selected items` })}`,
      dragDescriptionKeyboard: "Press Enter to start dragging.",
      dragDescriptionKeyboardAlt: "Press Alt + Enter to start dragging.",
      dragDescriptionTouch: "Double tap to start dragging.",
      dragDescriptionVirtual: "Click to start dragging.",
      dragDescriptionLongPress: "Long press to start dragging.",
      dragSelectedKeyboard: (v, f) =>
        `Press Enter to drag ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} selected item`, other: () => `${f.number(Number(v?.count))} selected items` })}.`,
      dragSelectedKeyboardAlt: (v, f) =>
        `Press Alt + Enter to drag ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} selected item`, other: () => `${f.number(Number(v?.count))} selected items` })}.`,
      dragSelectedLongPress: (v, f) =>
        `Long press to drag ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} selected item`, other: () => `${f.number(Number(v?.count))} selected items` })}.`,
      dragStartedKeyboard:
        "Started dragging. Press Tab to navigate to a drop target, then press Enter to drop, or press Escape to cancel.",
      dragStartedTouch: "Started dragging. Navigate to a drop target, then double tap to drop.",
      dragStartedVirtual:
        "Started dragging. Navigate to a drop target, then click or press Enter to drop.",
      endDragKeyboard: "Dragging. Press Enter to cancel drag.",
      endDragTouch: "Dragging. Double tap to cancel drag.",
      endDragVirtual: "Dragging. Click to cancel drag.",
      dropDescriptionKeyboard: "Press Enter to drop. Press Escape to cancel drag.",
      dropDescriptionTouch: "Double tap to drop.",
      dropDescriptionVirtual: "Click to drop.",
      dropCanceled: "Drop canceled.",
      dropComplete: "Drop complete.",
      dropIndicator: "drop indicator",
      dropOnRoot: "Drop on",
      dropOnItem: (v) => `Drop on ${text(v?.itemText)}`,
      insertBefore: (v) => `Insert before ${text(v?.itemText)}`,
      insertBetween: (v) =>
        `Insert between ${text(v?.beforeItemText)} and ${text(v?.afterItemText)}`,
      insertAfter: (v) => `Insert after ${text(v?.itemText)}`,
    },
  },
  "en-US",
  LOADERS,
);
