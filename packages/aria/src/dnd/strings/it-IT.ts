import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Trascina ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Trascina ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} altro elemento selezionato`, other: () => `${f.number(Number(v?.count))} altri elementi selezionati` })}`,
  dragDescriptionKeyboard: "Premi Invio per iniziare a trascinare.",
  dragDescriptionKeyboardAlt: "Premi Alt + Invio per iniziare a trascinare.",
  dragDescriptionTouch: "Tocca due volte per iniziare a trascinare.",
  dragDescriptionVirtual: "Fai clic per iniziare a trascinare.",
  dragDescriptionLongPress: "Premi a lungo per iniziare a trascinare.",
  dragSelectedKeyboard: (v, f) =>
    `Premi Invio per trascinare ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} elemento selezionato`, other: () => `${f.number(Number(v?.count))} elementi selezionati` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Premi Alt + Invio per trascinare ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} elemento selezionato`, other: () => `${f.number(Number(v?.count))} elementi selezionati` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Premi a lungo per trascinare ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} elemento selezionato`, other: () => `${f.number(Number(v?.count))} elementi selezionati` })}.`,
  dragStartedKeyboard:
    "Hai iniziato a trascinare. Premi Tab per arrivare sull’area di destinazione, quindi premi Invio per rilasciare o Esc per annullare.",
  dragStartedTouch:
    "Hai iniziato a trascinare. Arriva sull’area di destinazione, quindi tocca due volte per rilasciare.",
  dragStartedVirtual:
    "Hai iniziato a trascinare. Arriva sull’area di destinazione, quindi fai clic o premi Invio per rilasciare.",
  endDragKeyboard: "Trascinamento. Premi Invio per annullare.",
  endDragTouch: "Trascinamento. Tocca due volte per annullare.",
  endDragVirtual: "Trascinamento. Fai clic per annullare.",
  dropDescriptionKeyboard: "Premi Invio per rilasciare. Premi Esc per annullare.",
  dropDescriptionTouch: "Tocca due volte per rilasciare.",
  dropDescriptionVirtual: "Fai clic per rilasciare.",
  dropCanceled: "Rilascio annullato.",
  dropComplete: "Rilascio completato.",
  dropIndicator: "indicatore di rilascio",
  dropOnRoot: "Rilascia su",
  dropOnItem: (v) => `Rilascia su ${text(v?.itemText)}`,
  insertBefore: (v) => `Inserisci prima di ${text(v?.itemText)}`,
  insertBetween: (v) => `Inserisci tra ${text(v?.beforeItemText)} e ${text(v?.afterItemText)}`,
  insertAfter: (v) => `Inserisci dopo ${text(v?.itemText)}`,
};
