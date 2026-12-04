import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Przeciągnij ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Przeciągnij ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} wybrany element`, other: () => `${f.number(Number(v?.count))} wybranych elementów` })}`,
  dragDescriptionKeyboard: "Naciśnij Enter, aby rozpocząć przeciąganie.",
  dragDescriptionKeyboardAlt: "Naciśnij Alt + Enter, aby rozpocząć przeciąganie.",
  dragDescriptionTouch: "Dotknij dwukrotnie, aby rozpocząć przeciąganie.",
  dragDescriptionVirtual: "Kliknij, aby rozpocząć przeciąganie.",
  dragDescriptionLongPress: "Naciśnij i przytrzymaj, aby rozpocząć przeciąganie.",
  dragSelectedKeyboard: (v, f) =>
    `Naciśnij Enter, aby przeciągnąć ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} wybrany element`, other: () => `${f.number(Number(v?.count))} wybrane(-ych) elementy(-ów)` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Naciśnij Alt + Enter, aby przeciągnąć ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} wybrany element`, other: () => `${f.number(Number(v?.count))} wybrane(-ych) elementy(-ów)` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Naciśnij i przytrzymaj, aby przeciągnąć ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} wybrany element`, other: () => `${f.number(Number(v?.count))} wybrane(-ych) elementy(-ów)` })}.`,
  dragStartedKeyboard:
    "Rozpoczęto przeciąganie. Naciśnij Tab, aby wybrać miejsce docelowe, a następnie naciśnij Enter, aby upuścić, lub Escape, aby anulować.",
  dragStartedTouch:
    "Rozpoczęto przeciąganie. Wybierz miejsce, w którym chcesz upuścić element, a następnie dotknij dwukrotnie, aby upuścić.F",
  dragStartedVirtual:
    "Rozpoczęto przeciąganie. Wybierz miejsce, w którym chcesz upuścić element, a następnie kliknij lub naciśnij Enter, aby upuścić.",
  endDragKeyboard: "Przeciąganie. Naciśnij Enter, aby anulować przeciągnięcie.",
  endDragTouch: "Przeciąganie. Kliknij dwukrotnie, aby anulować przeciągnięcie.",
  endDragVirtual: "Przeciąganie. Kliknij, aby anulować przeciąganie.",
  dropDescriptionKeyboard:
    "Naciśnij Enter, aby upuścić. Naciśnij Escape, aby anulować przeciągnięcie.",
  dropDescriptionTouch: "Dotknij dwukrotnie, aby upuścić.",
  dropDescriptionVirtual: "Kliknij, aby upuścić.",
  dropCanceled: "Anulowano upuszczenie.",
  dropComplete: "Zakończono upuszczanie.",
  dropIndicator: "wskaźnik upuszczenia",
  dropOnRoot: "Upuść",
  dropOnItem: (v) => `Upuść na ${text(v?.itemText)}`,
  insertBefore: (v) => `Umieść przed ${text(v?.itemText)}`,
  insertBetween: (v) => `Umieść między ${text(v?.beforeItemText)} i ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Umieść za ${text(v?.itemText)}`,
};
