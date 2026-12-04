import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Déplacer ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Déplacer ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} élément sélectionné`, other: () => `${f.number(Number(v?.count))} éléments sélectionnés` })}`,
  dragDescriptionKeyboard: "Appuyez sur Entrée pour commencer le déplacement.",
  dragDescriptionKeyboardAlt: "Appuyez sur Alt + Entrée pour commencer à faire glisser.",
  dragDescriptionTouch: "Touchez deux fois pour commencer le déplacement.",
  dragDescriptionVirtual: "Cliquez pour commencer le déplacement.",
  dragDescriptionLongPress: "Appuyez de manière prolongée pour commencer à faire glisser.",
  dragSelectedKeyboard: (v, f) =>
    `Appuyez sur Entrée pour faire glisser ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} élément sélectionné`, other: () => `${f.number(Number(v?.count))} éléments sélectionnés` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Appuyez sur Alt + Entrée pour faire glisser ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} élément sélectionné`, other: () => `${f.number(Number(v?.count))} éléments sélectionnés` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Appuyez de manière prolongée pour faire glisser ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} élément sélectionné`, other: () => `${f.number(Number(v?.count))} éléments sélectionnés` })}.`,
  dragStartedKeyboard:
    "Déplacement commencé. Appuyez sur Tabulation pour accéder à une cible de dépôt, puis appuyez sur Entrée pour déposer, ou appuyez sur Échap pour annuler.",
  dragStartedTouch:
    "Déplacement commencé. Accédez à une cible de dépôt, puis touchez deux fois pour déposer.",
  dragStartedVirtual:
    "Déplacement commencé. Accédez à une cible de dépôt, puis cliquez ou appuyez sur Entrée pour déposer.",
  endDragKeyboard: "Déplacement. Appuyez sur Entrée pour annuler le déplacement.",
  endDragTouch: "Déplacement. Touchez deux fois pour annuler le déplacement.",
  endDragVirtual: "Déplacement. Cliquez pour annuler le déplacement.",
  dropDescriptionKeyboard:
    "Appuyez sur Entrée pour déposer. Appuyez sur Échap pour annuler le déplacement.",
  dropDescriptionTouch: "Touchez deux fois pour déposer.",
  dropDescriptionVirtual: "Cliquez pour déposer.",
  dropCanceled: "Dépôt annulé.",
  dropComplete: "Dépôt terminé.",
  dropIndicator: "indicateur de dépôt",
  dropOnRoot: "Déposer sur",
  dropOnItem: (v) => `Déposer sur ${text(v?.itemText)}`,
  insertBefore: (v) => `Insérer avant ${text(v?.itemText)}`,
  insertBetween: (v) => `Insérer entre ${text(v?.beforeItemText)} et ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Insérer après ${text(v?.itemText)}`,
};
