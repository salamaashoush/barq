import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Arrastar ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Arrastar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} item selecionado`, other: () => `${f.number(Number(v?.count))} itens selecionados` })}`,
  dragDescriptionKeyboard: "Pressione Enter para começar a arrastar.",
  dragDescriptionKeyboardAlt: "Pressione Alt + Enter para começar a arrastar.",
  dragDescriptionTouch: "Toque duas vezes para começar a arrastar.",
  dragDescriptionVirtual: "Clique para começar a arrastar.",
  dragDescriptionLongPress: "Pressione e segure para começar a arrastar.",
  dragSelectedKeyboard: (v, f) =>
    `Pressione Enter para arrastar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} o item selecionado`, other: () => `${f.number(Number(v?.count))} os itens selecionados` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Pressione Alt + Enter para arrastar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} o item selecionado`, other: () => `${f.number(Number(v?.count))} os itens selecionados` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Pressione e segure para arrastar ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} o item selecionado`, other: () => `${f.number(Number(v?.count))} os itens selecionados` })}.`,
  dragStartedKeyboard:
    "Comece a arrastar. Pressione Tab para navegar até um alvo e, em seguida, pressione Enter para soltar ou pressione Escape para cancelar.",
  dragStartedTouch: "Comece a arrastar. Navegue até um alvo e toque duas vezes para soltar.",
  dragStartedVirtual:
    "Comece a arrastar. Navegue até um alvo e clique ou pressione Enter para soltar.",
  endDragKeyboard: "Arrastando. Pressione Enter para cancelar.",
  endDragTouch: "Arrastando. Toque duas vezes para cancelar.",
  endDragVirtual: "Arrastando. Clique para cancelar.",
  dropDescriptionKeyboard: "Pressione Enter para soltar. Pressione Escape para cancelar.",
  dropDescriptionTouch: "Toque duas vezes para soltar.",
  dropDescriptionVirtual: "Clique para soltar.",
  dropCanceled: "Liberação cancelada.",
  dropComplete: "Liberação concluída.",
  dropIndicator: "indicador de liberação",
  dropOnRoot: "Soltar",
  dropOnItem: (v) => `Soltar em ${text(v?.itemText)}`,
  insertBefore: (v) => `Inserir antes de ${text(v?.itemText)}`,
  insertBetween: (v) => `Inserir entre ${text(v?.beforeItemText)} e ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Inserir após ${text(v?.itemText)}`,
};
