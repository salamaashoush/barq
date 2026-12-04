import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Povleci ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Povlecite ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} izbran element`, other: () => `izbrane elemente (${f.number(Number(v?.count))})` })}`,
  dragDescriptionKeyboard: "Pritisnite tipko Enter za začetek vlečenja.",
  dragDescriptionKeyboardAlt: "Pritisnite tipki Alt + Enter za začetek vlečenja.",
  dragDescriptionTouch: "Dvotapnite za začetek vlečenja.",
  dragDescriptionVirtual: "Kliknite za začetek vlečenja.",
  dragDescriptionLongPress: "Pritisnite in zadržite za začetek vlečenja.",
  dragSelectedKeyboard: (v, f) =>
    `Pritisnite tipko Enter, da povlečete ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} izbrani element`, other: () => `${f.number(Number(v?.count))} izbranih elementov` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Pritisnite tipki Alt + Enter, da povlečete ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} izbrani element`, other: () => `${f.number(Number(v?.count))} izbranih elementov` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Pritisnite in zadržite, da povlečete ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} izbrani element`, other: () => `${f.number(Number(v?.count))} izbranih elementov` })}.`,
  dragStartedKeyboard:
    "Vlečenje se je začelo. Pritisnite tipko Tab za pomik na mesto, kamor želite spustiti elemente, in pritisnite tipko Enter, da jih spustite, ali tipko Escape, da prekličete postopek.",
  dragStartedTouch:
    "Vlečenje se je začelo. Pomaknite se na mesto, kamor želite spustiti elemente, in dvotapnite, da jih spustite.",
  dragStartedVirtual:
    "Vlečenje se je začelo. Pomaknite se na mesto, kamor želite spustiti elemente, in kliknite ali pritisnite tipko Enter, da jih spustite.",
  endDragKeyboard: "Vlečenje. Pritisnite tipko Enter za preklic vlečenja.",
  endDragTouch: "Vlečenje. Dvotapnite za preklic vlečenja.",
  endDragVirtual: "Vlečenje. Kliknite, da prekličete vlečenje.",
  dropDescriptionKeyboard:
    "Pritisnite tipko Enter, da spustite. Pritisnite tipko Escape, da prekličete vlečenje.",
  dropDescriptionTouch: "Dvotapnite, da spustite.",
  dropDescriptionVirtual: "Kliknite, da spustite.",
  dropCanceled: "Spust je preklican.",
  dropComplete: "Spust je končan.",
  dropIndicator: "indikator spusta",
  dropOnRoot: "Spusti na mesto",
  dropOnItem: (v) => `Spusti na mesto ${text(v?.itemText)}`,
  insertBefore: (v) => `Vstavi pred ${text(v?.itemText)}`,
  insertBetween: (v) => `Vstavi med ${text(v?.beforeItemText)} in ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Vstavi za ${text(v?.itemText)}`,
};
