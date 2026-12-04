import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `${text(v?.itemText)} をドラッグ`,
  dragSelectedItems: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 個の選択項目`, other: () => `${f.number(Number(v?.count))} 個の選択項目` })} をドラッグ`,
  dragDescriptionKeyboard: "Enter キーを押してドラッグを開始してください。",
  dragDescriptionKeyboardAlt: "Alt+Enter キーを押してドラッグを開始します。",
  dragDescriptionTouch: "ダブルタップしてドラッグを開始します。",
  dragDescriptionVirtual: "クリックしてドラッグを開始します。",
  dragDescriptionLongPress: "長押ししてドラッグを開始します。",
  dragSelectedKeyboard: (v, f) =>
    `Enter キーを押して、${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 選択した項目`, other: () => `${f.number(Number(v?.count))} 選択した項目` })}をドラッグします。`,
  dragSelectedKeyboardAlt: (v, f) =>
    `Alt+Enter キーを押して、${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 選択した項目`, other: () => `${f.number(Number(v?.count))} 選択した項目` })}をドラッグします。`,
  dragSelectedLongPress: (v, f) =>
    `長押しして、${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))} 選択した項目`, other: () => `${f.number(Number(v?.count))} 選択した項目` })}をドラッグします。`,
  dragStartedKeyboard:
    "ドラッグを開始します。Tab キーを押してドロップターゲットにいどうし、Enter キーを押してドロップするか、Esc キーを押してキャンセルします。",
  dragStartedTouch:
    "ドラッグを開始しました。ドロップのターゲットに移動し、ダブルタップしてドロップします。",
  dragStartedVirtual:
    "ドラッグを開始しました。ドロップのターゲットに移動し、クリックまたは Enter キーを押してドロップします。",
  endDragKeyboard: "ドラッグしています。Enter キーを押してドラッグをキャンセルします。",
  endDragTouch: "ドラッグしています。ダブルタップしてドラッグをキャンセルします。",
  endDragVirtual: "ドラッグしています。クリックしてドラッグをキャンセルします。",
  dropDescriptionKeyboard:
    "Enter キーを押してドロップします。Esc キーを押してドラッグをキャンセルします。",
  dropDescriptionTouch: "ダブルタップしてドロップします。",
  dropDescriptionVirtual: "クリックしてドロップします。",
  dropCanceled: "ドロップがキャンセルされました。",
  dropComplete: "ドロップが完了しました。",
  dropIndicator: "ドロップインジケーター",
  dropOnRoot: "ドロップ場所",
  dropOnItem: (v) => `${text(v?.itemText)} にドロップ`,
  insertBefore: (v) => `${text(v?.itemText)} の前に挿入`,
  insertBetween: (v) => `${text(v?.beforeItemText)} と ${text(v?.afterItemText)} の間に挿入`,
  insertAfter: (v) => `${text(v?.itemText)} の後に挿入`,
};
