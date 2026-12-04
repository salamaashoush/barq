import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `${text(v?.itemText)}’i sürükle`,
  dragSelectedItems: (v, f) =>
    `Sürükle ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} seçili öge`, other: () => `${f.number(Number(v?.count))} seçili öge` })}`,
  dragDescriptionKeyboard: "Sürüklemeyi başlatmak için Enter'a basın.",
  dragDescriptionKeyboardAlt: "Sürüklemeyi başlatmak için Alt + Enter'a basın.",
  dragDescriptionTouch: "Sürüklemeyi başlatmak için çift tıklayın.",
  dragDescriptionVirtual: "Sürüklemeyi başlatmak için tıklayın.",
  dragDescriptionLongPress: "Sürüklemeye başlamak için uzun basın.",
  dragSelectedKeyboard: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} seçilmiş öğe`, other: () => `${f.number(Number(v?.count))} seçilmiş öğe` })} öğesini sürüklemek için Enter'a basın.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} seçilmiş öğe`, other: () => `${f.number(Number(v?.count))} seçilmiş öğe` })} öğesini sürüklemek için Alt + Enter tuşuna basın.`,
  dragSelectedLongPress: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} seçilmiş öğe`, other: () => `${f.number(Number(v?.count))} seçilmiş öğe` })} öğesini sürüklemek için uzun basın.`,
  dragStartedKeyboard:
    "Sürükleme başlatıldı. Bir bırakma hedefine gitmek için Tab’a basın, ardından bırakmak için Enter’a basın veya iptal etmek için Escape’e basın.",
  dragStartedTouch:
    "Sürükleme başlatıldı. Bir bırakma hedefine gidin, ardından bırakmak için çift tıklayın.",
  dragStartedVirtual:
    "Sürükleme başlatıldı. Bir bırakma hedefine gidin, ardından bırakmak için Enter’a tıklayın veya basın.",
  endDragKeyboard: "Sürükleme. Sürüklemeyi iptal etmek için Enter'a basın.",
  endDragTouch: "Sürükleme. Sürüklemeyi iptal etmek için çift tıklayın.",
  endDragVirtual: "Sürükleme. Sürüklemeyi iptal etmek için tıklayın.",
  dropDescriptionKeyboard:
    "Bırakmak için Enter'a basın. Sürüklemeyi iptal etmek için Escape'e basın.",
  dropDescriptionTouch: "Bırakmak için çift tıklayın.",
  dropDescriptionVirtual: "Bırakmak için tıklayın.",
  dropCanceled: "Bırakma iptal edildi.",
  dropComplete: "Bırakma tamamlandı.",
  dropIndicator: "bırakma göstergesi",
  dropOnRoot: "Bırakın",
  dropOnItem: (v) => `${text(v?.itemText)} üzerine bırak`,
  insertBefore: (v) => `${text(v?.itemText)}’den önce gir`,
  insertBetween: (v) => `${text(v?.beforeItemText)} ve ${text(v?.afterItemText)} arasına gir`,
  insertAfter: (v) => `${text(v?.itemText)}’den sonra gir`,
};
