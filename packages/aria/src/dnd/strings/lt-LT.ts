import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Vilkti ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Vilkti ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} pasirinktą elementą`, other: () => `${f.number(Number(v?.count))} pasirinktus elementus` })}`,
  dragDescriptionKeyboard: "Paspauskite „Enter“, kad pradėtumėte vilkti.",
  dragDescriptionKeyboardAlt: "Paspauskite „Alt + Enter“, kad pradėtumėte vilkti.",
  dragDescriptionTouch: "Palieskite dukart, kad pradėtumėte vilkti.",
  dragDescriptionVirtual: "Spustelėkite, kad pradėtumėte vilkti.",
  dragDescriptionLongPress: "Palaikykite nuspaudę, kad pradėtumėte vilkti.",
  dragSelectedKeyboard: (v, f) =>
    `Paspauskite „Enter“, jei norite nuvilkti ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} pasirinktą elementą`, other: () => `${f.number(Number(v?.count))} pasirinktus elementus` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Paspauskite „Alt + Enter“, kad nuvilktumėte ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} pasirinktą elementą`, other: () => `${f.number(Number(v?.count))} pasirinktus elementus` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Nuspaudę palaikykite, kad nuvilktumėte ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} pasirinktą elementą`, other: () => `${f.number(Number(v?.count))} pasirinktus elementus` })}.`,
  dragStartedKeyboard:
    "Pradėta vilkti. Paspauskite „Tab“, kad pereitumėte į tiesioginę paskirties vietą, tada paspauskite „Enter“, kad numestumėte, arba „Escape“, kad atšauktumėte.",
  dragStartedTouch:
    "Pradėta vilkti. Eikite į tiesioginę paskirties vietą, tada palieskite dukart, kad numestumėte.",
  dragStartedVirtual:
    "Pradėta vilkti. Eikite į tiesioginę paskirties vietą ir spustelėkite arba paspauskite „Enter“, kad numestumėte.",
  endDragKeyboard: "Velkama. Paspauskite „Enter“, kad atšauktumėte vilkimą.",
  endDragTouch: "Velkama. Spustelėkite dukart, kad atšauktumėte vilkimą.",
  endDragVirtual: "Velkama. Spustelėkite, kad atšauktumėte vilkimą.",
  dropDescriptionKeyboard:
    "Paspauskite „Enter“, kad numestumėte. Paspauskite „Escape“, kad atšauktumėte vilkimą.",
  dropDescriptionTouch: "Palieskite dukart, kad numestumėte.",
  dropDescriptionVirtual: "Spustelėkite, kad numestumėte.",
  dropCanceled: "Numetimas atšauktas.",
  dropComplete: "Numesta.",
  dropIndicator: "numetimo indikatorius",
  dropOnRoot: "Numesti ant",
  dropOnItem: (v) => `Numesti ant ${text(v?.itemText)}`,
  insertBefore: (v) => `Įterpti prieš ${text(v?.itemText)}`,
  insertBetween: (v) => `Įterpti tarp ${text(v?.beforeItemText)} ir ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Įterpti po ${text(v?.itemText)}`,
};
