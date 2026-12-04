import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Lohista ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Lohista ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valitud üksust`, other: () => `${f.number(Number(v?.count))} valitud üksust` })}`,
  dragDescriptionKeyboard: "Lohistamise alustamiseks vajutage klahvi Enter.",
  dragDescriptionKeyboardAlt: "Lohistamise alustamiseks vajutage klahvikombinatsiooni Alt + Enter.",
  dragDescriptionTouch: "Topeltpuudutage lohistamise alustamiseks.",
  dragDescriptionVirtual: "Klõpsake lohistamise alustamiseks.",
  dragDescriptionLongPress: "Vajutage pikalt lohistamise alustamiseks.",
  dragSelectedKeyboard: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valitud üksuse`, other: () => `${f.number(Number(v?.count))} valitud üksuse` })} lohistamiseks vajutage sisestusklahvi Enter.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Lohistamiseks vajutage klahvikombinatsiooni Alt + Enter ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valitud üksuse`, other: () => `${f.number(Number(v?.count))} valitud üksuse` })} jaoks.`,
  dragSelectedLongPress: (v, f) =>
    `Pikk vajutus ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valitud üksuse`, other: () => `${f.number(Number(v?.count))} valitud üksuse` })} lohistamiseks.`,
  dragStartedKeyboard:
    "Alustati lohistamist. Kukutamise sihtmärgi juurde navigeerimiseks vajutage klahvi Tab, seejärel vajutage kukutamiseks klahvi Enter või loobumiseks klahvi Escape.",
  dragStartedTouch:
    "Alustati lohistamist. Navigeerige kukutamise sihtmärgi juurde ja topeltpuudutage kukutamiseks.",
  dragStartedVirtual:
    "Alustati lohistamist. Navigeerige kukutamise sihtmärgi juurde ja kukutamiseks klõpsake või vajutage klahvi Enter.",
  endDragKeyboard: "Lohistamine. Lohistamisest loobumiseks vajutage klahvi Enter.",
  endDragTouch: "Lohistamine. Lohistamisest loobumiseks topeltpuudutage.",
  endDragVirtual: "Lohistamine. Lohistamisest loobumiseks klõpsake.",
  dropDescriptionKeyboard:
    "Kukutamiseks vajutage klahvi Enter. Lohistamisest loobumiseks vajutage klahvi Escape.",
  dropDescriptionTouch: "Kukutamiseks topeltpuudutage.",
  dropDescriptionVirtual: "Kukutamiseks klõpsake.",
  dropCanceled: "Lohistamisest loobuti.",
  dropComplete: "Lohistamine on tehtud.",
  dropIndicator: "lohistamise indikaator",
  dropOnRoot: "Kukuta asukohta",
  dropOnItem: (v) => `Kukuta asukohta ${text(v?.itemText)}`,
  insertBefore: (v) => `Sisesta ${text(v?.itemText)} ette`,
  insertBetween: (v) => `Sisesta ${text(v?.beforeItemText)} ja ${text(v?.afterItemText)} vahele`,
  insertAfter: (v) => `Sisesta ${text(v?.itemText)} järele`,
};
