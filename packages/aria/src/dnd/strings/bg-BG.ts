import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Плъзни ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Плъзни ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} избран елемент`, other: () => `${f.number(Number(v?.count))} избрани елемента` })}`,
  dragDescriptionKeyboard: "Натиснете „Enter“, за да започнете да плъзгате.",
  dragDescriptionKeyboardAlt: "Натиснете Alt + Enter, за да започнете да плъзгате.",
  dragDescriptionTouch: "Натиснете двукратно, за да започнете да плъзгате.",
  dragDescriptionVirtual: "Щракнете, за да започнете да плъзгате.",
  dragDescriptionLongPress: "Натиснете продължително, за да започнете да плъзгате.",
  dragSelectedKeyboard: (v, f) =>
    `Натиснете Enter, за да плъзнете ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} избран елемент`, other: () => `${f.number(Number(v?.count))} избрани елементи` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Натиснете Alt и Enter, за да плъзнете ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} избран елемент`, other: () => `${f.number(Number(v?.count))} избрани елементи` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Натиснете продължително, за да плъзнете ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} избран елемент`, other: () => `${f.number(Number(v?.count))} избрани елементи` })}.`,
  dragStartedKeyboard:
    "Започна плъзгане. Натиснете „Tab“, за да се придвижите до целта, след което натиснете „Enter“ за пускане или натиснете „Escape“ за отмяна.",
  dragStartedTouch:
    "Започна плъзгане. Придвижете се до целта, след което натиснете двукратно, за да пуснете.",
  dragStartedVirtual:
    "Започна плъзгане. Придвижете се до целта, след което щракнете или натиснете „Enter“ за пускане.",
  endDragKeyboard: "Плъзгане. Натиснете „Enter“ за отмяна на плъзгането.",
  endDragTouch: "Плъзгане. Натиснете двукратно за отмяна на плъзгането.",
  endDragVirtual: "Плъзгане. Щракнете за отмяна.",
  dropDescriptionKeyboard:
    "Натиснете „Enter“ за пускане. Натиснете „Escape“ за отмяна на плъзгането.",
  dropDescriptionTouch: "Натиснете двукратно за пускане.",
  dropDescriptionVirtual: "Щракнете за пускане.",
  dropCanceled: "Пускането е отменено.",
  dropComplete: "Пускането е завършено.",
  dropIndicator: "индикатор за пускане",
  dropOnRoot: "Пусни върху",
  dropOnItem: (v) => `Пусни върху ${text(v?.itemText)}`,
  insertBefore: (v) => `Вмъкни преди ${text(v?.itemText)}`,
  insertBetween: (v) => `Вмъкни между ${text(v?.beforeItemText)} и ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Вмъкни след ${text(v?.itemText)}`,
};
