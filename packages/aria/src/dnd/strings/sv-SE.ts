import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Dra ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Dra ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valt objekt`, other: () => `${f.number(Number(v?.count))} valda objekt` })}`,
  dragDescriptionKeyboard: "Tryck på enter för att börja dra.",
  dragDescriptionKeyboardAlt: "Tryck på Alt + Retur för att börja dra.",
  dragDescriptionTouch: "Dubbeltryck för att börja dra.",
  dragDescriptionVirtual: "Klicka för att börja dra.",
  dragDescriptionLongPress: "Tryck länge för att börja dra.",
  dragSelectedKeyboard: (v, f) =>
    `Tryck på Retur för att dra ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} markerat objekt`, other: () => `${f.number(Number(v?.count))} markerade objekt` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Tryck på Alt + Retur för att dra ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} markerat objekt`, other: () => `${f.number(Number(v?.count))} markerade objekt` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Tryck länge för att dra ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} markerat objekt`, other: () => `${f.number(Number(v?.count))} markerade objekt` })}.`,
  dragStartedKeyboard:
    "Börja dra. Tryck på tabb för att navigera till målet, tryck på enter för att släppa eller på escape för att avbryta.",
  dragStartedTouch: "Börja dra. Navigera till ett mål och dubbeltryck för att släppa.",
  dragStartedVirtual:
    "Börja dra. Navigera till ett mål och klicka eller tryck på enter för att släppa.",
  endDragKeyboard: "Drar. Tryck på enter för att avbryta dragåtgärd.",
  endDragTouch: "Drar. Dubbeltryck för att avbryta dragåtgärd.",
  endDragVirtual: "Drar. Klicka för att avbryta dragåtgärd.",
  dropDescriptionKeyboard:
    "Tryck på enter för att släppa. Tryck på escape för att avbryta dragåtgärd.",
  dropDescriptionTouch: "Dubbeltryck för att släppa.",
  dropDescriptionVirtual: "Klicka för att släppa.",
  dropCanceled: "Släppåtgärd avbröts.",
  dropComplete: "Släppåtgärd klar.",
  dropIndicator: "släppindikator",
  dropOnRoot: "Släpp på",
  dropOnItem: (v) => `Släpp på ${text(v?.itemText)}`,
  insertBefore: (v) => `Infoga före ${text(v?.itemText)}`,
  insertBetween: (v) => `Infoga mellan ${text(v?.beforeItemText)} och ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Infoga efter ${text(v?.itemText)}`,
};
