import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Перетягнути ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Перетягніть ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} вибраний елемент`, other: () => `${f.number(Number(v?.count))} вибраних елем` })}`,
  dragDescriptionKeyboard: "Натисніть Enter, щоб почати перетягування.",
  dragDescriptionKeyboardAlt: "Натисніть Alt + Enter, щоб почати перетягування.",
  dragDescriptionTouch: "Натисніть двічі, щоб почати перетягування.",
  dragDescriptionVirtual: "Натисніть, щоб почати перетягування.",
  dragDescriptionLongPress: "Натисніть і утримуйте, щоб почати перетягування.",
  dragSelectedKeyboard: (v, f) =>
    `Натисніть Enter, щоб перетягнути ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} вибраний елемент`, other: () => `${f.number(Number(v?.count))} вибраних елементи(-ів)` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Натисніть Alt + Enter, щоб перетягнути ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} вибраний елемент`, other: () => `${f.number(Number(v?.count))} вибраних елементи(-ів)` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Утримуйте, щоб перетягнути ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} вибраний елемент`, other: () => `${f.number(Number(v?.count))} вибраних елементи(-ів)` })}.`,
  dragStartedKeyboard:
    "Перетягування почалося. Натисніть Tab, щоб перейти до цілі перетягування, потім натисніть Enter, щоб перетягнути, або Escape, щоб скасувати.",
  dragStartedTouch:
    "Перетягування почалося. Перейдіть до цілі перетягування, потім натисніть двічі, щоб перетягнути.",
  dragStartedVirtual:
    "Перетягування почалося. Перейдіть до цілі перетягування, потім натисніть Enter, щоб перетягнути.",
  endDragKeyboard: "Триває перетягування. Натисніть Enter, щоб скасувати перетягування.",
  endDragTouch: "Триває перетягування. Натисніть двічі, щоб скасувати перетягування.",
  endDragVirtual: "Триває перетягування. Натисніть, щоб скасувати перетягування.",
  dropDescriptionKeyboard:
    "Натисніть Enter, щоб перетягнути. Натисніть Escape, щоб скасувати перетягування.",
  dropDescriptionTouch: "Натисніть двічі, щоб перетягнути.",
  dropDescriptionVirtual: "Натисніть, щоб перетягнути.",
  dropCanceled: "Перетягування скасовано.",
  dropComplete: "Перетягування завершено.",
  dropIndicator: "індикатор перетягування",
  dropOnRoot: "Перетягнути на",
  dropOnItem: (v) => `Перетягнути на ${text(v?.itemText)}`,
  insertBefore: (v) => `Вставити перед ${text(v?.itemText)}`,
  insertBetween: (v) => `Вставити між ${text(v?.beforeItemText)} і ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Вставити після ${text(v?.itemText)}`,
};
