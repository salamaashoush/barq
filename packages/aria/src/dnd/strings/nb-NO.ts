import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Dra ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Dra ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} merket element`, other: () => `${f.number(Number(v?.count))} merkede elementer` })}`,
  dragDescriptionKeyboard: "Trykk på Enter for å begynne å dra.",
  dragDescriptionKeyboardAlt: "Trykk på Alt + Enter for å begynne å dra.",
  dragDescriptionTouch: "Dobbelttrykk for å begynne å dra.",
  dragDescriptionVirtual: "Klikk for å begynne å dra.",
  dragDescriptionLongPress: "Trykk lenge for å begynne å dra.",
  dragSelectedKeyboard: (v, f) =>
    `Trykk Enter for å dra ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valgt element`, other: () => `${f.number(Number(v?.count))} valgte elementer` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Trykk på Alt + Enter for å dra ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valgt element`, other: () => `${f.number(Number(v?.count))} valgte elementer` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Trykk lenge for å dra ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valgt element`, other: () => `${f.number(Number(v?.count))} valgte elementer` })}.`,
  dragStartedKeyboard:
    "Begynte å dra. Trykk på Tab for å navigere til et mål, og trykk deretter på Enter for å slippe eller på Esc for å avbryte.",
  dragStartedTouch: "Begynte å dra. Naviger til et mål, og dobbelttrykk for å slippe.",
  dragStartedVirtual:
    "Begynte å dra. Naviger til et mål, og klikk eller trykk på Enter for å slippe.",
  endDragKeyboard: "Drar. Trykk på Enter hvis du vil avbryte.",
  endDragTouch: "Drar. Dobbelttrykk hvis du vil avbryte.",
  endDragVirtual: "Drar. Klikk hvis du vil avbryte.",
  dropDescriptionKeyboard:
    "Trykk på Enter for å slippe. Trykk på Esc hvis du vil avbryte draingen.",
  dropDescriptionTouch: "Dobbelttrykk for å slippe.",
  dropDescriptionVirtual: "Klikk for å slippe.",
  dropCanceled: "Avbrøt slipping.",
  dropComplete: "Slippingen er fullført.",
  dropIndicator: "slippeindikator",
  dropOnRoot: "Slipp på",
  dropOnItem: (v) => `Slipp på ${text(v?.itemText)}`,
  insertBefore: (v) => `Sett inn før ${text(v?.itemText)}`,
  insertBetween: (v) => `Sett inn mellom ${text(v?.beforeItemText)} og ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Sett inn etter ${text(v?.itemText)}`,
};
