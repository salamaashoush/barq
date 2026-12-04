import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Arrastar ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Arrastar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} item selecionado`, other: () => `${f.number(Number(v?.count))} itens selecionados` })}`,
  dragDescriptionKeyboard: "Prima Enter para iniciar o arrasto.",
  dragDescriptionKeyboardAlt: "Prima Alt + Enter para iniciar o arrasto.",
  dragDescriptionTouch: "Faça duplo toque para começar a arrastar.",
  dragDescriptionVirtual: "Clique para iniciar o arrasto.",
  dragDescriptionLongPress: "Prima longamente para começar a arrastar.",
  dragSelectedKeyboard: (v, f) =>
    `Prima Enter para arrastar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} o item selecionado`, other: () => `${f.number(Number(v?.count))} os itens selecionados` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Prima Alt + Enter para arrastar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} o item selecionado`, other: () => `${f.number(Number(v?.count))} os itens selecionados` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Prima longamente para arrastar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} o item selecionado`, other: () => `${f.number(Number(v?.count))} os itens selecionados` })}.`,
  dragStartedKeyboard:
    "Arrasto iniciado. Prima a tecla de tabulação para navegar para um destino para largar, e em seguida prima Enter para largar ou prima Escape para cancelar.",
  dragStartedTouch:
    "Arrasto iniciado. Navegue para um destino para largar, e em seguida faça duplo toque para largar.",
  dragStartedVirtual:
    "Arrasto iniciado. Navegue para um destino para largar, e em seguida clique ou prima Enter para largar.",
  endDragKeyboard: "A arrastar. Prima Enter para cancelar o arrasto.",
  endDragTouch: "A arrastar. Faça duplo toque para cancelar o arrasto.",
  endDragVirtual: "A arrastar. Clique para cancelar o arrasto.",
  dropDescriptionKeyboard: "Prima Enter para largar. Prima Escape para cancelar o arrasto.",
  dropDescriptionTouch: "Faça duplo toque para largar.",
  dropDescriptionVirtual: "Clique para largar.",
  dropCanceled: "Largar cancelado.",
  dropComplete: "Largar completo.",
  dropIndicator: "Indicador de largar",
  dropOnRoot: "Largar em",
  dropOnItem: (v) => `Largar em ${text(v?.itemText)}`,
  insertBefore: (v) => `Inserir antes de ${text(v?.itemText)}`,
  insertBetween: (v) => `Inserir entre ${text(v?.beforeItemText)} e ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Inserir depois de ${text(v?.itemText)}`,
};
