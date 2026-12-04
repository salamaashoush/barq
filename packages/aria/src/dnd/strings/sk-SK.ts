import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Presunúť položku ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Presunúť ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} vybratú položku`, other: () => `${f.number(Number(v?.count))} vybraté položky` })}`,
  dragDescriptionKeyboard: "Stlačením klávesu Enter začnete presúvanie.",
  dragDescriptionKeyboardAlt: "Stlačením klávesov Alt + Enter začnete presúvanie.",
  dragDescriptionTouch: "Dvojitým kliknutím začnete presúvanie.",
  dragDescriptionVirtual: "Kliknutím začnete presúvanie.",
  dragDescriptionLongPress: "Dlhým stlačením začnete presúvanie.",
  dragSelectedKeyboard: (v, f) =>
    `Stlačením klávesu Enter presuniete ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} vybratú položku`, other: () => `${f.number(Number(v?.count))} vybratých položiek` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Stlačením klávesov Alt + Enter presuniete ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} vybratú položku`, other: () => `${f.number(Number(v?.count))} vybratých položiek` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Dlhým stlačením presuniete ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} vybratú položku`, other: () => `${f.number(Number(v?.count))} vybratých položiek` })}.`,
  dragStartedKeyboard:
    "Presúvanie sa začalo. Do cieľového umiestnenia prejdete stlačením klávesu Tab. Ak chcete položku umiestniť, stlačte kláves Enter alebo stlačte kláves Esc, ak chcete presúvanie zrušiť.",
  dragStartedTouch:
    "Presúvanie sa začalo. Prejdite na cieľové umiestnenie a dvojitým kliknutím umiestnite položku.",
  dragStartedVirtual:
    "Presúvanie sa začalo. Prejdite na cieľové umiestnenie a kliknutím alebo stlačením klávesu Enter umiestnite položku.",
  endDragKeyboard: "Prebieha presúvanie. Ak ho chcete zrušiť, stlačte kláves Enter.",
  endDragTouch: "Prebieha presúvanie. Dvojitým kliknutím ho môžete zrušiť.",
  endDragVirtual: "Prebieha presúvanie.",
  dropDescriptionKeyboard:
    "Stlačením klávesu Enter umiestnite položku. Stlačením klávesu Esc zrušíte presúvanie.",
  dropDescriptionTouch: "Dvojitým kliknutím umiestnite položku.",
  dropDescriptionVirtual: "Kliknutím umiestnite položku.",
  dropCanceled: "Umiestnenie zrušené.",
  dropComplete: "Umiestnenie dokončené.",
  dropIndicator: "indikátor umiestnenia",
  dropOnRoot: "Umiestniť na",
  dropOnItem: (v) => `Umiestniť na položku ${text(v?.itemText)}`,
  insertBefore: (v) => `Vložiť pred položku ${text(v?.itemText)}`,
  insertBetween: (v) =>
    `Vložiť medzi položky ${text(v?.beforeItemText)} a ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Vložiť za položku ${text(v?.itemText)}`,
};
