import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `גרור את ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `גרור ${f.plural(Number(v?.count), { one: () => `פריט נבחר ${f.number(Number(v?.count))}`, other: () => `${f.number(Number(v?.count))} פריטים שנבחרו` })}`,
  dragDescriptionKeyboard: "הקש על Enter כדי להתחיל לגרור.",
  dragDescriptionKeyboardAlt: "הקש Alt + Enter כדי להתחיל לגרור.",
  dragDescriptionTouch: "הקש פעמיים כדי להתחיל בגרירה.",
  dragDescriptionVirtual: "לחץ כדי להתחיל לגרור.",
  dragDescriptionLongPress: "לחץ לחיצה ארוכה כדי להתחיל לגרור.",
  dragSelectedKeyboard: (v, f) =>
    `הקש על Enter כדי לגרור ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} פריט שנבחר`, other: () => `${f.number(Number(v?.count))} פריטים שנבחרו` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `הקש Alt + Enter כדי לגרור ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} פריט שנבחר`, other: () => `${f.number(Number(v?.count))} פריטים שנבחרו` })}.`,
  dragSelectedLongPress: (v, f) =>
    `לחץ לחיצה ארוכה כדי לגרור ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} פריט שנבחר`, other: () => `${f.number(Number(v?.count))} פריטים שנבחרו` })}.`,
  dragStartedKeyboard:
    "התחלת לגרור. הקש על Tab כדי לנווט לנקודת הגרירה ולאחר מכן הקש על Enter כדי לשחרר או על Escape כדי לבטל.",
  dragStartedTouch: "התחלת לגרור. נווט לנקודת השחרור ולאחר מכן הקש פעמיים כדי לשחרר.",
  dragStartedVirtual: "התחלת לגרור. נווט לנקודת השחרור ולאחר מכן לחץ או הקש על Enter כדי לשחרר.",
  endDragKeyboard: "גורר. הקש על Enter כדי לבטל את הגרירה.",
  endDragTouch: "גורר. הקש פעמיים כדי לבטל את הגרירה.",
  endDragVirtual: "גורר. לחץ כדי לבטל את הגרירה.",
  dropDescriptionKeyboard: "הקש על Enter כדי לשחרר. הקש על Escape כדי לבטל את הגרירה.",
  dropDescriptionTouch: "הקש פעמיים כדי לשחרר.",
  dropDescriptionVirtual: "לחץ כדי לשחרר.",
  dropCanceled: "השחרור בוטל.",
  dropComplete: "השחרור הושלם.",
  dropIndicator: "מחוון שחרור",
  dropOnRoot: "שחרר על",
  dropOnItem: (v) => `שחרר על ${text(v?.itemText)}`,
  insertBefore: (v) => `הוסף לפני ${text(v?.itemText)}`,
  insertBetween: (v) => `הוסף בין ${text(v?.beforeItemText)} לבין ${text(v?.afterItemText)}`,
  insertAfter: (v) => `הוסף אחרי ${text(v?.itemText)}`,
};
