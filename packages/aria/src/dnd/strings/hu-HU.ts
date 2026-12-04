import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `${text(v?.itemText)} húzása`,
  dragSelectedItems: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} kijelölt elem`, other: () => `${f.number(Number(v?.count))} kijelölt elem` })} húzása`,
  dragDescriptionKeyboard: "Nyomja le az Enter billentyűt a húzás megkezdéséhez.",
  dragDescriptionKeyboardAlt: "Nyomja le az Alt + Enter billentyűket a húzás megkezdéséhez.",
  dragDescriptionTouch: "Koppintson duplán a húzás megkezdéséhez.",
  dragDescriptionVirtual: "Kattintson a húzás megkezdéséhez.",
  dragDescriptionLongPress: "Hosszan nyomja meg a húzás elindításához.",
  dragSelectedKeyboard: (v, f) =>
    `Nyomja meg az Entert ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} kijelölt elem`, other: () => `${f.number(Number(v?.count))} kijelölt elem` })} húzásához.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Nyomja meg az Alt + Enter billentyűket ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} kijelölt elem`, other: () => `${f.number(Number(v?.count))} kijelölt elem` })} húzásához.`,
  dragSelectedLongPress: (v, f) =>
    `Tartsa lenyomva hosszan ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} kijelölt elem`, other: () => `${f.number(Number(v?.count))} kijelölt elem` })} húzásához.`,
  dragStartedKeyboard:
    "Húzás megkezdve. Nyomja le a Tab billentyűt az elengedési célhoz navigálásához, majd nyomja le az Enter billentyűt az elengedéshez, vagy nyomja le az Escape billentyűt a megszakításhoz.",
  dragStartedTouch:
    "Húzás megkezdve. Navigáljon egy elengedési célhoz, majd koppintson duplán az elengedéshez.",
  dragStartedVirtual:
    "Húzás megkezdve. Navigáljon egy elengedési célhoz, majd kattintson vagy nyomja le az Enter billentyűt az elengedéshez.",
  endDragKeyboard: "Húzás folyamatban. Nyomja le az Enter billentyűt a húzás megszakításához.",
  endDragTouch: "Húzás folyamatban. Koppintson duplán a húzás megszakításához.",
  endDragVirtual: "Húzás folyamatban. Kattintson a húzás megszakításához.",
  dropDescriptionKeyboard:
    "Nyomja le az Enter billentyűt az elengedéshez. Nyomja le az Escape billentyűt a húzás megszakításához.",
  dropDescriptionTouch: "Koppintson duplán az elengedéshez.",
  dropDescriptionVirtual: "Kattintson az elengedéshez.",
  dropCanceled: "Elengedés megszakítva.",
  dropComplete: "Elengedés teljesítve.",
  dropIndicator: "elengedésjelző",
  dropOnRoot: "Elengedés erre:",
  dropOnItem: (v) => `Elengedés erre: ${text(v?.itemText)}`,
  insertBefore: (v) => `Beszúrás ${text(v?.itemText)} elé`,
  insertBetween: (v) => `Beszúrás ${text(v?.beforeItemText)} és ${text(v?.afterItemText)} közé`,
  insertAfter: (v) => `Beszúrás ${text(v?.itemText)} után`,
};
