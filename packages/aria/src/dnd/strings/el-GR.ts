import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Μεταφορά ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Μεταφορά σε ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} επιλεγμένο στοιχείο`, other: () => `${f.number(Number(v?.count))} επιλεγμένα στοιχεία` })}`,
  dragDescriptionKeyboard: "Πατήστε Enter για έναρξη της μεταφοράς.",
  dragDescriptionKeyboardAlt: "Πατήστε Alt + Enter για έναρξη της μεταφοράς.",
  dragDescriptionTouch: "Πατήστε δύο φορές για έναρξη της μεταφοράς.",
  dragDescriptionVirtual: "Κάντε κλικ για να ξεκινήσετε τη μεταφορά.",
  dragDescriptionLongPress: "Πατήστε παρατεταμένα για να ξεκινήσετε τη μεταφορά.",
  dragSelectedKeyboard: (v, f) =>
    `Πατήστε Enter για να σύρετε ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} επιλεγμένο στοιχείο`, other: () => `${f.number(Number(v?.count))} επιλεγμένα στοιχεία` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Πατήστε Alt + Enter για να σύρετε ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} επιλεγμένο στοιχείο`, other: () => `${f.number(Number(v?.count))} επιλεγμένα στοιχεία` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Πατήστε παρατεταμένα για να σύρετε ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} επιλεγμένο στοιχείο`, other: () => `${f.number(Number(v?.count))} επιλεγμένα στοιχεία` })}.`,
  dragStartedKeyboard:
    "Η μεταφορά ξεκίνησε. Πατήστε το πλήκτρο Tab για να μεταβείτε σε έναν προορισμό απόθεσης και, στη συνέχεια, πατήστε Enter για απόθεση ή πατήστε Escape για ακύρωση.",
  dragStartedTouch:
    "Η μεταφορά ξεκίνησε. Μεταβείτε σε έναν προορισμό απόθεσης και, στη συνέχεια, πατήστε δύο φορές για απόθεση.",
  dragStartedVirtual:
    "Η μεταφορά ξεκίνησε. Μεταβείτε σε έναν προορισμό απόθεσης και, στη συνέχεια, κάντε κλικ ή πατήστε Enter για απόθεση.",
  endDragKeyboard: "Μεταφορά σε εξέλιξη. Πατήστε Enter για ακύρωση της μεταφοράς.",
  endDragTouch: "Μεταφορά σε εξέλιξη. Πατήστε δύο φορές για ακύρωση της μεταφοράς.",
  endDragVirtual: "Μεταφορά σε εξέλιξη. Κάντε κλικ για ακύρωση της μεταφοράς.",
  dropDescriptionKeyboard: "Πατήστε Enter για απόθεση. Πατήστε Escape για ακύρωση της μεταφοράς.",
  dropDescriptionTouch: "Πατήστε δύο φορές για απόθεση.",
  dropDescriptionVirtual: "Κάντε κλικ για απόθεση.",
  dropCanceled: "Η απόθεση ακυρώθηκε.",
  dropComplete: "Η απόθεση ολοκληρώθηκε.",
  dropIndicator: "δείκτης απόθεσης",
  dropOnRoot: "Απόθεση σε",
  dropOnItem: (v) => `Απόθεση σε ${text(v?.itemText)}`,
  insertBefore: (v) => `Εισαγωγή πριν από ${text(v?.itemText)}`,
  insertBetween: (v) => `Εισαγωγή μεταξύ ${text(v?.beforeItemText)} και ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Εισαγωγή μετά από ${text(v?.itemText)}`,
};
