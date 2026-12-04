import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `${text(v?.itemText)} slepen`,
  dragSelectedItems: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} geselecteerd item`, other: () => `${f.number(Number(v?.count))} geselecteerde items` })} slepen`,
  dragDescriptionKeyboard: "Druk op Enter om te slepen.",
  dragDescriptionKeyboardAlt: "Druk op Alt + Enter om te slepen.",
  dragDescriptionTouch: "Dubbeltik om te slepen.",
  dragDescriptionVirtual: "Klik om met slepen te starten.",
  dragDescriptionLongPress: "Houd lang ingedrukt om te slepen.",
  dragSelectedKeyboard: (v, f) =>
    `Druk op Enter om ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} geselecteerd item`, other: () => `${f.number(Number(v?.count))} geselecteerde items` })} te slepen.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Druk op Alt + Enter om ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} geselecteerd item`, other: () => `${f.number(Number(v?.count))} geselecteerde items` })} te slepen.`,
  dragSelectedLongPress: (v, f) =>
    `Houd lang ingedrukt om ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} geselecteerd item`, other: () => `${f.number(Number(v?.count))} geselecteerde items` })} te slepen.`,
  dragStartedKeyboard:
    "Begonnen met slepen. Druk op Tab om naar een locatie te gaan. Druk dan op Enter om neer te zetten, of op Esc om te annuleren.",
  dragStartedTouch:
    "Begonnen met slepen. Ga naar de gewenste locatie en dubbeltik om neer te zetten.",
  dragStartedVirtual:
    "Begonnen met slepen. Ga naar de gewenste locatie en klik of druk op Enter om neer te zetten.",
  endDragKeyboard: "Bezig met slepen. Druk op Enter om te annuleren.",
  endDragTouch: "Bezig met slepen. Dubbeltik om te annuleren.",
  endDragVirtual: "Bezig met slepen. Klik om te annuleren.",
  dropDescriptionKeyboard:
    "Druk op Enter om neer te zetten. Druk op Esc om het slepen te annuleren.",
  dropDescriptionTouch: "Dubbeltik om neer te zetten.",
  dropDescriptionVirtual: "Klik om neer te zetten.",
  dropCanceled: "Neerzetten geannuleerd.",
  dropComplete: "Neerzetten voltooid.",
  dropIndicator: "aanwijzer voor neerzetten",
  dropOnRoot: "Neerzetten op",
  dropOnItem: (v) => `Neerzetten op ${text(v?.itemText)}`,
  insertBefore: (v) => `Plaatsen vóór ${text(v?.itemText)}`,
  insertBetween: (v) => `Plaatsen tussen ${text(v?.beforeItemText)} en ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Plaatsen na ${text(v?.itemText)}`,
};
