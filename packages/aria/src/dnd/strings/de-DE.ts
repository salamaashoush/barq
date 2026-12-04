import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `${text(v?.itemText)} ziehen`,
  dragSelectedItems: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} ausgewähltes Objekt`, other: () => `${f.number(Number(v?.count))} ausgewählte Objekte` })} ziehen`,
  dragDescriptionKeyboard: "Drücken Sie die Eingabetaste, um den Ziehvorgang zu starten.",
  dragDescriptionKeyboardAlt: "Alt + Eingabe drücken, um den Ziehvorgang zu starten.",
  dragDescriptionTouch: "Tippen Sie doppelt, um den Ziehvorgang zu starten.",
  dragDescriptionVirtual: "Zum Starten des Ziehvorgangs klicken.",
  dragDescriptionLongPress: "Lang drücken, um mit dem Ziehen zu beginnen.",
  dragSelectedKeyboard: (v, f) =>
    `Eingabetaste drücken, um ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} ausgewähltes Element`, other: () => `${f.number(Number(v?.count))} ausgewählte Elemente` })} zu ziehen.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Alt + Eingabetaste drücken, um ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} ausgewähltes Element`, other: () => `${f.number(Number(v?.count))} ausgewählte Elemente` })} zu ziehen.`,
  dragSelectedLongPress: (v, f) =>
    `Lang drücken, um ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} ausgewähltes Element`, other: () => `${f.number(Number(v?.count))} ausgewählte Elemente` })} zu ziehen.`,
  dragStartedKeyboard:
    "Ziehvorgang gestartet. Drücken Sie die Tabulatortaste, um zu einem Ablegeziel zu navigieren und drücken Sie dann die Eingabetaste, um das Objekt abzulegen, oder Escape, um den Vorgang abzubrechen.",
  dragStartedTouch:
    "Ziehvorgang gestartet. Navigieren Sie zu einem Ablegeziel und tippen Sie doppelt, um das Objekt abzulegen.",
  dragStartedVirtual:
    "Ziehvorgang gestartet. Navigieren Sie zu einem Ablegeziel und klicken Sie oder drücken Sie die Eingabetaste, um das Objekt abzulegen.",
  endDragKeyboard: "Ziehvorgang läuft. Drücken Sie die Eingabetaste, um den Vorgang abzubrechen.",
  endDragTouch: "Ziehvorgang läuft. Tippen Sie doppelt, um den Vorgang abzubrechen.",
  endDragVirtual: "Ziehvorgang läuft. Klicken Sie, um den Vorgang abzubrechen.",
  dropDescriptionKeyboard:
    "Drücken Sie die Eingabetaste, um das Objekt abzulegen. Drücken Sie Escape, um den Vorgang abzubrechen.",
  dropDescriptionTouch: "Tippen Sie doppelt, um das Objekt abzulegen.",
  dropDescriptionVirtual: "Zum Ablegen klicken.",
  dropCanceled: "Ablegen abgebrochen.",
  dropComplete: "Ablegen abgeschlossen.",
  dropIndicator: "Ablegeanzeiger",
  dropOnRoot: "Ablegen auf",
  dropOnItem: (v) => `Auf ${text(v?.itemText)} ablegen`,
  insertBefore: (v) => `Vor ${text(v?.itemText)} einfügen`,
  insertBetween: (v) =>
    `Zwischen ${text(v?.beforeItemText)} und ${text(v?.afterItemText)} einfügen`,
  insertAfter: (v) => `Nach ${text(v?.itemText)} einfügen`,
};
