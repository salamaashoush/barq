import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Velciet ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Velciet ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} atlasīto vienumu`, other: () => `${f.number(Number(v?.count))} atlasītos vienumus` })}`,
  dragDescriptionKeyboard: "Nospiediet Enter, lai sāktu vilkšanu.",
  dragDescriptionKeyboardAlt: "Nospiediet taustiņu kombināciju Alt+Enter, lai sāktu vilkšanu.",
  dragDescriptionTouch: "Veiciet dubultskārienu, lai sāktu vilkšanu.",
  dragDescriptionVirtual: "Noklikšķiniet, lai sāktu vilkšanu.",
  dragDescriptionLongPress: "Turiet nospiestu, lai sāktu vilkšanu.",
  dragSelectedKeyboard: (v, f) =>
    `Nospiediet taustiņu Enter, lai vilktu ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} atlasīto vienumu`, other: () => `${f.number(Number(v?.count))} atlasītos vienumus` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Nospiediet taustiņu kombināciju Alt+Enter, lai vilktu ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} atlasīto vienumu`, other: () => `${f.number(Number(v?.count))} atlasītos vienumus` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Turiet nospiestu, lai vilktu ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} atlasīto vienumu`, other: () => `${f.number(Number(v?.count))} atlasītos vienumus` })}.`,
  dragStartedKeyboard:
    "Uzsākta vilkšana. Nospiediet taustiņu Tab, lai pārietu uz nomešanas mērķi, pēc tam nospiediet Enter, lai nomestu, vai nospiediet Escape, lai atceltu.",
  dragStartedTouch:
    "Uzsākta vilkšana. Pārejiet uz nomešanas mērķi, pēc tam veiciet dubultskārienu, lai nomestu.",
  dragStartedVirtual:
    "Uzsākta vilkšana. Pārejiet uz nomešanas mērķi, pēc tam nospiediet Enter, lai nomestu.",
  endDragKeyboard: "Notiek vilkšana. Nospiediet Enter, lai atceltu vilkšanu.",
  endDragTouch: "Notiek vilkšana. Veiciet dubultskārienu, lai atceltu vilkšanu.",
  endDragVirtual: "Notiek vilkšana. Noklikšķiniet, lai atceltu vilkšanu.",
  dropDescriptionKeyboard:
    "Nospiediet Enter, lai nomestu. Nospiediet Escape, lai atceltu vilkšanu.",
  dropDescriptionTouch: "Veiciet dubultskārienu, lai nomestu.",
  dropDescriptionVirtual: "Noklikšķiniet, lai nomestu.",
  dropCanceled: "Nomešana atcelta.",
  dropComplete: "Nomešana pabeigta.",
  dropIndicator: "nomešanas indikators",
  dropOnRoot: "Nometiet uz",
  dropOnItem: (v) => `Nometiet uz ${text(v?.itemText)}`,
  insertBefore: (v) => `Ievietojiet pirms ${text(v?.itemText)}`,
  insertBetween: (v) => `Ievietojiet starp ${text(v?.beforeItemText)} un ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Ievietojiet pēc ${text(v?.itemText)}`,
};
