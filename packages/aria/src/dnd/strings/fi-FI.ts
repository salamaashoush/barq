import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `Vedä kohdetta ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `Vedä ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valittua kohdetta`, other: () => `${f.number(Number(v?.count))} valittua kohdetta` })}`,
  dragDescriptionKeyboard: "Aloita vetäminen painamalla Enter-näppäintä.",
  dragDescriptionKeyboardAlt: "Aloita vetäminen painamalla Alt + Enter -näppäinyhdistelmää.",
  dragDescriptionTouch: "Aloita vetäminen kaksoisnapauttamalla.",
  dragDescriptionVirtual: "Aloita vetäminen napsauttamalla.",
  dragDescriptionLongPress: "Aloita vetäminen pitämällä painettuna.",
  dragSelectedKeyboard: (v, f) =>
    `Vedä painamalla Enter ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valittu kohde`, other: () => `${f.number(Number(v?.count))} valittua kohdetta` })}.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Vedä painamalla Alt + Enter ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valittu kohde`, other: () => `${f.number(Number(v?.count))} valittua kohdetta` })}.`,
  dragSelectedLongPress: (v, f) =>
    `Vedä pitämällä painettuna ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} valittu kohde`, other: () => `${f.number(Number(v?.count))} valittua kohdetta` })}.`,
  dragStartedKeyboard:
    "Vetäminen aloitettu. Siirry pudotuskohteeseen painamalla sarkainnäppäintä ja sitten pudota painamalla Enter-näppäintä tai peruuta painamalla Escape-näppäintä.",
  dragStartedTouch: "Vetäminen aloitettu. Siirry pudotuskohteeseen ja pudota kaksoisnapauttamalla.",
  dragStartedVirtual:
    "Vetäminen aloitettu. Siirry pudotuskohteeseen ja pudota napsauttamalla tai painamalla Enter-näppäintä.",
  endDragKeyboard: "Vedetään. Peruuta vetäminen painamalla Enter-näppäintä.",
  endDragTouch: "Vedetään. Peruuta vetäminen kaksoisnapauttamalla.",
  endDragVirtual: "Vedetään. Peruuta vetäminen napsauttamalla.",
  dropDescriptionKeyboard:
    "Pudota painamalla Enter-näppäintä. Peruuta vetäminen painamalla Escape-näppäintä.",
  dropDescriptionTouch: "Pudota kaksoisnapauttamalla.",
  dropDescriptionVirtual: "Pudota napsauttamalla.",
  dropCanceled: "Pudotus peruutettu.",
  dropComplete: "Pudotus suoritettu.",
  dropIndicator: "pudotuksen ilmaisin",
  dropOnRoot: "Pudota kohteeseen",
  dropOnItem: (v) => `Pudota kohteeseen ${text(v?.itemText)}`,
  insertBefore: (v) => `Lisää ennen kohdetta ${text(v?.itemText)}`,
  insertBetween: (v) =>
    `Lisää kohteiden ${text(v?.beforeItemText)} ja ${text(v?.afterItemText)} väliin`,
  insertAfter: (v) => `Lisää kohteen ${text(v?.itemText)} jälkeen`,
};
