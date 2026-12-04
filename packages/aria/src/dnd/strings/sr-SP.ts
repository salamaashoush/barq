import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Prevucite ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Prevucite ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} izabranu stavku`, other: () => `${f.number(Number(v?.count))} izabrane stavke` })}`,
  dragDescriptionKeyboard: "Pritisnite Enter da biste započeli prevlačenje.",
  dragDescriptionKeyboardAlt: "Pritisnite Alt + Enter da biste započeli prevlačenje.",
  dragDescriptionTouch: "Dvaput dodirnite da biste započeli prevlačenje.",
  dragDescriptionVirtual: "Kliknite da biste započeli prevlačenje.",
  dragDescriptionLongPress: "Pritisnite dugo da biste započeli prevlačenje.",
  dragSelectedKeyboard: (v, f) =>
    `Pritisnite Enter da biste prevukli ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} izabranu stavku`, other: () => `${f.number(Number(v?.count))} izabranih stavki` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Pritisnite Alt + Enter da biste prevukli ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} izabranu stavku`, other: () => `${f.number(Number(v?.count))} izabranih stavki` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Pritisnite dugo da biste prevukli ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} izabranu stavku`, other: () => `${f.number(Number(v?.count))} izabranih stavki` })}.`,
  dragStartedKeyboard:
    "Prevlačenje je započeto. Pritisnite Tab da biste otišli do cilja za otpuštanje, zatim pritisnite Enter za ispuštanje ili pritisnite Escape za otkazivanje.",
  dragStartedTouch:
    "Prevlačenje je započeto. Idite do cilja za otpuštanje, a zatim dvaput dodirnite za otpuštanje.",
  dragStartedVirtual:
    "Prevlačenje je započeto. Idite do cilja za otpuštanje, a zatim kliknite ili pritinite Enter za otpuštanje.",
  endDragKeyboard: "Prevlačenje u toku. Pritisnite Enter da biste otkazali prevlačenje.",
  endDragTouch: "Prevlačenje u toku. Dvaput dodirnite da biste otkazali prevlačenje.",
  endDragVirtual: "Prevlačenje u toku. Kliknite da biste otkazali prevlačenje.",
  dropDescriptionKeyboard:
    "Pritisnite Enter da biste otpustili. Pritisnite Escape da biste otkazali prevlačenje.",
  dropDescriptionTouch: "Dvaput dodirnite za otpuštanje.",
  dropDescriptionVirtual: "Kliknite za otpuštanje.",
  dropCanceled: "Otpuštanje je otkazano.",
  dropComplete: "Prevlačenje je završeno.",
  dropIndicator: "Indikator otpuštanja",
  dropOnRoot: "Otpusti na",
  dropOnItem: (v) => `Otpusti na ${text(v?.itemText)}`,
  insertBefore: (v) => `Umetnite ispred ${text(v?.itemText)}`,
  insertBetween: (v) => `Umetnite između ${text(v?.beforeItemText)} i ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Umetnite posle ${text(v?.itemText)}`,
};
