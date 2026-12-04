import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `拖动 ${text(v?.itemText)}`,
  dragSelectedItems: (v, f) =>
    `拖动 ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 选中项目`, other: () => `${f.number(Number(v?.count))} 选中项目` })}`,
  dragDescriptionKeyboard: "按 Enter 开始拖动。",
  dragDescriptionKeyboardAlt: "按 Alt + Enter 开始拖动。",
  dragDescriptionTouch: "双击开始拖动。",
  dragDescriptionVirtual: "单击开始拖动。",
  dragDescriptionLongPress: "长按以开始拖动。",
  dragSelectedKeyboard: (v, f) =>
    `按 Enter 以拖动 ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 个选定项`, other: () => `${f.number(Number(v?.count))} 个选定项` })}。`,
  dragSelectedKeyboardAlt: (v, f) =>
    `按 Alt + Enter 以拖动 ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 个选定项`, other: () => `${f.number(Number(v?.count))} 个选定项` })}。`,
  dragSelectedLongPress: (v, f) =>
    `长按以拖动 ${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 个选定项`, other: () => `${f.number(Number(v?.count))} 个选定项` })}。`,
  dragStartedKeyboard: "已开始拖动。按 Tab 导航到放置目标，然后按 Enter 放置或按 Escape 取消。",
  dragStartedTouch: "已开始拖动。导航到放置目标，然后双击放置。",
  dragStartedVirtual: "已开始拖动。导航到放置目标，然后单击或按 Enter 放置。",
  endDragKeyboard: "正在拖动。按 Enter 取消拖动。",
  endDragTouch: "正在拖动。双击取消拖动。",
  endDragVirtual: "正在拖动。单击取消拖动。",
  dropDescriptionKeyboard: "按 Enter 放置。按 Escape 取消拖动。",
  dropDescriptionTouch: "双击放置。",
  dropDescriptionVirtual: "单击放置。",
  dropCanceled: "放置已取消。",
  dropComplete: "放置已完成。",
  dropIndicator: "放置标记",
  dropOnRoot: "放置于",
  dropOnItem: (v) => `放置于 ${text(v?.itemText)}`,
  insertBefore: (v) => `插入到 ${text(v?.itemText)} 之前`,
  insertBetween: (v) => `插入到 ${text(v?.beforeItemText)} 和 ${text(v?.afterItemText)} 之间`,
  insertAfter: (v) => `插入到 ${text(v?.itemText)} 之后`,
};
