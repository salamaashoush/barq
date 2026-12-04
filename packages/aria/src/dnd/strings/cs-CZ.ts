import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Přetáhnout ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Přetáhnout ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} vybranou položku`, few: () => `${f.number(Number(v?.count))} vybrané položky`, other: () => `${f.number(Number(v?.count))} vybraných položek` })}`,
  dragDescriptionKeyboard: "Stisknutím klávesy Enter začnete s přetahováním.",
  dragDescriptionKeyboardAlt: "Stisknutím Alt + Enter zahájíte přetahování.",
  dragDescriptionTouch: "Poklepáním začnete s přetahováním.",
  dragDescriptionVirtual: "Kliknutím začnete s přetahováním.",
  dragDescriptionLongPress: "Dlouhým stisknutím zahájíte přetahování.",
  dragSelectedKeyboard: (v, f) =>
    `Stisknutím klávesy Enter přetáhněte ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} vybranou položku`, other: () => `${f.number(Number(v?.count))} vybrané položky` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Stisknutím Alt + Enter přetáhněte ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} vybranou položku`, other: () => `${f.number(Number(v?.count))} vybrané položky` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Dlouhým stisknutím přetáhnete ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} vybranou položku`, other: () => `${f.number(Number(v?.count))} vybrané položky` })}.`,
  dragStartedKeyboard:
    "Začněte s přetahováním. Po stisknutí klávesy Tab najděte požadovaný cíl a stisknutím klávesy Enter přetažení dokončete nebo stisknutím klávesy Esc akci zrušte.",
  dragStartedTouch:
    "Začněte s přetahováním. Najděte požadovaný cíl a poklepáním přetažení dokončete.",
  dragStartedVirtual:
    "Začněte s přetahováním. Najděte požadovaný cíl a kliknutím nebo stisknutím klávesy Enter přetažení dokončete.",
  endDragKeyboard: "Probíhá přetahování. Stisknutím klávesy Enter přetažení zrušíte.",
  endDragTouch: "Probíhá přetahování. Poklepáním přetažení zrušíte.",
  endDragVirtual: "Probíhá přetahování. Kliknutím přetažení zrušíte.",
  dropDescriptionKeyboard:
    "Stisknutím klávesy Enter přetažení dokončete nebo stisknutím klávesy Esc akci zrušte.",
  dropDescriptionTouch: "Poklepáním přetažení dokončete.",
  dropDescriptionVirtual: "Kliknutím objekt přetáhněte.",
  dropCanceled: "Přetažení bylo zrušeno.",
  dropComplete: "Přetažení bylo dokončeno.",
  dropIndicator: "indikátor přetažení",
  dropOnRoot: "Přetáhnout na",
  dropOnItem: (v) => `Přetáhnout na ${text(v?.itemText)}`,
  insertBefore: (v) => `Vložit před ${text(v?.itemText)}`,
  insertBetween: (v) => `Vložit mezi ${text(v?.beforeItemText)} a ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Vložit za ${text(v?.itemText)}`,
};
