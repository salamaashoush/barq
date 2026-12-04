import type { LocalizedString } from "../../i18n.ts";
import type { DndMessage } from "../strings.ts";
import { text } from "./text.ts";

export const strings: Record<DndMessage, LocalizedString> = {
  dragItem: (v) => `${text(v?.itemText)} 드래그`,
  dragSelectedItems: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))}개 선택 항목`, other: () => `${f.number(Number(v?.count))}개 선택 항목` })} 드래그`,
  dragDescriptionKeyboard: "드래그를 시작하려면 Enter를 누르세요.",
  dragDescriptionKeyboardAlt: "드래그를 시작하려면 Alt + Enter를 누르십시오.",
  dragDescriptionTouch: "드래그를 시작하려면 더블 탭하세요.",
  dragDescriptionVirtual: "드래그를 시작하려면 클릭하세요.",
  dragDescriptionLongPress: "드래그를 시작하려면 길게 누르십시오.",
  dragSelectedKeyboard: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))}개 선택 항목`, other: () => `${f.number(Number(v?.count))}개 선택 항목` })}을 드래그하려면 Enter를 누르십시오.`,
  dragSelectedKeyboardAlt: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))}개 선택 항목`, other: () => `${f.number(Number(v?.count))}개 선택 항목` })}을 드래그하려면 Alt + Enter를 누르십시오.`,
  dragSelectedLongPress: (v, f) =>
    `${f.plural(Number(v?.count), { one: () => `${f.number(Number(v?.count))}개 선택 항목`, other: () => `${f.number(Number(v?.count))}개 선택 항목` })}을 드래그하려면 길게 누르십시오.`,
  dragStartedKeyboard:
    "드래그가 시작되었습니다. Tab을 눌러 드롭 대상으로 이동한 다음 Enter를 눌러 드롭하거나 Esc를 눌러 취소하세요.",
  dragStartedTouch: "드래그가 시작되었습니다. 드롭 대상으로 이동한 다음 더블 탭하여 드롭하세요.",
  dragStartedVirtual:
    "드래그가 시작되었습니다. 드롭 대상으로 이동한 다음 클릭하거나 Enter를 눌러 드롭하세요.",
  endDragKeyboard: "드래그 중입니다. 드래그를 취소하려면 Enter를 누르세요.",
  endDragTouch: "드래그 중입니다. 드래그를 취소하려면 더블 탭하세요.",
  endDragVirtual: "드래그 중입니다. 드래그를 취소하려면 클릭하세요.",
  dropDescriptionKeyboard: "드롭하려면 Enter를 누르세요. 드래그를 취소하려면 Esc를 누르세요.",
  dropDescriptionTouch: "더블 탭하여 드롭하세요.",
  dropDescriptionVirtual: "드롭하려면 클릭하세요.",
  dropCanceled: "드롭이 취소되었습니다.",
  dropComplete: "드롭이 완료되었습니다.",
  dropIndicator: "드롭 표시기",
  dropOnRoot: "드롭 대상",
  dropOnItem: (v) => `${text(v?.itemText)}에 드롭`,
  insertBefore: (v) => `${text(v?.itemText)} 이전에 삽입`,
  insertBetween: (v) => `${text(v?.beforeItemText)} 및 ${text(v?.afterItemText)} 사이에 삽입`,
  insertAfter: (v) => `${text(v?.itemText)} 이후에 삽입`,
};
