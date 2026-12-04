import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `拖曳「${text(v?.itemText)}」`,
  dragSelectedItems: (v, f) =>
    `拖曳 ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 個選定項目`, other: () => `${f.number(Number(v?.count))} 個選定項目` })}`,
  dragDescriptionKeyboard: "按 Enter 鍵以開始拖曳。",
  dragDescriptionKeyboardAlt: "按 Alt+Enter 鍵以開始拖曳。",
  dragDescriptionTouch: "輕點兩下以開始拖曳。",
  dragDescriptionVirtual: "按一下滑鼠以開始拖曳。",
  dragDescriptionLongPress: "長按以開始拖曳。",
  dragSelectedKeyboard: (v, f) =>
    `按 Enter 鍵以拖曳 ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 個選定項目`, other: () => `${f.number(Number(v?.count))} 個選定項目` })}。`,
  dragSelectedKeyboardAlt: (v, f) =>
    `按 Alt+Enter 鍵以拖曳 ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 個選定項目`, other: () => `${f.number(Number(v?.count))} 個選定項目` })}。`,
  dragSelectedLongPress: (v, f) =>
    `長按以拖曳 ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 個選定項目`, other: () => `${f.number(Number(v?.count))} 個選定項目` })}。`,
  dragStartedKeyboard:
    "已開始拖曳。按 Tab 鍵以瀏覽至放置目標，然後按 Enter 鍵以放置，或按 Escape 鍵以取消。",
  dragStartedTouch: "已開始拖曳。瀏覽至放置目標，然後輕點兩下以放置。",
  dragStartedVirtual: "已開始拖曳。瀏覽至放置目標，然後按一下滑鼠或按 Enter 鍵以放置。",
  endDragKeyboard: "拖曳中。按 Enter 鍵以取消拖曳。",
  endDragTouch: "拖曳中。輕點兩下以取消拖曳。",
  endDragVirtual: "拖曳中。按一下滑鼠以取消拖曳。",
  dropDescriptionKeyboard: "按 Enter 鍵以放置。按 Escape 鍵以取消拖曳。",
  dropDescriptionTouch: "輕點兩下以放置。",
  dropDescriptionVirtual: "按一下滑鼠以放置。",
  dropCanceled: "放置已取消。",
  dropComplete: "放置已完成。",
  dropIndicator: "放置指示器",
  dropOnRoot: "放置在",
  dropOnItem: (v) => `放置在「${text(v?.itemText)}」上`,
  insertBefore: (v) => `插入至「${text(v?.itemText)}」之前`,
  insertBetween: (v) => `插入至「${text(v?.beforeItemText)}」和「${text(v?.afterItemText)}」之間`,
  insertAfter: (v) => `插入至「${text(v?.itemText)}」之後`,
};
