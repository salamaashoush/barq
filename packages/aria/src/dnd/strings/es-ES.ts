import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Arrastrar ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Arrastrar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} elemento seleccionado`, other: () => `${f.number(Number(v?.count))} elementos seleccionados` })}`,
  dragDescriptionKeyboard: "Pulse Intro para empezar a arrastrar.",
  dragDescriptionKeyboardAlt: "Pulse Intro para empezar a arrastrar.",
  dragDescriptionTouch: "Pulse dos veces para iniciar el arrastre.",
  dragDescriptionVirtual: "Haga clic para iniciar el arrastre.",
  dragDescriptionLongPress: "Mantenga pulsado para comenzar a arrastrar.",
  dragSelectedKeyboard: (v, f) =>
    `Pulse Intro para arrastrar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} elemento seleccionado`, other: () => `${f.number(Number(v?.count))} elementos seleccionados` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Pulse Alt + Intro para arrastrar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} elemento seleccionado`, other: () => `${f.number(Number(v?.count))} elementos seleccionados` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Mantenga pulsado para arrastrar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} elemento seleccionado`, other: () => `${f.number(Number(v?.count))} elementos seleccionados` })}.`,
  dragStartedKeyboard:
    "Se ha empezado a arrastrar. Pulse el tabulador para ir al destino donde se vaya a colocar y, a continuación, pulse Intro para soltar, o pulse Escape para cancelar.",
  dragStartedTouch:
    "Se ha empezado a arrastrar. Vaya al destino donde se vaya a colocar y, a continuación, pulse dos veces para soltar.",
  dragStartedVirtual:
    "Se ha empezado a arrastrar. Vaya al destino donde se vaya a colocar y, a continuación, haga clic o pulse Intro para soltar.",
  endDragKeyboard: "Arrastrando. Pulse Intro para cancelar el arrastre.",
  endDragTouch: "Arrastrando. Pulse dos veces para cancelar el arrastre.",
  endDragVirtual: "Arrastrando. Haga clic para cancelar el arrastre.",
  dropDescriptionKeyboard: "Pulse Intro para soltar. Pulse Escape para cancelar el arrastre.",
  dropDescriptionTouch: "Pulse dos veces para soltar.",
  dropDescriptionVirtual: "Haga clic para soltar.",
  dropCanceled: "Se ha cancelado la colocación.",
  dropComplete: "Colocación finalizada.",
  dropIndicator: "indicador de colocación",
  dropOnRoot: "Soltar en",
  dropOnItem: (v) => `Soltar en ${text(v?.itemText)}`,
  insertBefore: (v) => `Insertar antes de ${text(v?.itemText)}`,
  insertBetween: (v) => `Insertar entre ${text(v?.beforeItemText)} y ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Insertar después de ${text(v?.itemText)}`,
};
