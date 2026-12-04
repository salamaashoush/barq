import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Glisați ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Glisați ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} element selectat`, other: () => `${f.number(Number(v?.count))} elemente selectate` })}`,
  dragDescriptionKeyboard: "Apăsați pe Enter pentru a începe glisarea.",
  dragDescriptionKeyboardAlt: "Apăsați pe Alt + Enter pentru a începe glisarea.",
  dragDescriptionTouch: "Atingeți de două ori pentru a începe să glisați.",
  dragDescriptionVirtual: "Faceți clic pentru a începe glisarea.",
  dragDescriptionLongPress: "Apăsați lung pentru a începe glisarea.",
  dragSelectedKeyboard: (v, f) =>
    `Apăsați pe Enter pentru a glisa ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} element selectat`, other: () => `${f.number(Number(v?.count))} elemente selectate` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Apăsați pe Alt + Enter pentru a glisa ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} element selectat`, other: () => `${f.number(Number(v?.count))} elemente selectate` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Apăsați lung pentru a glisa ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} element selectat`, other: () => `${f.number(Number(v?.count))} elemente selectate` })}.`,
  dragStartedKeyboard:
    "A început glisarea. Apăsați pe Tab pentru a naviga la o țintă de fixare, apoi apăsați pe Enter pentru a fixa sau apăsați pe Escape pentru a anula glisarea.",
  dragStartedTouch:
    "A început glisarea. Navigați la o țintă de fixare, apoi atingeți de două ori pentru a fixa.",
  dragStartedVirtual:
    "A început glisarea. Navigați la o țintă de fixare, apoi faceți clic sau apăsați pe Enter pentru a fixa.",
  endDragKeyboard: "Se glisează. Apăsați pe Enter pentru a anula glisarea.",
  endDragTouch: "Se glisează. Atingeți de două ori pentru a anula glisarea.",
  endDragVirtual: "Se glisează. Faceți clic pentru a anula glisarea.",
  dropDescriptionKeyboard:
    "Apăsați pe Enter pentru a fixa. Apăsați pe Escape pentru a anula glisarea.",
  dropDescriptionTouch: "Atingeți de două ori pentru a fixa.",
  dropDescriptionVirtual: "Faceți clic pentru a fixa.",
  dropCanceled: "Fixare anulată.",
  dropComplete: "Fixare finalizată.",
  dropIndicator: "indicator de fixare",
  dropOnRoot: "Fixare pe",
  dropOnItem: (v) => `Fixați pe ${text(v?.itemText)}`,
  insertBefore: (v) => `Inserați înainte de ${text(v?.itemText)}`,
  insertBetween: (v) => `Inserați între ${text(v?.beforeItemText)} și ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Inserați după ${text(v?.itemText)}`,
};
