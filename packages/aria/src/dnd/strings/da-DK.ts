import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Træk ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Træk ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valgt element`, other: () => `${f.number(Number(v?.count))} valgte elementer` })}`,
  dragDescriptionKeyboard: "Tryk på Enter for at starte med at trække.",
  dragDescriptionKeyboardAlt: "Tryk på Alt + Enter for at starte med at trække.",
  dragDescriptionTouch: "Dobbelttryk for at starte med at trække.",
  dragDescriptionVirtual: "Klik for at starte med at trække.",
  dragDescriptionLongPress: "Tryk længe for at starte med at trække.",
  dragSelectedKeyboard: (v, f) =>
    `Tryk på Enter for at trække ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valgte element`, other: () => `${f.number(Number(v?.count))} valgte elementer` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Tryk på Alt + Enter for at trække ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valgte element`, other: () => `${f.number(Number(v?.count))} valgte elementer` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Tryk længe for at trække ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valgte element`, other: () => `${f.number(Number(v?.count))} valgte elementer` })}.`,
  dragStartedKeyboard:
    "Startet med at trække. Tryk på Tab for at gå til et slip-mål, tryk derefter på Enter for at slippe, eller tryk på Escape for at annullere.",
  dragStartedTouch:
    "Startet med at trække. Gå til et slip-mål, og dobbelttryk derefter for at slippe.",
  dragStartedVirtual:
    "Startet med at trække. Gå til et slip-mål, og klik eller tryk derefter på enter for at slippe.",
  endDragKeyboard: "Trækning. Tryk på enter for at annullere træk.",
  endDragTouch: "Trækning. Dobbelttryk for at annullere træk.",
  endDragVirtual: "Trækning. Klik for at annullere trækning.",
  dropDescriptionKeyboard: "Tryk på Enter for at slippe. Tryk på Escape for at annullere trækning.",
  dropDescriptionTouch: "Dobbelttryk for at slippe.",
  dropDescriptionVirtual: "Klik for at slippe.",
  dropCanceled: "Slip annulleret.",
  dropComplete: "Slip fuldført.",
  dropIndicator: "slip-indikator",
  dropOnRoot: "Slip på",
  dropOnItem: (v) => `Slip på ${text(v?.itemText)}`,
  insertBefore: (v) => `Indsæt før ${text(v?.itemText)}`,
  insertBetween: (v) => `Indsæt mellem ${text(v?.beforeItemText)} og ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Indsæt efter ${text(v?.itemText)}`,
};
