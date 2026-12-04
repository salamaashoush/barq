import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Povucite stavku ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Povucite ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} odabranu stavku`, other: () => `ovoliko odabranih stavki: ${f.number(Number(v?.count))}` })}`,
  dragDescriptionKeyboard: "Pritisnite Enter da biste počeli povlačiti.",
  dragDescriptionKeyboardAlt: "Pritisnite Alt + Enter za početak povlačenja.",
  dragDescriptionTouch: "Dvaput dodirnite da biste počeli povlačiti.",
  dragDescriptionVirtual: "Kliknite da biste počeli povlačiti.",
  dragDescriptionLongPress: "Dugo pritisnite za početak povlačenja.",
  dragSelectedKeyboard: (v, f) =>
    `Pritisnite Enter za povlačenje ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} odabrana stavka`, other: () => `${f.number(Number(v?.count))} odabrane stavke` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Pritisnite Alt + Enter za povlačenje ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} odabrana stavka`, other: () => `${f.number(Number(v?.count))} odabrane stavke` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Dugo pritisnite za povlačenje ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} odabrana stavka`, other: () => `${f.number(Number(v?.count))} odabrane stavke` })}.`,
  dragStartedKeyboard:
    "Počeli ste povlačiti. Pritisnite tipku tabulatora da biste došli do cilja ispuštanja, a zatim Enter da biste ispustili stavku ili Escape da biste prekinuli povlačenje.",
  dragStartedTouch:
    "Počeli ste povlačiti. Dođite do cilja ispuštanja, a zatim dvaput dodirnite da biste ispustili stavku.",
  dragStartedVirtual:
    "Počeli ste povlačiti. Dođite do cilja ispuštanja, a zatim kliknite ili pritisnite Enter da biste ispustili stavku.",
  endDragKeyboard: "Povlačenje. Pritisnite Enter da biste prekinuli povlačenje.",
  endDragTouch: "Povlačenje. Dvaput dodirnite da biste prekinuli povlačenje.",
  endDragVirtual: "Povlačenje. Kliknite da biste prekinuli povlačenje.",
  dropDescriptionKeyboard:
    "Pritisnite Enter da biste ispustili stavku. Pritisnite Escape da biste prekinuli povlačenje.",
  dropDescriptionTouch: "Dvaput dodirnite da biste ispustili stavku.",
  dropDescriptionVirtual: "Kliknite da biste ispustili stavku.",
  dropCanceled: "Povlačenje je prekinuto.",
  dropComplete: "Ispuštanje je dovršeno.",
  dropIndicator: "pokazatelj ispuštanja",
  dropOnRoot: "Ispustite na",
  dropOnItem: (v) => `Ispustite na stavku ${text(v?.itemText)}`,
  insertBefore: (v) => `Ispustite ispred stavke ${text(v?.itemText)}`,
  insertBetween: (v) =>
    `Umetnite između stavki ${text(v?.beforeItemText)} i ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Umetnite iza stavke ${text(v?.itemText)}`,
};
