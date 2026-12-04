import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Перетащить ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Перетащить ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} выбранный элемент`, other: () => `${f.number(Number(v?.count))} выбранных элем` })}`,
  dragDescriptionKeyboard: "Нажмите клавишу Enter для начала перетаскивания.",
  dragDescriptionKeyboardAlt: "Нажмите Alt + Enter, чтобы начать перетаскивать.",
  dragDescriptionTouch: "Дважды нажмите для начала перетаскивания.",
  dragDescriptionVirtual: "Щелкните для начала перетаскивания.",
  dragDescriptionLongPress: "Нажмите и удерживайте, чтобы начать перетаскивать.",
  dragSelectedKeyboard: (v, f) =>
    `Нажмите Enter для перетаскивания ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} выбранного элемента`, other: () => `${f.number(Number(v?.count))} выбранных элементов` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Нажмите Alt + Enter для перетаскивания ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} выбранного элемента`, other: () => `${f.number(Number(v?.count))} выбранных элементов` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Нажмите и удерживайте для перетаскивания ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} выбранного элемента`, other: () => `${f.number(Number(v?.count))} выбранных элементов` })}.`,
  dragStartedKeyboard:
    "Начато перетаскивание. Нажмите клавишу Tab для выбора цели, затем нажмите клавишу Enter, чтобы применить перетаскивание, или клавишу Escape для отмены действия.",
  dragStartedTouch:
    "Начато перетаскивание. Выберите цель, затем дважды нажмите, чтобы применить перетаскивание.",
  dragStartedVirtual:
    "Начато перетаскивание. Нажмите клавишу Tab для выбора цели, затем нажмите клавишу Enter, чтобы применить перетаскивание.",
  endDragKeyboard: "Перетаскивание. Нажмите клавишу Enter для отмены.",
  endDragTouch: "Перетаскивание. Дважды нажмите для отмены.",
  endDragVirtual: "Перетаскивание. Щелкните для отмены.",
  dropDescriptionKeyboard:
    "Нажмите клавишу Enter, чтобы применить перетаскивание. Нажмите клавишу Escape для отмены.",
  dropDescriptionTouch: "Дважды нажмите, чтобы применить перетаскивание.",
  dropDescriptionVirtual: "Щелкните, чтобы применить перетаскивание.",
  dropCanceled: "Перетаскивание отменено.",
  dropComplete: "Перетаскивание завершено.",
  dropIndicator: "индикатор перетаскивания",
  dropOnRoot: "Перетащить на",
  dropOnItem: (v) => `Перетащить на ${text(v?.itemText)}`,
  insertBefore: (v) => `Вставить перед ${text(v?.itemText)}`,
  insertBetween: (v) => `Вставить между ${text(v?.beforeItemText)} и ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Вставить после ${text(v?.itemText)}`,
};
