import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `اسحب ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `اسحب ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} عنصر محدد`, other: () => `${f.number(Number(v?.count))} عناصر محددة` })}`,
  dragDescriptionKeyboard: "اضغط Enter لبدء السحب.",
  dragDescriptionKeyboardAlt: "اضغط على Alt + Enter لبدء السحب.",
  dragDescriptionTouch: "اضغط مرتين لبدء السحب.",
  dragDescriptionVirtual: "انقر لبدء السحب.",
  dragDescriptionLongPress: "اضغط باستمرار لبدء السحب.",
  dragSelectedKeyboard: (v, f) =>
    `اضغط على Enter للسحب ${f.plural(Number(v?.count), { one: () => `عدد العناصر المختارة`, other: () => `عدد العناصر المختارة` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `اضغط على مفتاحي Alt + Enter للسحب ${f.plural(Number(v?.count), { one: () => `عدد العناصر المختارة`, other: () => `عدد العناصر المختارة` })}.`,
  dragSelectedLongPress: (v, f) =>
    `اضغط باستمرار للسحب ${f.plural(Number(v?.count), { one: () => `عدد العناصر المختارة`, other: () => `عدد العناصر المختارة` })}.`,
  dragStartedKeyboard:
    "بدأ السحب. اضغط Tab للانتقال إلى موضع الإفلات، ثم اضغط Enter للإفلات، أو اضغط Escape للإلغاء.",
  dragStartedTouch: "بدأ السحب. انتقل إلى موضع الإفلات، ثم اضغط مرتين للإفلات.",
  dragStartedVirtual: "بدأ السحب. انتقل إلى مكان الإفلات، ثم انقر أو اضغط Enter للإفلات.",
  endDragKeyboard: "السحب. اضغط Enter لإلغاء السحب.",
  endDragTouch: "السحب. اضغط مرتين لإلغاء السحب.",
  endDragVirtual: "السحب. انقر لإلغاء السحب.",
  dropDescriptionKeyboard: "اضغط Enter للإفلات. اضغط Escape لإلغاء السحب.",
  dropDescriptionTouch: "اضغط مرتين للإفلات.",
  dropDescriptionVirtual: "انقر للإفلات.",
  dropCanceled: "تم إلغاء الإفلات.",
  dropComplete: "اكتمل الإفلات.",
  dropIndicator: "مؤشر الإفلات",
  dropOnRoot: "الإفلات",
  dropOnItem: (v) => `إفلات ${text(v?.itemText)}`,
  insertBefore: (v) => `أدخل قبل ${text(v?.itemText)}`,
  insertBetween: (v) => `أدخل بين ${text(v?.beforeItemText)} و ${text(v?.afterItemText)}`,
  insertAfter: (v) => `أدخل بعد ${text(v?.itemText)}`,
};
