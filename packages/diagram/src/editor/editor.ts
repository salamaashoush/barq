import {
  ARROW_TYPE,
  CURSOR_TYPE,
  DEFAULT_STICKY_NOTE_SIZE,
  SCROLL_TIMEOUT,
  debounce,
  arrayToMap,
  FRAME_STYLE,
  MIME_TYPES,
  MQ_RIGHT_SIDEBAR_MIN_WIDTH,
  THEME,
  getFontString,
  sceneCoordsToViewportCoords,
  DEFAULT_COLLISION_THRESHOLD,
  DEFAULT_STROKE_STREAMLINE,
  DEFAULT_STROKE_STREAMLINE_PRECISE,
  DOUBLE_TAP_POSITION_THRESHOLD,
  DRAGGING_THRESHOLD,
  ELEMENT_SHIFT_TRANSLATE_AMOUNT,
  ELEMENT_TRANSLATE_AMOUNT,
  AppEventBus,
  Emitter,
  KEYS,
  LINE_CONFIRM_THRESHOLD,
  MINIMUM_ARROW_SIZE,
  POINTER_BUTTON,
  TAP_TWICE_TIMEOUT,
  TOUCH_CTX_MENU_TIMEOUT,
  ROUNDNESS,
  createUserAgentDescriptor,
  getFormFactor,
  getGridPoint,
  getStrokeWidthByKey,
  invariant,
  isArrowKey,
  isLocalLink,
  isIOS,
  isTransparent,
  isInputLike,
  isSelectionLikeTool,
  isShallowEqual,
  isWritableElement,
  normalizeLink,
  randomId,
  shouldMaintainAspectRatio,
  shouldResizeFromCenter,
  shouldRotateWithDiscreteAngle,
  tupleToCoors,
  updateActiveTool,
  updateStable,
  viewportCoordsToSceneCoords,
  wrapEvent,
  EVENT,
} from "@excalidraw/common";
import {
  bindBindingElementToFixedPoint,
  bindOrUnbindBindingElement,
  bindOrUnbindBindingElements,
  calculateFixedPointForNonElbowArrowBinding,
  CaptureUpdateAction,
  deepCopyElement,
  dragNewElement,
  dragNewTextElement,
  getEndpointBoundTextDragAnchor,
  getTextBindingForArrowEndpoint,
  getUnboundArrowEndpointAtPoint,
  getContainerCenter,
  getContainerElement,
  duplicateElements,
  excludeElementsInFramesFromSelection,
  filterElementsEligibleAsFrameChildren,
  redrawTextBoundingBox,
  syncInvalidIndices,
  syncMovedIndices,
  getMinTextElementWidth,
  hasBoundTextElement,
  isEndpointBoundText,
  isElementLink,
  parseElementLinkFromURL,
  isTextBindableContainer,
  isValidTextContainer,
  getBindingStrategyForDraggingBindingElementEndpoints,
  getCommonBounds,
  getContainingFrame,
  getCursorForResizingElement,
  getDragOffsetXY,
  getElementsInResizingFrame,
  getFrameArrowIdsToReattach,
  getFrameChildrenInsertionIndex,
  getFrameLikeTitle,
  getElementsInNewFrame,
  addElementsToFrame,
  isElementInViewport,
  newFrameElement,
  getHoveredElementForBinding,
  getNormalizedDimensions,
  getSelectedGroupIdForElement,
  getSelectedGroupIds,
  getSnapOutlineMidPoint,
  handleFocusPointDrag,
  handleFocusPointHover,
  handleFocusPointPointerUp,
  hasBoundingBox,
  hitElementBoundingBox,
  hitElementBoundText,
  hitElementItself,
  isArrowElement,
  isBindableElement,
  isBindingElement,
  isBoundToContainer,
  isBindingElementType,
  isBindingEnabled,
  isBoundToElementNotIn,
  isCursorInFrame,
  isElbowArrow,
  isEligibleFrameChildType,
  isFrameClippable,
  isEmbeddableElement,
  isFrameLikeElement,
  isIframeLikeElement,
  isInvisiblySmallElement,
  isLinearElement,
  isLineElement,
  isPathALoop,
  isPointInElement,
  isSimpleArrow,
  isTextElement,
  isImageElement,
  isInitializedImageElement,
  normalizeSVG,
  ShapeCache,
  isUsingAdaptiveRadius,
  LinearElementEditor,
  makeNextSelectedElementIds,
  maybeHandleArrowPointlikeDrag,
  mutateElement,
  newElementWith,
  moveFrameArrows,
  newArrowElement,
  newElement,
  newFreeDrawElement,
  newMagicFrameElement,
  newEmbeddableElement,
  newStickyNoteElement,
  getStickyNoteMinSize,
  isStickyNoteElement,
  newLinearElement,
  removeArrowsWithoutEndInFrame,
  removeElementsFromFrame,
  replaceAllElementsInFrame,
  Store,
  StoreDelta,
  updateBoundElements,
  updateFrameMembershipOfSelectedElements,
  elementOverlapsWithFrame,
} from "@excalidraw/element";
import { getRenderEnvironment } from "@excalidraw/element/renderEnvironment";
import { pointDistance, pointFrom } from "@excalidraw/math";

import type { EditorInterface } from "@excalidraw/common";
import type {
  ApplyToOptions,
  ArrowEndpoint,
  BindingStrategy,
  DurableIncrement,
  EphemeralIncrement,
  ElementUpdate,
} from "@excalidraw/element";
import type { RenderEnvironment } from "@excalidraw/element/renderEnvironment";
import type {
  ExcalidrawBindableElement,
  ExcalidrawElbowArrowElement,
  ExcalidrawElement,
  ExcalidrawFrameLikeElement,
  ExcalidrawGenericElement,
  ExcalidrawImageElement,
  ExcalidrawIframeLikeElement,
  ExcalidrawLinearElement,
  ExcalidrawTextContainer,
  ExcalidrawTextElement,
  FileId,
  FixedPoint,
  NonDeleted,
  NonDeletedExcalidrawElement,
  Ordered,
  OrderedExcalidrawElement,
  SceneElementsMap,
  Theme,
} from "@excalidraw/element/types";
import type { GlobalPoint, LocalPoint } from "@excalidraw/math";

import { getDefaultAppState, isEraserActive, isHandToolActive } from "../app-state.ts";
import { parseDataTransferEvent } from "../clipboard.ts";
import { errorMessageOf, type LocalizedMessage } from "../i18n.ts";
import {
  dataURLToString,
  getDataURL_sync,
  isSupportedImageFile,
  loadFromBlob,
  loadSceneOrLibraryFromBlob,
  normalizeFile,
} from "../data/blob.ts";
import { distributeLibraryItemsOnSquareGrid } from "../data/library.ts";
import { parseLibraryJSON } from "../data/blob.ts";
import { Library } from "./library.ts";
import { restoreElements } from "../data/restore.ts";
import { ImageSceneDataError } from "../errors.ts";
import { restore } from "../data/restore.ts";
import { fitToContent, wheelNavigation, type ViewportState } from "../navigation.ts";
import { getCollaboratorsRenderConfig } from "../clients.ts";
import { getSelectionColor } from "../renderer/helpers.ts";
import { renderInteractiveScene } from "../renderer/interactive-scene.ts";
import { renderNewElementScene } from "../renderer/new-element-scene.ts";
import { SceneCanvas, type RenderableElements } from "../scene-canvas.ts";
import { getNormalizedZoom } from "../scene/normalize.ts";
import { isOverScrollBars } from "../scene/scrollbars.ts";
import {
  constrainScrollState,
  getViewportForZoomWithScrollConstraints,
  type ViewportFit,
} from "../viewport.ts";
import { ActionManager } from "./actions/manager.ts";
import { actionFinalize } from "./actions/finalize.ts";
import { actionToggleLinearEditor } from "./actions/linear-editor.ts";
import { createRedoAction, createUndoAction, editorActions } from "./actions/index.ts";
import {
  type Announcement,
  EDITING_GROUP,
  actionAnnouncement,
  describeSelection,
  describeTool,
} from "./announce.ts";
import { EditorCursor } from "./cursor.ts";
import { History } from "./history.ts";
import {
  EditorSelection,
  getSelectionStateForElements,
  selectGroupsForSelectedElements,
} from "./selection.ts";
import { SelectionTool } from "./selection-tool.ts";
import { EditorViewport } from "./viewport.ts";
import { AppStateObserver, type OnStateChange } from "./state-observer.ts";
import { copyElementRenderOverrides, getElementRenderOffsets } from "./render-overrides.ts";
import { getName } from "./actions/export.ts";
import { isPointHittingLink } from "../renderer/link-icons.ts";
import {
  getReferenceSnapPoints,
  getSnapLinesAtPointer,
  getVisibleGaps,
  isActiveToolNonLinearSnappable,
  isSnappingEnabled,
  SnapCache,
  snapNewElement,
} from "./snapping.ts";
import { EditorClipboard } from "./clipboard.ts";
import { convertElementTypes, getConversionTypeFromElements } from "./convert.ts";
import { commitDraggedDuplicates, runOnDuplicate } from "./duplicate.ts";
import { EditorFlowchart } from "./flowchart.ts";
import { EditorImages } from "./images.ts";
import { EditorText } from "./text.ts";
import { actionChangeBucketFillBackgroundColor, BucketFill } from "./bucket-fill.ts";
import { DrawShape } from "./draw-shape.ts";
import { MagicFrame } from "./magic-frame.ts";
import { EditorEmbeds, isEmbeddableLink, type Embed, type EmbedParts } from "./embeds.ts";
import { EraserTrail, LaserTrails, LassoTrail } from "./trails.ts";
import { TextTool } from "./text-tool.ts";
import { TOGGLE_TOOLS, findToolByKey, isEditorTool } from "./tools.ts";
import { patchLinearEditor } from "./linear.ts";
import { getContextMenuItems } from "./context-menu.ts";
import { TOOL_DRAG_PREVIEW_OPACITY, ToolDrag } from "./tool-drag.ts";
import {
  defaultEditorHost,
  isDefaultUIEnabled,
  isUIControlEnabled,
  type EditorHost,
} from "./ui-options.ts";

import type { DiagramScene, ExcalidrawLibraryIds } from "../data/types.ts";
import type { InteractiveSceneRenderAnimationState, ScrollBars } from "../scene/types.ts";
import type {
  AppState,
  BinaryFileData,
  BinaryFiles,
  Collaborator,
  FrameNameBounds,
  KeyboardModifiersObject,
  LibraryItems,
  NullableGridSize,
  OnUserFollowedPayload,
  PointerUpdatePayload,
  ElementRenderOffsets,
  ElementRenderOverrides,
  SidebarName,
  SidebarTabName,
  SocketId,
  ToolType,
  Offsets,
  UIControl,
  ViewportOffsetsOptions,
  Zoom,
} from "../types.ts";
import type { SetViewportOptions } from "../viewport.ts";
import type { FinalizeData } from "./actions/finalize.ts";
import type { TextEditRequest } from "./text.ts";

export type { TextEditRequest };
import type {
  Action,
  ActionResult,
  ElementApp,
  PointerDownState,
  ReactCanvasPointerEvent,
} from "./types.ts";
import type { Coords } from "../types.ts";

/** What `onChange` hands over: Excalidraw's `onChange` arguments. */
export type DiagramChangeListener = (
  elements: readonly OrderedExcalidrawElement[],
  appState: AppState,
  files: BinaryFiles,
) => void;

/** A frame's name, which the host shows over the canvas, as text or, while it is edited, an input. */
export interface FrameName {
  id: ExcalidrawFrameLikeElement["id"];
  /** The name, or the frame's default title. */
  title: string;
  editing: boolean;
}

/** The scene an `updateScene` replaces, and how the change is recorded for undo. */
export interface SceneData {
  elements?: readonly ExcalidrawElement[];
  appState?: Partial<AppState> | null;
  /** The collaborators in place of the current ones: their cursors, selections and laser trails. */
  collaborators?: Map<SocketId, Collaborator>;
  /**
   * `"IMMEDIATELY"` is undoable at once, `"NEVER"` never (remote updates,
   * loading a scene), `"EVENTUALLY"` with the next undoable change.
   * @default "EVENTUALLY"
   */
  captureUpdate?: (typeof CaptureUpdateAction)[keyof typeof CaptureUpdateAction];
}

export interface ToolChoice {
  type: ToolType;
  locked?: boolean;
}

export interface ScrollToContentOptions {
  fit?: ViewportFit;
}

export interface HistoryApi {
  clear(): void;
}

export interface ToggleSidebarOptions {
  name: SidebarName | null;
  tab?: SidebarTabName;
  force?: boolean;
}

/**
 * What a page can do with a mounted editor, under the names of Excalidraw's
 * imperative API, so code written against `excalidrawAPI` ports as it is.
 */
export interface DiagramEditorApi {
  updateScene(scene: SceneData): void;
  getSceneElements(): readonly NonDeletedExcalidrawElement[];
  getSceneElementsIncludingDeleted(): readonly OrderedExcalidrawElement[];
  getAppState(): Readonly<AppState>;
  getFiles(): BinaryFiles;
  /** Adds the files the scene does not have yet, and draws the images that show them. */
  addFiles(files: readonly BinaryFileData[]): void;
  setActiveTool(tool: ToolChoice): void;
  scrollToContent(target?: readonly ExcalidrawElement[], opts?: ScrollToContentOptions): void;
  resetScene(): void;
  refresh(): void;
  history: HistoryApi;
  /** Subscribes to every change; returns the unsubscribe. */
  onChange(listener: DiagramChangeListener): () => void;
  /** Subscribes to the pointer as it moves, presses and releases, as `onPointerUpdate` is called. */
  onPointerUpdate(listener: (payload: PointerUpdatePayload) => void): () => void;
  /** Subscribes to the viewport moving or zooming. */
  onScrollChange(listener: (scrollX: number, scrollY: number, zoom: Zoom) => void): () => void;
  /** Subscribes to requests to follow a collaborator, or to stop, from the user list and the viewport. */
  onUserFollow(listener: (payload: OnUserFollowedPayload) => void): () => void;
  /** The editor's token, which a library site sends back to install a library without asking. */
  readonly id: string;
  /** Excalidraw's `updateLibrary`: replaces or merges the library's items, from items or a file. */
  updateLibrary: Library["updateLibrary"];
  /** Whether the editor is gone; its getters and subscriptions throw from then on. */
  readonly isDestroyed: boolean;
  /**
   * Applies store deltas, squashed into one, to copies of the elements and
   * the app state, and returns them with whether anything changed; the scene
   * is not touched.
   */
  applyDeltas(
    deltas: StoreDelta[],
    options?: ApplyToOptions,
  ): [SceneElementsMap, AppState, boolean];
  /** Changes an element in the scene, its version bumped; `informMutation` redraws. */
  mutateElement<TElement extends ExcalidrawElement>(
    element: TElement,
    updates: ElementUpdate<TElement>,
    informMutation?: boolean,
  ): TElement;
  getSceneElementsMapIncludingDeleted(): SceneElementsMap;
  /**
   * Selects elements (or ids), adds them to the selection, removes them, or
   * clears it, by the editor's rules: with their groups unless `deep`, a frame
   * apart from its children, locked ones only with `includeLocked`. Text
   * editing and cropping end; `captureUpdate` as for `updateScene`.
   */
  selection: Pick<EditorSelection, "select" | "add" | "remove" | "clear">;
  /** The scene's name, the host's `name`, or "Untitled" and the date. */
  getName(): string;
  /**
   * Shows a target (a box, elements, an id or an element link), animated
   * unless `animation: false`, and installs or lifts a scroll or zoom lock;
   * `null` lifts the lock.
   */
  setViewport(opts: SetViewportOptions | null): void;
  /** How far the rendered UI reaches into the canvas from each side, padded. */
  getViewportOffsets(opts?: ViewportOffsetsOptions): Offsets;
  /**
   * Replaces the transient opacities and offsets drawn over the document's,
   * `null` clearing them: nothing in the document, the history or `onChange`
   * changes, and exports and hit-testing keep the document's values.
   */
  setElementRenderOverrides(overrides: ElementRenderOverrides | null): void;
  /** Adds an action the keys and `executeAction` reach. */
  registerAction(action: Action): void;
  setToast(toast: AppState["toast"]): void;
  setCursor(cursor: string): void;
  /** The active tool's cursor again. */
  resetCursor(): void;
  /**
   * Opens a sidebar (on a tab), or closes it when it is open there; `force`
   * opens or closes it outright. Returns whether it is open.
   */
  toggleSidebar(opts: ToggleSidebarOptions): boolean;
  /** The layout of the moment: the form factor, touch, and whether a sidebar fits. */
  getEditorInterface(): EditorInterface;
  /** Which parts of frames draw (the frames stay interactive); for view mode. */
  updateFrameRendering(
    opts:
      | Partial<AppState["frameRendering"]>
      | ((prevState: AppState["frameRendering"]) => Partial<AppState["frameRendering"]>),
  ): void;
  /** Subscribes to the store's increments, durable (undoable) and ephemeral. */
  onIncrement(listener: (event: DurableIncrement | EphemeralIncrement) => void): () => void;
  /** Subscribes to presses on the canvas. */
  onPointerDown(
    listener: (
      activeTool: AppState["activeTool"],
      pointerDownState: PointerDownState,
      event: PointerEvent,
    ) => void,
  ): () => void;
  /** Subscribes to the release of a press on the canvas. */
  onPointerUp(
    listener: (
      activeTool: AppState["activeTool"],
      pointerDownState: PointerDownState,
      event: PointerEvent,
    ) => void,
  ): () => void;
  /**
   * Subscribes to a key, keys or a selector of the app state changing, or to a
   * predicate holding; without a callback, a promise of the next change.
   */
  onStateChange: OnStateChange;
  /**
   * Subscribes to the editor's life: `"editor:mount"`, `"editor:initialize"`
   * (the initial scene loaded) and `"editor:unmount"`, each once and replayed
   * to a late subscriber; without a callback, a promise of it.
   */
  onEvent: EditorLifecycleEvents["on"];
}

export interface MountItemPayload {
  excalidrawAPI: DiagramEditorApi;
  container: HTMLElement;
}

export type DiagramEditorEventMap = {
  "editor:mount": [payload: MountItemPayload];
  "editor:initialize": [api: DiagramEditorApi];
  "editor:unmount": [];
};

const editorLifecycleEventBehavior = {
  "editor:mount": { cardinality: "once", replay: "last" },
  "editor:initialize": { cardinality: "once", replay: "last" },
  "editor:unmount": { cardinality: "once", replay: "last" },
} as const;

type EditorLifecycleEvents = AppEventBus<
  DiagramEditorEventMap,
  typeof editorLifecycleEventBehavior
>;

export interface InitialEditorState {
  viewport?: Omit<SetViewportOptions, "animation">;
}

export interface DiagramEditorOptions {
  /** The focusable element the canvases sit in: it takes the keyboard and is measured for the viewport. */
  container: HTMLElement;
  /** The scene. */
  canvas: HTMLCanvasElement;
  /** The element being drawn out, above the scene. */
  newElementCanvas: HTMLCanvasElement;
  /** The selection, handles and hover, above both; it takes the pointer. */
  interactiveCanvas: HTMLCanvasElement;
  /** An SVG over the canvases the laser, eraser and lasso draw their trails in. */
  svgLayer?: SVGSVGElement | null;
  initialData?: DiagramScene | null;
  /** Excalidraw's `initialState`: the viewport the initial scene opens at, as `setViewport` takes it. */
  initialState?: InitialEditorState;
  theme?: Theme;
  viewModeEnabled?: boolean;
  gridModeEnabled?: boolean;
  objectsSnapModeEnabled?: boolean;
  /** The document the editor lives in, when it is not the container's (an iframe's, mounted from its parent). */
  ownerDocument?: Document;
  /**
   * Where the renderer and the exports make canvases and images, and measure
   * text: one object for the editor's life, every render cache being keyed by it.
   * @default the owner window's
   */
  renderEnvironment?: RenderEnvironment;
  /** What the host decides: the UI options, and the modes it controls. */
  host?: Partial<EditorHost>;
}

/**
 * Marks the editor's own UI inside the container: keys pressed and wheels
 * turned there are the control's, not the canvas'.
 */
export const EDITOR_UI_ATTRIBUTE = "data-diagram-ui";

/** Keys a focused control in the UI owns: moving within it, pressing it, leaving it. */
const CONTROL_KEYS = new Set<string>([
  KEYS.ARROW_UP,
  KEYS.ARROW_DOWN,
  KEYS.ARROW_LEFT,
  KEYS.ARROW_RIGHT,
  KEYS.ENTER,
  KEYS.SPACE,
  KEYS.TAB,
  "Home",
  "End",
  KEYS.PAGE_UP,
  KEYS.PAGE_DOWN,
  KEYS.ESCAPE,
]);

/** Whether the event happened in the editor's own UI rather than on the canvas. */
function isFromEditorUI(event: Event): boolean {
  const target = event.target as Element | null;
  return (
    typeof target?.closest === "function" && target.closest(`[${EDITOR_UI_ATTRIBUTE}]`) !== null
  );
}

interface Gesture {
  pointers: Map<number, Coords>;
  lastCenter: Coords | null;
  initialDistance: number | null;
  initialScale: number | null;
}

type StateUpdate = Partial<AppState> | null | ((prevState: AppState) => Partial<AppState> | null);

const DEFAULT_EDITOR_INTERFACE: EditorInterface = {
  formFactor: "desktop",
  desktopUIMode: "full",
  userAgent: createUserAgentDescriptor(typeof navigator === "undefined" ? "" : navigator.userAgent),
  isTouchScreen: false,
  canFitSidebar: false,
  isLandscape: true,
};

/** The size a shape inserted from the keyboard takes, in scene units. */
const KEYBOARD_SHAPE_SIZE = 100;

function getCenter(pointers: Map<number, Coords>) {
  const all = [...pointers.values()];
  return {
    x: all.reduce((sum, each) => sum + each.x, 0) / all.length,
    y: all.reduce((sum, each) => sum + each.y, 0) / all.length,
  };
}

function getDistance(pointers: Map<number, Coords>) {
  const [a, b] = [...pointers.values()];
  return a === undefined || b === undefined ? 0 : Math.hypot(a.x - b.x, a.y - b.y);
}

interface FrameNameBox {
  x: number;
  y: number;
  width: number;
  height: number;
  zoom: number;
  versionNonce: number;
}

interface SelectionColorCache {
  theme: AppState["theme"];
  color: string;
}

interface SecondaryPress {
  x: number;
  y: number;
  moved: boolean;
  menuAsked: boolean;
}

export interface PasteOrLibraryOptions {
  elements: readonly ExcalidrawElement[];
  files: BinaryFiles | null;
  position: ClientPoint | "cursor" | "center";
  retainSeed?: boolean;
  preserveFrameChildrenOrder?: boolean;
}

export interface ClientPoint {
  clientX: number;
  clientY: number;
}

export interface AddedFiles {
  addedFiles: BinaryFiles;
}

interface ToolIdentity {
  type: string;
  customType?: string | null;
}

export interface RenderOverrideState {
  overrides: ElementRenderOverrides;
  offsets: ElementRenderOffsets;
}

export interface StandardToolChoice {
  type: ToolType;
}

export interface CustomToolChoice {
  type: "custom";
  customType: string;
}

export interface ToolChoiceFlags {
  locked?: boolean;
  fromSelection?: boolean;
}

export interface SetActiveToolOptions {
  keepSelection?: boolean;
  toggle?: boolean;
}

export interface TranslateViewportOptions {
  zoomPreConstrained?: boolean;
  preserveScrollConstraintsSnapBack?: boolean;
}

export interface ContextMenuPointer {
  clientX: number;
  clientY: number;
  pointerType?: string;
  button?: number;
}

export interface HitOptions {
  includeBoundTextElement?: boolean;
  includeLockedElements?: boolean;
}

export interface AllHitElements {
  allHitElements: NonDeleted<ExcalidrawElement>[];
}

export interface PreferSelected {
  preferSelected?: boolean;
}

export interface FrameAtCoordsOptions {
  excludeElementIds?: AppState["selectedElementIds"];
  currentFrameId?: ExcalidrawElement["frameId"];
}

/**
 * Excalidraw's editor, without React: the scene, the app state, the store and
 * its history, the tools, and the pointer and keyboard input that drive them,
 * over three canvases (the scene, the element being drawn, and the selection
 * with its handles). Ported from Excalidraw's `App` on `@excalidraw/element`.
 *
 * State changes are synchronous: `state` reads the latest at once. What
 * follows a change (the store's commit, which history records, `onChange`,
 * the live announcement) runs once per input event, or once per call from
 * outside one, and the canvases draw once a frame. A drag mutates the
 * dragged elements in place and redraws; nothing reactive runs per pointer
 * move.
 */
export class DiagramEditor {
  public readonly scene;
  public readonly store: Store;
  public readonly history: History;
  public readonly actionManager: ActionManager;
  public readonly selection: EditorSelection;
  public readonly selectionTool: SelectionTool;
  public readonly cursor: EditorCursor;
  public readonly text: EditorText;
  public readonly textTool: TextTool;
  public readonly images: EditorImages;
  public readonly clipboard: EditorClipboard;
  public readonly flowchart: EditorFlowchart;
  public readonly laserTrails: LaserTrails;
  public readonly eraserTrail: EraserTrail;
  public readonly lassoTrail: LassoTrail;
  /** A tool dragged out of the toolbar onto the canvas. */
  public readonly toolDrag: ToolDrag;
  public readonly library: Library;
  public readonly id = randomId();
  public readonly drawShape: DrawShape;
  public readonly magicFrame: MagicFrame;
  public readonly embeds: EditorEmbeds;
  public readonly bucketFill: BucketFill;
  /** What the eraser has marked, erased on pointer up. */
  public elementsPendingErasure = new Set<ExcalidrawElement["id"]>();
  public readonly renderEnvironment: RenderEnvironment;
  public readonly ownerWindow: Window & typeof globalThis;
  public readonly ownerDocument: Document;
  public editorInterface: EditorInterface = DEFAULT_EDITOR_INTERFACE;
  public readonly api: DiagramEditorApi;
  public readonly viewport: EditorViewport;
  /** What the host decides, which actions read as Excalidraw's read `app.props`. */
  public host: EditorHost;
  /** The element whose link icon the pointer is over, which a click opens. */
  public hitLinkElement: NonDeletedExcalidrawElement | undefined;

  /**
   * Text and arrows, Excalidraw's `AppArrowText`: the free endpoint a new
   * text binds to, the binding, drag-sizing such a text, and grabbing a label.
   */
  public readonly arrowText = {
    isBoundTextGrabbable: (element: NonDeletedExcalidrawElement, x: number, y: number) =>
      this.isBoundTextGrabbable(element, x, y),
    /**
     * A free arrow endpoint a new text could bind to: an arrow binding, so
     * Ctrl or Cmd turns it off. An element stacked above the arrow that the
     * pointer hits owns the click instead.
     */
    getBindableEndpointAtPosition: (x: number, y: number): ArrowEndpoint | null => {
      if (!isBindingEnabled(this.state)) {
        return null;
      }
      const endpoint = getUnboundArrowEndpointAtPoint(
        pointFrom(x, y),
        this.scene.getNonDeletedElements(),
        this.scene.getNonDeletedElementsMap(),
        this.state.zoom,
      );
      if (!endpoint) {
        return null;
      }
      const hitElement = this.getElementAtPosition(x, y, { includeLockedElements: true });
      if (
        hitElement &&
        hitElement.id !== endpoint.arrow.id &&
        this.scene.getElementIndex(hitElement.id) > this.scene.getElementIndex(endpoint.arrow.id)
      ) {
        return null;
      }
      return endpoint;
    },
    /** How a text reads as this endpoint's label: the side to bind, its alignment and place. */
    getTextBinding: ({ arrow, startOrEnd }: ArrowEndpoint, targetStrokeWidth: number) =>
      getTextBindingForArrowEndpoint(
        arrow,
        startOrEnd,
        this.scene.getNonDeletedElementsMap(),
        targetStrokeWidth,
      ),
    bindText: (
      { arrow, startOrEnd }: ArrowEndpoint,
      text: NonDeleted<ExcalidrawTextElement>,
      fixedPoint: FixedPoint,
    ): void => {
      bindBindingElementToFixedPoint(arrow, text, startOrEnd, fixedPoint, this.scene);
    },
    /** A text bound to an endpoint is placed by the binding: only its width is dragged out. */
    maybeDragNewText: (newElementBeingDrawn: ExcalidrawElement, pointerCoords: Coords): boolean => {
      if (
        !isTextElement(newElementBeingDrawn) ||
        !isEndpointBoundText(newElementBeingDrawn, this.scene.getNonDeletedElementsMap())
      ) {
        return false;
      }
      dragNewTextElement({
        newElement: newElementBeingDrawn,
        ...getEndpointBoundTextDragAnchor(newElementBeingDrawn),
        pointerX: pointerCoords.x,
        zoom: this.state.zoom.value,
        scene: this.scene,
        renderEnvironment: this.renderEnvironment,
      });
      return true;
    },
  };

  public lastPointerMoveEvent: PointerEvent | null = null;
  public lastPointerMoveCoords: Coords | null = null;
  public lastPointerDownEvent: PointerEvent | null = null;
  public lastPointerUpEvent: PointerEvent | null = null;
  /** The last pointer up came within a double tap's time of the one before. */
  public lastPointerUpIsDoubleClick = false;
  /** The pending switch into the inside-binding mode; the interactive renderer reads it. */
  public bindModeHandler: ReturnType<typeof setTimeout> | null = null;
  public activeResizeHandle: string | null = null;
  /** The text whose editor handed its alt-press over to the canvas, while it is replayed. */
  public handedOverTextId: ExcalidrawTextElement["id"] | null = null;

  private _state: AppState;
  private committedState: AppState;
  private files: BinaryFiles = {};
  private readonly sceneCanvas: SceneCanvas;
  private readonly changeEmitter = new Emitter<Parameters<DiagramChangeListener>>();
  private readonly pointerUpdateEmitter = new Emitter<[payload: PointerUpdatePayload]>();
  private readonly scrollChangeEmitter = new Emitter<
    [scrollX: number, scrollY: number, zoom: Zoom]
  >();
  private readonly userFollowEmitter = new Emitter<[payload: OnUserFollowedPayload]>();
  private readonly pointerDownEmitter = new Emitter<
    [activeTool: AppState["activeTool"], pointerDownState: PointerDownState, event: PointerEvent]
  >();
  private readonly pointerUpEmitter = new Emitter<
    [activeTool: AppState["activeTool"], pointerDownState: PointerDownState, event: PointerEvent]
  >();
  private readonly appStateObserver = new AppStateObserver(() => this.state);
  private readonly lifecycleEvents: EditorLifecycleEvents = new AppEventBus(
    editorLifecycleEventBehavior,
  );
  private initialized = false;
  /** Whether the container has been in the page, which the viewport and `editor:initialize` wait for. */
  private started = false;
  private elementRenderOverrides: ElementRenderOverrides = new Map();
  /** The offsets of `elementRenderOverrides`, the same map while they do not change. */
  private elementRenderOffsets: ElementRenderOffsets = new Map();
  private readonly announceEmitter = new Emitter<[message: string, localized: LocalizedMessage]>();
  private readonly textEditEmitter = new Emitter<[request: TextEditRequest]>();
  private readonly textEditEndEmitter = new Emitter();
  private readonly frameNamesEmitter = new Emitter<[frames: readonly FrameName[]]>();
  private readonly frameNameElements = new Map<string, HTMLElement>();
  private frameNamesKey = "";
  private frameNames: readonly FrameName[] = [];
  private readonly frameNameBounds = new Map<string, FrameNameBox>();
  private readonly listeners: (() => void)[] = [];
  private readonly resize: ResizeObserver | null = null;
  private readonly gesture: Gesture = {
    pointers: new Map(),
    lastCenter: null,
    initialDistance: null,
    initialScale: null,
  };
  private batchDepth = 0;
  private stateDirty = false;
  private sceneDirty = false;
  private commitScheduled = false;
  private committing = false;
  private afterCommit: (() => void)[] = [];
  private frame: number | null = null;
  private renderPending = false;
  private inputDepth = 0;
  private readonly renderTask = new MessageChannel();
  private lastStaticKey: string | null = null;
  private renderable: RenderableElements | null = null;
  private scrollBars: ScrollBars | null = null;
  private animationState: InteractiveSceneRenderAnimationState | undefined;
  private lastFrameTime = 0;
  private pendingPointerUp: ((event: PointerEvent | null) => void) | null = null;
  private lastCompletedCanvasClicks: Coords[] = [];
  private lastPosition = { x: 0, y: 0 };
  private spaceHeld = false;
  private panTeardown: (() => void) | null = null;
  private isDraggingScrollBar = false;
  private resetCacheIgnoreZoom: number | null = null;
  private newElementCanvasDrawn = false;
  private cachedSelectionColor: SelectionColorCache | null = null;
  private destroyed = false;
  private loadingScene = false;
  private themeUpdated = false;
  /**
   * A secondary-button press: a pan when it drags, the context menu when it
   * does not. Browsers send `contextmenu` with the press (macOS, Linux) or
   * after the release (Windows); either way the menu opens once, on release.
   */
  private secondaryPress: SecondaryPress | null = null;
  private consumeNextContextMenu = false;
  private didTapTwice = false;
  private tappedTwiceTimer = 0;
  private firstTapPosition: Coords | null = null;
  private touchTimeout = 0;
  private invalidateContextMenu = false;

  public constructor(private readonly options: DiagramEditorOptions) {
    const { container, interactiveCanvas } = options;
    // the ref may run before the container is in the page, while it still
    // belongs to a template's inert document
    this.ownerWindow =
      options.ownerDocument?.defaultView ?? container.ownerDocument.defaultView ?? window;
    this.ownerDocument = options.ownerDocument ?? this.ownerWindow.document;
    this.renderEnvironment = options.renderEnvironment ?? getRenderEnvironment();
    this.host = { ...defaultEditorHost(), ...options.host };

    const defaults = getDefaultAppState();
    this._state = {
      ...defaults,
      theme: options.theme ?? defaults.theme,
      // a non-interactive editor is in view mode, so every edit-mode gate holds
      viewModeEnabled: this.isInteractionEnabled() ? (options.viewModeEnabled ?? false) : true,
      gridModeEnabled: options.gridModeEnabled ?? false,
      objectsSnapModeEnabled: options.objectsSnapModeEnabled ?? defaults.objectsSnapModeEnabled,
      activeTool: this.forcedActiveTool(defaults) ?? defaults.activeTool,
      width: 1,
      height: 1,
      offsetLeft: 0,
      offsetTop: 0,
    };
    this.committedState = this._state;

    this.sceneCanvas = new SceneCanvas(
      options.canvas,
      [],
      () => this.onSceneUpdate(),
      this.ownerDocument,
    );
    this.sceneCanvas.renderEnvironment = options.renderEnvironment;
    this.scene = this.sceneCanvas.scene;
    this.store = new Store(this);
    this.history = new History(this.store);
    this.store.onDurableIncrementEmitter.on((increment) => {
      this.history.record(increment.delta);
    });

    this.actionManager = new ActionManager(
      (result, action) => this.syncActionResult(result, action),
      () => this.state,
      () => this.scene.getElementsIncludingDeleted(),
      this,
    );
    this.actionManager.registerAll(editorActions);
    this.actionManager.registerAll([
      createUndoAction(this.history),
      createRedoAction(this.history),
      actionChangeBucketFillBackgroundColor as Action,
    ]);

    this.selection = new EditorSelection(this);
    this.selectionTool = new SelectionTool(this);
    this.cursor = new EditorCursor(interactiveCanvas, () => this.state);
    this.text = new EditorText(this);
    this.textTool = new TextTool(this);
    this.images = new EditorImages(this);
    this.clipboard = new EditorClipboard(this);
    this.flowchart = new EditorFlowchart(this);
    this.laserTrails = new LaserTrails(this);
    this.eraserTrail = new EraserTrail(this);
    this.lassoTrail = new LassoTrail(this);
    this.toolDrag = new ToolDrag(this);
    this.library = new Library({
      ownerWindow: this.ownerWindow,
      setState: (state) => this.batch(() => this.setState(state)),
      focusContainer: () => this.focusContainer(),
    });
    this.drawShape = new DrawShape(this);
    this.magicFrame = new MagicFrame(this);
    this.embeds = new EditorEmbeds(this);
    this.bucketFill = new BucketFill(this);
    this.viewport = new EditorViewport(this, {
      isGestureActive: () => this.gesture.pointers.size >= 2 || this.panTeardown !== null,
    });
    if (options.svgLayer) {
      this.drawShape.start(options.svgLayer);
      this.laserTrails.start(options.svgLayer);
      this.eraserTrail.start(options.svgLayer);
      this.lassoTrail.start(options.svgLayer);
    }

    this.api = {
      updateScene: (scene) => this.batch(() => this.updateScene(scene)),
      getSceneElements: () => this.scene.getNonDeletedElements(),
      getSceneElementsIncludingDeleted: () => this.scene.getElementsIncludingDeleted(),
      getAppState: () => this.state,
      getFiles: () => this.files,
      addFiles: (files) => this.batch(() => this.addFiles(files)),
      setActiveTool: (tool) => this.batch(() => this.setActiveTool(tool)),
      scrollToContent: (target, opts) => this.batch(() => this.scrollToContent(target, opts)),
      resetScene: () => this.batch(() => this.resetScene()),
      refresh: () => this.batch(() => this.refresh()),
      history: { clear: () => this.history.clear() },
      onChange: (listener) => this.changeEmitter.on(listener),
      onPointerUpdate: (listener) => this.pointerUpdateEmitter.on(listener),
      onScrollChange: (listener) => this.scrollChangeEmitter.on(listener),
      onUserFollow: (listener) => this.userFollowEmitter.on(listener),
      id: this.id,
      updateLibrary: (opts) => this.library.updateLibrary(opts),
      isDestroyed: false,
      applyDeltas: (deltas, opts) => this.applyDeltas(deltas, opts),
      mutateElement: (element, updates, informMutation) =>
        this.batch(() => this.mutateElement(element, updates, informMutation)),
      getSceneElementsMapIncludingDeleted: () => this.scene.getElementsMapIncludingDeleted(),
      selection: {
        select: (elementsOrIds, opts) =>
          this.batch(() => this.selection.select(elementsOrIds, opts)),
        add: (elementsOrIds, opts) => this.batch(() => this.selection.add(elementsOrIds, opts)),
        remove: (elementsOrIds, opts) =>
          this.batch(() => this.selection.remove(elementsOrIds, opts)),
        clear: (opts) => this.batch(() => this.selection.clear(opts)),
      },
      getName: () => getName(this),
      setViewport: (opts) => this.batch(() => this.viewport.setViewport(opts)),
      getViewportOffsets: (opts) => this.viewport.getOffsets(opts),
      setElementRenderOverrides: (overrides) => this.setElementRenderOverrides(overrides),
      registerAction: (action) => this.actionManager.registerAction(action),
      setToast: (toast) => this.batch(() => this.setState({ toast })),
      setCursor: (cursor) => this.cursor.set(cursor),
      resetCursor: () => this.cursor.reset(),
      toggleSidebar: (opts) => this.batch(() => this.toggleSidebar(opts)),
      getEditorInterface: () => this.editorInterface,
      updateFrameRendering: (opts) => this.batch(() => this.updateFrameRendering(opts)),
      onIncrement: (listener) => this.store.onStoreIncrementEmitter.on(listener),
      onPointerDown: (listener) => this.pointerDownEmitter.on(listener),
      onPointerUp: (listener) => this.pointerUpEmitter.on(listener),
      onStateChange: this.appStateObserver.onStateChange,
      onEvent: this.lifecycleEvents.on.bind(this.lifecycleEvents),
    };

    // A host's ref can hand over its container before the container is in the
    // page, where it measures as nothing: the initial scene's viewport and
    // `editor:initialize` wait until it is there, as Excalidraw's wait for
    // `componentDidMount`. The scene itself loads now, so the API handed over
    // with the ref reads it and the first frame draws it.
    this.batch(() => this.loadScene(options.initialData ?? null));
    if (container.isConnected) this.start();
    this.cursor.reset();
    this.renderTask.port1.addEventListener("message", this.onRenderTask);
    this.renderTask.port1.start();
    this.listen();

    this.resize =
      "ResizeObserver" in this.ownerWindow
        ? new this.ownerWindow.ResizeObserver(() => this.batch(() => this.refresh()))
        : null;
    this.resize?.observe(container);
    if (!this.started) queueMicrotask(() => this.refresh());
    this.lifecycleEvents.emit("editor:mount", { excalidrawAPI: this.api, container });
  }

  // ---------------------------------------------------------------------------
  // state

  public get container(): HTMLElement {
    return this.options.container;
  }

  public get canvas(): HTMLCanvasElement {
    return this.options.canvas;
  }

  public get interactiveCanvas(): HTMLCanvasElement {
    return this.options.interactiveCanvas;
  }

  public get state(): AppState {
    return this._state;
  }

  /** `@excalidraw/element` takes the editor as Excalidraw's `App`, of which it reads a few members. */
  public get elementApp(): ElementApp {
    return this;
  }

  /**
   * Merges into the state at once. What follows a change runs when the
   * current input event is handled, or right away outside of one; `callback`
   * runs after it.
   */
  public setState(update: StateUpdate, callback?: () => void): void {
    const next = typeof update === "function" ? update(this._state) : update;
    if (next) {
      if (!this.loadingScene && next.theme !== undefined) {
        this.themeUpdated = true;
      }
      this._state = { ...this._state, ...next };
      this.stateDirty = true;
    }
    if (callback) this.afterCommit.push(callback);
    this.requestCommit();
  }

  /** Runs `fn` as one change: what follows it runs once, at the end. */
  public batch<T>(fn: () => T): T {
    this.batchDepth++;
    try {
      return fn();
    } finally {
      this.batchDepth--;
      if (this.batchDepth === 0) this.commit();
    }
  }

  /** Subscribes to every change, with Excalidraw's `onChange` arguments. */
  public onChange(listener: DiagramChangeListener): () => void {
    return this.changeEmitter.on(listener);
  }

  /** Subscribes to what the live region should say: tool and selection changes, and actions. */
  /**
   * Subscribes to what the live region says: the English, and the message to
   * translate it from (`LocalizedMessage`, its replacements messages too).
   */
  public onAnnounce(listener: (message: string, localized: LocalizedMessage) => void): () => void {
    return this.announceEmitter.on(listener);
  }

  /**
   * Subscribes to requests to edit text: a double-click, Enter on text or a
   * shape, the text tool. The host answers with a textarea given to
   * `request.attach`; without a subscriber, text is not edited.
   */
  public onTextEditRequest(listener: (request: TextEditRequest) => void): () => void {
    return this.textEditEmitter.on(listener);
  }

  /**
   * Subscribes to the frames' names, the list the host renders: called when
   * a frame comes or goes, is renamed, or its name is edited, and not as the
   * viewport moves, which the editor follows by placing the attached
   * elements itself.
   */
  public onFrameNamesChange(listener: (frames: readonly FrameName[]) => void): () => void {
    listener(this.frameNames);
    return this.frameNamesEmitter.on(listener);
  }

  /**
   * Subscribes to the embeds to show, the list the host renders an iframe
   * for: called when an embed comes into view the first time or goes, when
   * its link or what it shows changes, and as it is hovered or activated;
   * not as the viewport or the element moves, which the editor follows by
   * placing the attached elements itself.
   */
  public onEmbedsChange(listener: (embeds: readonly Embed[]) => void): () => void {
    return this.embeds.onChange(listener);
  }

  /**
   * Gives the editor an embed's elements to place over it each frame: the
   * container at the zoom, rotated and clipped by its frame, taking the
   * pointer only while the embed is active.
   */
  public attachEmbed(id: string, parts: EmbedParts): () => void {
    return this.embeds.attach(id, parts);
  }

  /**
   * Gives the editor a frame name's element to place over its frame each
   * frame. A press on it is the canvas', a double-click edits the name.
   */
  public attachFrameName(frameId: string, element: HTMLElement): () => void {
    this.frameNameElements.set(frameId, element);
    const onPointerDown = (event: PointerEvent) => {
      if (this.state.editingFrame === frameId) return;
      this.batch(() => this.handleCanvasPointerDown(event));
    };
    const onDoubleClick = () => this.batch(() => this.setState({ editingFrame: frameId }));
    function onContextMenu(event: Event) {
      return event.preventDefault();
    }
    element.addEventListener("pointerdown", onPointerDown);
    element.addEventListener("dblclick", onDoubleClick);
    element.addEventListener("contextmenu", onContextMenu);
    this.scheduleRender();
    return () => {
      element.removeEventListener("pointerdown", onPointerDown);
      element.removeEventListener("dblclick", onDoubleClick);
      element.removeEventListener("contextmenu", onContextMenu);
      if (this.frameNameElements.get(frameId) === element) {
        this.frameNameElements.delete(frameId);
        this.frameNameBounds.delete(frameId);
      }
    };
  }

  /** Renames a frame as its name is typed; the edit ends with `endFrameNameEdit`. */
  public renameFrame(frameId: string, name: string): void {
    this.batch(() => {
      const frame = this.scene.getNonDeletedElement(frameId);
      if (frame && isFrameLikeElement(frame)) {
        this.scene.mutateElement(frame, { name });
      }
    });
  }

  /** Ends editing a frame's name, trimmed, or the default title when empty. */
  public endFrameNameEdit(): void {
    this.batch(() => {
      const frameId = this.state.editingFrame;
      const frame = frameId ? this.scene.getNonDeletedElement(frameId) : null;
      this.resetEditingFrame(frame && isFrameLikeElement(frame) ? frame : null);
    });
  }

  private resetEditingFrame(frame: ExcalidrawFrameLikeElement | null): void {
    if (frame) {
      this.scene.mutateElement(frame, { name: frame.name?.trim() || null });
    }
    this.setState({ editingFrame: null });
  }

  /**
   * Where a frame's name is, in scene coordinates, from its element's size:
   * a press there is on the frame.
   */
  public getFrameNameBound(element: ExcalidrawElement): FrameNameBounds | null {
    if (!isFrameLikeElement(element)) {
      return null;
    }
    let bounds = this.frameNameBounds.get(element.id);
    if (
      !bounds ||
      bounds.zoom !== this.state.zoom.value ||
      bounds.versionNonce !== element.versionNonce
    ) {
      const nameElement = this.frameNameElements.get(element.id);
      if (!nameElement || nameElement.style.display === "none") {
        return null;
      }
      const box = nameElement.getBoundingClientRect();
      const zoom = this.state.zoom.value;
      bounds = {
        x: element.x,
        y: element.y - (box.height + FRAME_STYLE.nameOffsetY) / zoom,
        width: box.width / zoom,
        height: box.height / zoom,
        zoom,
        versionNonce: element.versionNonce,
      };
      this.frameNameBounds.set(element.id, bounds);
    }
    return bounds;
  }

  private updateFrameNames(): void {
    const { frameRendering, editingFrame } = this.state;
    if (!frameRendering.enabled || !frameRendering.name) {
      if (editingFrame) {
        this._state = { ...this._state, editingFrame: null };
        this.committedState = this._state;
      }
    }
    const frames =
      frameRendering.enabled && frameRendering.name
        ? this.scene.getNonDeletedFramesLikes().map((frame) => ({
            id: frame.id,
            title: getFrameLikeTitle(frame),
            editing: frame.id === this.state.editingFrame,
          }))
        : [];
    const key = frames
      .map((frame) => `${frame.id}\u0000${frame.title}\u0000${frame.editing}`)
      .join("\u0001");
    if (key !== this.frameNamesKey) {
      this.frameNamesKey = key;
      this.frameNames = frames;
      this.frameNamesEmitter.trigger(frames);
    }
  }

  /** Places each attached frame name above its frame, hidden when its frame is out of view. */
  private placeFrameNames(): void {
    if (this.frameNameElements.size === 0) return;
    const { state } = this;
    const isDarkTheme = state.theme === THEME.DARK;
    const elementsMap = this.scene.getNonDeletedElementsMap();
    for (const [frameId, nameElement] of this.frameNameElements) {
      const frame = elementsMap.get(frameId);
      if (
        !frame ||
        !isFrameLikeElement(frame) ||
        !isElementInViewport(frame, state.width, state.height, state, elementsMap)
      ) {
        if (frame && isFrameLikeElement(frame) && state.editingFrame === frameId) {
          this.batch(() => this.resetEditingFrame(frame));
        }
        nameElement.style.display = "none";
        continue;
      }
      const { x: x1, y: y1 } = sceneCoordsToViewportCoords(
        { sceneX: frame.x, sceneY: frame.y },
        state,
      );
      const style = nameElement.style;
      style.display = "";
      style.position = "absolute";
      // from the bottom, so that the name's height need not be measured
      style.bottom = `${state.height + FRAME_STYLE.nameOffsetY - y1 + state.offsetTop}px`;
      style.left = `${x1 - state.offsetLeft}px`;
      style.fontSize = `${FRAME_STYLE.nameFontSize}px`;
      style.lineHeight = String(FRAME_STYLE.nameLineHeight);
      style.color = isDarkTheme ? FRAME_STYLE.nameColorDarkTheme : FRAME_STYLE.nameColorLightTheme;
      style.maxWidth = `${frame.width * state.zoom.value}px`;
      style.overflow = state.editingFrame === frameId ? "visible" : "hidden";
      style.pointerEvents = state.viewModeEnabled ? "none" : "auto";
    }
  }

  /** Subscribes to the end of a text edit, when the host removes its textarea. */
  public onTextEditEnd(listener: () => void): () => void {
    return this.textEditEndEmitter.on(listener);
  }

  public hasTextEditor(): boolean {
    return this.textEditEmitter.subscribers.length > 0;
  }

  public emitTextEditRequest(request: TextEditRequest): void {
    this.textEditEmitter.trigger(request);
  }

  public emitTextEditEnd(): void {
    this.textEditEndEmitter.trigger();
  }

  public get isDestroyed(): boolean {
    return this.destroyed;
  }

  /** The elements in the viewport, as the canvas draws them. */
  public get visibleElements(): readonly NonDeletedExcalidrawElement[] {
    const { state } = this;
    return this.sceneCanvas.renderer.getRenderableElements({
      zoom: state.zoom,
      offsetLeft: state.offsetLeft,
      offsetTop: state.offsetTop,
      scrollX: state.scrollX,
      scrollY: state.scrollY,
      height: state.height,
      width: state.width,
      editingTextElement: state.editingTextElement,
      newElement: state.newElement,
      selectedElements: this.scene.getSelectedElements(state),
      selectedElementsAreBeingDragged: state.selectedElementsAreBeingDragged,
      frameToHighlight: state.frameToHighlight,
    }).visibleElements;
  }

  /** The scene's fonts, which load the faces text needs and measure it again. */
  public get fonts() {
    return this.sceneCanvas.fonts;
  }

  /** Runs `callback` once what is under way has been committed. */
  public afterNextCommit(callback: () => void): void {
    this.afterCommit.push(callback);
    this.requestCommit();
  }

  /** The pointers down on the canvas. */
  public get pointerCount(): number {
    return this.gesture.pointers.size;
  }

  public isSpaceHeld(): boolean {
    return this.spaceHeld;
  }

  /** Whether the viewport is being navigated: space held, a drag-pan, a scrollbar, the hand tool. */
  public isNavigating(): boolean {
    return (
      this.spaceHeld ||
      this.panTeardown !== null ||
      this.isDraggingScrollBar ||
      isHandToolActive(this.state)
    );
  }

  public getFiles(): BinaryFiles {
    return this.files;
  }

  /** Where the pointer last was over the editor, in client coordinates; what is pasted goes there. */
  public get lastViewportPosition(): Coords {
    return this.lastPosition;
  }

  /**
   * Pasted elements, or a library's, at a client point (the pointer, or the
   * middle of the view): duplicated with new ids, placed on the grid and in
   * the frame there, selected, and undoable as one.
   */
  public addElementsFromPasteOrLibrary(opts: PasteOrLibraryOptions): void {
    const elements = restoreElements(opts.elements, null, { deleteInvisibleElements: true });
    const clientX =
      typeof opts.position === "object"
        ? opts.position.clientX
        : opts.position === "cursor"
          ? this.lastPosition.x
          : this.state.width / 2 + this.state.offsetLeft;
    const clientY =
      typeof opts.position === "object"
        ? opts.position.clientY
        : opts.position === "cursor"
          ? this.lastPosition.y
          : this.state.height / 2 + this.state.offsetTop;
    const { x, y } = viewportCoordsToSceneCoords({ clientX, clientY }, this.state);

    const [minX, minY, maxX, maxY] = getCommonBounds(elements);
    const [gridX, gridY] = getGridPoint(
      x - Math.abs(maxX - minX) / 2,
      y - Math.abs(maxY - minY) / 2,
      this.getEffectiveGridSize(),
    );
    const duplication = duplicateElements({
      type: "everything",
      elements: elements.map((element) =>
        newElementWith(element, { x: element.x + gridX - minX, y: element.y + gridY - minY }),
      ),
      randomizeSeed: !opts.retainSeed,
      preserveFrameChildrenOrder: opts.preserveFrameChildrenOrder,
    });
    let duplicatedElements: NonDeletedExcalidrawElement[] = duplication.duplicatedElements;
    const prevElements = this.scene.getElementsIncludingDeleted();
    let nextElements: ExcalidrawElement[] = [...prevElements, ...duplicatedElements];
    syncMovedIndices(nextElements, arrayToMap(duplicatedElements));
    // before `onDuplicate`, so the host sees the duplicates as they land
    const topLayerFrame = this.getTopLayerFrameAtSceneCoords({ x, y });
    if (topLayerFrame) {
      nextElements = addElementsToFrame(
        nextElements,
        filterElementsEligibleAsFrameChildren(duplication.duplicatedElements, topLayerFrame),
        topLayerFrame,
      );
    }
    if (this.host.onDuplicate) {
      ({ elements: nextElements, duplicatedElements } = runOnDuplicate(
        this,
        duplication,
        nextElements,
        prevElements,
      ));
      // the host vetoed it
      if (duplicatedElements.length === 0) {
        return;
      }
      syncMovedIndices(nextElements, arrayToMap(duplicatedElements));
    }
    this.scene.replaceAllElements(nextElements);

    for (const pasted of duplicatedElements) {
      if (isTextElement(pasted) && isBoundToContainer(pasted)) {
        redrawTextBoundingBox(
          pasted,
          getContainerElement(pasted, this.scene.getElementsMapIncludingDeleted()),
          this.scene,
          this.renderEnvironment,
        );
      }
    }
    if (opts.files) {
      this.addMissingFiles(opts.files);
    }
    this.store.scheduleCapture();
    this.setState(
      {
        // a docked sidebar stays open as its items are placed
        openSidebar:
          this.state.openSidebar &&
          this.state.defaultSidebarDockedPreference &&
          this.canFitSidebar()
            ? this.state.openSidebar
            : null,
        ...getSelectionStateForElements(
          excludeElementsInFramesFromSelection(duplicatedElements),
          this.scene.getNonDeletedElements(),
          this.state,
        ),
      },
      () => {
        if (opts.files) {
          void this.addNewImagesToImageCache();
        }
      },
    );
    this.setActiveTool({ type: this.state.preferredSelectionTool.type }, { keepSelection: true });
  }

  /**
   * A drop: a scene file (replacing the scene, or added at the drop with
   * Shift), images, a library's items, or a PNG or SVG carrying a scene.
   */
  public async handleDrop(event: DragEvent): Promise<void> {
    if (this.state.viewModeEnabled) {
      return;
    }
    const { shiftKey, clientX, clientY } = event;
    const insertPosition = shiftKey ? { clientX, clientY } : undefined;
    const { x: sceneX, y: sceneY } = viewportCoordsToSceneCoords(event, this.state);
    const dataTransferList = await parseDataTransferEvent(event);
    const fileItems = dataTransferList.getFiles();

    const [onlyFile] = fileItems;
    if (fileItems.length === 1 && onlyFile) {
      const { file, fileHandle } = onlyFile;
      if (file.type === MIME_TYPES.png || file.type === MIME_TYPES.svg) {
        let dropped: Awaited<ReturnType<typeof loadFromBlob>> | undefined;
        try {
          dropped = await loadFromBlob(
            file,
            this.state,
            this.scene.getElementsIncludingDeleted(),
            fileHandle,
          );
        } catch (error) {
          // an image without a scene is inserted as an image
          if (!(error instanceof Error) || error.name !== "EncodingError") {
            if (!(error instanceof ImageSceneDataError)) {
              this.batch(() =>
                this.setState({ errorMessage: { key: "alerts.couldNotLoadInvalidFile" } }),
              );
              return;
            }
          }
        }
        if (dropped) {
          const scene = dropped;
          this.batch(() => {
            if (insertPosition) {
              this.addElementsFromPasteOrLibrary({
                elements: scene.elements,
                files: scene.files,
                position: insertPosition,
                retainSeed: true,
                preserveFrameChildrenOrder: true,
              });
              return;
            }
            this.replaceSceneFromFile(scene);
          });
          return;
        }
      }
    }

    const imageFiles = fileItems
      .map((item) => item.file)
      .filter((file) => isSupportedImageFile(file));
    if (imageFiles.length > 0) {
      await this.images.insertImages(imageFiles, sceneX, sceneY);
      return;
    }

    const libraryIds = dataTransferList.getData(MIME_TYPES.excalidrawlibIds);
    const libraryData = dataTransferList.getData(MIME_TYPES.excalidrawlib);
    if (libraryIds || libraryData) {
      try {
        const dropped = libraryIds
          ? await this.getLibraryItemsById(libraryIds)
          : parseLibraryJSON(libraryData ?? "");
        const libraryItems = dropped.map((item) => ({
          ...item,
          elements: duplicateElements({
            type: "everything",
            elements: item.elements,
            randomizeSeed: true,
            preserveFrameChildrenOrder: true,
          }).duplicatedElements,
        }));
        if (libraryItems.length) {
          this.batch(() =>
            this.addElementsFromPasteOrLibrary({
              elements: distributeLibraryItemsOnSquareGrid(libraryItems),
              position: event,
              files: null,
            }),
          );
        }
      } catch (error) {
        this.batch(() =>
          this.setState({
            errorMessage: errorMessageOf(error, { key: "errors.importLibraryError" }),
          }),
        );
      }
      return;
    }

    if (onlyFile) {
      await this.loadFileToCanvas(onlyFile.file, onlyFile.fileHandle, insertPosition);
    }

    // a dropped link the embeds allow becomes one
    const text = dataTransferList.getData(MIME_TYPES.text);
    if (text && isEmbeddableLink(text, this.host.validateEmbeddable)) {
      this.batch(() => {
        const embeddable = this.embeds.insertEmbeddableElement({
          sceneX,
          sceneY,
          link: normalizeLink(text),
        });
        if (embeddable) {
          this.store.scheduleCapture();
          this.setState({ selectedElementIds: { [embeddable.id]: true } });
        }
      });
    }
  }

  /** The library's items a drag out of the sidebar carries, by their ids. */
  private async getLibraryItemsById(data: string): Promise<LibraryItems> {
    const { itemIds } = JSON.parse(data) as ExcalidrawLibraryIds;
    const items = await this.library.getLatestLibrary();
    return items.filter((item) => itemIds.includes(item.id));
  }

  /**
   * Library items placed in the middle of the view, each a copy of its own:
   * a click in the sidebar or the command palette.
   */
  public insertLibraryItems(items: LibraryItems): void {
    const copies = items.map((item) => ({
      ...item,
      elements: duplicateElements({
        type: "everything",
        elements: item.elements,
        randomizeSeed: true,
        preserveFrameChildrenOrder: true,
      }).duplicatedElements,
    }));
    this.addElementsFromPasteOrLibrary({
      elements: distributeLibraryItemsOnSquareGrid(copies),
      position: "center",
      files: null,
    });
  }

  /** Whether the sidebar fits beside the canvas, and can be docked. */
  public canFitSidebar(): boolean {
    return (
      this.state.width >=
      (this.host.UIOptions.dockedSidebarBreakpoint ?? MQ_RIGHT_SIDEBAR_MIN_WIDTH)
    );
  }

  /** A dropped scene or library file: the scene replaced (or added to at the drop with Shift). */
  private async loadFileToCanvas(
    file: File,
    fileHandle: FileSystemFileHandle | null,
    insertPosition?: ClientPoint,
  ): Promise<void> {
    const elements = this.scene.getElementsIncludingDeleted();
    let loaded: Awaited<ReturnType<typeof loadSceneOrLibraryFromBlob>> | undefined;
    try {
      loaded = await loadSceneOrLibraryFromBlob(
        await normalizeFile(file),
        this.state,
        elements,
        fileHandle,
      );
    } catch (error) {
      this.batch(() =>
        this.setState({
          isLoading: false,
          errorMessage:
            error instanceof ImageSceneDataError
              ? { key: "alerts.cannotRestoreFromImage" }
              : { key: "alerts.couldNotLoadInvalidFile" },
        }),
      );
      return;
    }
    if (loaded?.type === MIME_TYPES.excalidrawlib) {
      await this.library
        .updateLibrary({ libraryItems: file, merge: true, openLibraryMenu: true })
        .catch((error: unknown) => {
          console.error(error);
          this.batch(() => this.setState({ errorMessage: { key: "errors.importLibraryError" } }));
        });
      return;
    }
    if (!loaded || loaded.type !== MIME_TYPES.excalidraw) {
      return;
    }
    const scene = loaded.data;
    this.batch(() => {
      if (insertPosition) {
        this.addElementsFromPasteOrLibrary({
          elements: scene.elements,
          files: scene.files,
          position: insertPosition,
          retainSeed: true,
          preserveFrameChildrenOrder: true,
        });
        return;
      }
      this.replaceSceneFromFile(scene);
    });
  }

  /** The scene replaced by a dropped one, undoable. */
  private replaceSceneFromFile(scene: ReturnType<typeof restore>): void {
    const elements = this.scene.getElementsIncludingDeleted();
    // the old elements' indices are kept, for undo not to duplicate them
    syncInvalidIndices(elements.concat(scene.elements));
    this.store.scheduleMicroAction({
      action: CaptureUpdateAction.NEVER,
      elements,
      appState: undefined,
    });
    this.syncActionResult({
      elements: scene.elements,
      appState: { ...scene.appState, isLoading: false },
      files: scene.files,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    void this.addNewImagesToImageCache();
  }

  /** The decoded images of the scene's files, by file id. */
  public get imageCache() {
    return this.sceneCanvas.imageCache;
  }

  /** Excalidraw's `addFiles`: the files the scene lacks, their images decoded and redrawn. */
  public addFiles(files: readonly BinaryFileData[]): void {
    const { addedFiles } = this.addMissingFiles(files);
    for (const element of this.scene.getNonDeletedElements()) {
      if (isInitializedImageElement(element) && addedFiles[element.fileId]) {
        this.imageCache.delete(element.fileId);
        ShapeCache.delete(element);
      }
    }
    this.scene.triggerUpdate();
    void this.addNewImagesToImageCache();
  }

  /**
   * Adds the files the scene does not have yet (all of them with `replace`),
   * an SVG's normalized; returns the ones added.
   */
  public addMissingFiles(
    files: BinaryFiles | readonly BinaryFileData[],
    replace = false,
  ): AddedFiles {
    const nextFiles: BinaryFiles = replace ? {} : { ...this.files };
    const addedFiles: BinaryFiles = {};
    const list: readonly BinaryFileData[] = Array.isArray(files)
      ? (files as readonly BinaryFileData[])
      : Object.values(files as BinaryFiles);
    for (const fileData of list) {
      if (nextFiles[fileData.id]) {
        continue;
      }
      addedFiles[fileData.id] = fileData;
      nextFiles[fileData.id] = fileData;
      if (fileData.mimeType === MIME_TYPES.svg) {
        try {
          const restoredDataURL = getDataURL_sync(
            normalizeSVG(dataURLToString(fileData.dataURL)),
            MIME_TYPES.svg,
          );
          if (fileData.dataURL !== restoredDataURL) {
            // a new version, for persistence to update its copy
            fileData.version = (fileData.version ?? 1) + 1;
            fileData.dataURL = restoredDataURL;
          }
        } catch (error) {
          console.error(error);
        }
      }
    }
    this.files = nextFiles;
    this.sceneDirty = true;
    this.requestCommit();
    return { addedFiles };
  }

  /**
   * Decodes the file's image into the cache and returns it; an image that
   * does not decode marks the elements showing it as errored.
   */
  public async loadImage(fileId: FileId): Promise<HTMLImageElement | null> {
    const cached = this.imageCache.get(fileId);
    if (!cached) {
      const { erroredFiles } = await this.sceneCanvas.loadImages([fileId], this.files);
      if (erroredFiles.size) {
        this.markErroredImages(erroredFiles);
        return null;
      }
    }
    return (await this.imageCache.get(fileId)?.image) ?? null;
  }

  /** Decodes the images the scene shows that are not cached yet. */
  public async addNewImagesToImageCache(): Promise<void> {
    const fileIds = this.scene
      .getNonDeletedElements()
      .filter(isInitializedImageElement)
      .map((element) => element.fileId)
      .filter((fileId) => !this.imageCache.has(fileId) && this.files[fileId]);
    if (fileIds.length === 0) return;
    const { erroredFiles } = await this.sceneCanvas.loadImages(fileIds, this.files);
    if (erroredFiles.size) {
      this.markErroredImages(erroredFiles);
    }
  }

  private markErroredImages(erroredFiles: ReadonlyMap<FileId, true>): void {
    if (this.destroyed) return;
    this.batch(() => {
      this.store.scheduleAction(CaptureUpdateAction.NEVER);
      this.scene.replaceAllElements(
        this.scene
          .getElementsIncludingDeleted()
          .map((element) =>
            isInitializedImageElement(element) && erroredFiles.has(element.fileId)
              ? newElementWith(element, { status: "error" })
              : element,
          ),
      );
    });
  }

  public getEffectiveGridSize = (): NullableGridSize =>
    (this.state.gridModeEnabled ? this.state.gridSize : null) as NullableGridSize;

  /**
   * Whether the tool lock holds or the host forces the tool: it stays after
   * use and what it draws is not selected. Forcing leaves the user's lock
   * preference (`activeTool.locked`) as it is.
   */
  public isToolLocked(): boolean {
    return this.state.activeTool.locked || this.host.activeTool !== undefined;
  }

  /** Whether the user's input reaches the editor: not with `interaction` `false` or a config. */
  public isInteractionEnabled(host: Pick<EditorHost, "interaction"> = this.host): boolean {
    return host.interaction !== false && typeof host.interaction !== "object";
  }

  /** Whether element links show their icon and open: interactive, or `enabled.links`. */
  public isLinksEnabled(host: Pick<EditorHost, "interaction"> = this.host): boolean {
    const { interaction } = host;
    if (typeof interaction === "object") {
      return (
        interaction.enabled?.links === true || interaction.enabled?.interactiveContent === true
      );
    }
    return interaction !== false;
  }

  /** Whether panning and zooming reach the editor: interactive, or `enabled.navigation`. */
  public isNavigationEnabled(host: Pick<EditorHost, "interaction"> = this.host): boolean {
    const { interaction } = host;
    if (typeof interaction === "object") {
      return interaction.enabled?.navigation === true;
    }
    return interaction !== false;
  }

  /** Whether embeds activate: interactive, or `enabled.embeds`. */
  public isEmbedsEnabled(host: Pick<EditorHost, "interaction"> = this.host): boolean {
    const { interaction } = host;
    if (typeof interaction === "object") {
      return (
        interaction.enabled?.embeds === true || interaction.enabled?.interactiveContent === true
      );
    }
    return interaction !== false;
  }

  /** Whether the browser's own zoom stays over a non-interactive editor. */
  public isBrowserZoomEnabled(host: Pick<EditorHost, "interaction"> = this.host): boolean {
    const { interaction } = host;
    return typeof interaction === "object" && interaction.enabled?.browserZoom === true;
  }

  /**
   * Whether a tool can be activated and driven by the user: not turned off
   * in `UIOptions.tools`, and while not interactive, kept by `enabled.tools`.
   */
  public isToolSupported(
    tool: ToolType | "custom",
    host: Pick<EditorHost, "interaction" | "UIOptions"> = this.host,
  ): boolean {
    if (tool === "image" && !host.UIOptions.tools.image) {
      return false;
    }
    if (this.isInteractionEnabled(host)) {
      return true;
    }
    const tools =
      typeof host.interaction === "object" ? host.interaction.enabled?.tools : undefined;
    if (tool === "laser") {
      return tools?.laser === true;
    }
    if (tool === "custom") {
      return tools?.custom === true;
    }
    return false;
  }

  /**
   * Whether the active tool takes the primary pointer rather than view
   * mode's drag-to-pan: the laser and custom tools, and while not
   * interactive, a tool `enabled.tools` keeps.
   */
  public isActiveToolPointerCapturing(): boolean {
    if (!this.isInteractionEnabled()) {
      return this.isToolSupported(this.state.activeTool.type);
    }
    return this.state.activeTool.type === "laser" || this.state.activeTool.type === "custom";
  }

  /** Whether the default UI renders: not with `ui` `false` or `{ enabled }`. */
  public isDefaultUIEnabled(host: Pick<EditorHost, "ui"> = this.host): boolean {
    return isDefaultUIEnabled(host.ui);
  }

  /** Whether a default UI control renders under `ui`. */
  public isUIControlEnabled(control: UIControl, host: Pick<EditorHost, "ui"> = this.host): boolean {
    return isUIControlEnabled(control, host.ui);
  }

  /** The tool the host forces, as the state holds it, when it can be activated. */
  private forcedActiveTool(state: Pick<AppState, "activeTool">): AppState["activeTool"] | null {
    const forced = this.host.activeTool;
    if (!forced) {
      return null;
    }
    if ((forced.type as string) === "image") {
      console.warn(`"image" tool cannot be forced via "props.activeTool"`);
      return null;
    }
    if (!this.isToolSupported(forced.type)) {
      console.warn(
        `"${forced.type}" tool ("props.activeTool") cannot be activated — disabled via "UIOptions.tools", or not enabled while non-interactive (see "interaction.enabled.tools")`,
      );
      return null;
    }
    return updateActiveTool(state, forced);
  }

  private static isSameTool(
    a: ToolIdentity | null | undefined,
    b: ToolIdentity | null | undefined,
  ): boolean {
    return (
      a?.type === b?.type &&
      (a?.type === "custom" ? (a.customType ?? null) : null) ===
        (b?.type === "custom" ? (b.customType ?? null) : null)
    );
  }

  /** Excalidraw's `applyDeltas`: the deltas squashed and applied to copies of the scene and state. */
  public applyDeltas(
    deltas: StoreDelta[],
    options?: ApplyToOptions,
  ): [SceneElementsMap, AppState, boolean] {
    const aggregated = StoreDelta.squash(...deltas);
    const nextAppState = { ...this.state };
    const nextElements = new Map(this.scene.getElementsMapIncludingDeleted()) as SceneElementsMap;
    return StoreDelta.applyTo(aggregated, nextElements, nextAppState, {
      ...options,
      renderEnvironment: options?.renderEnvironment ?? this.renderEnvironment,
    }) as [SceneElementsMap, AppState, boolean];
  }

  /** Excalidraw's `mutateElement`, through the scene. */
  public mutateElement<TElement extends ExcalidrawElement>(
    element: TElement,
    updates: ElementUpdate<TElement>,
    informMutation = true,
  ): TElement {
    return this.scene.mutateElement(element, updates, { informMutation, isDragging: false });
  }

  /** The host's transient overrides, drawn until replaced; see the API's `setElementRenderOverrides`. */
  public setElementRenderOverrides(overrides: ElementRenderOverrides | null): void {
    if (this.destroyed) {
      return;
    }
    const next = copyElementRenderOverrides(overrides);
    // clearing what is clear already is the one no-op worth skipping
    if (next.size === 0 && this.elementRenderOverrides.size === 0) {
      return;
    }
    this.elementRenderOverrides = next;
    this.elementRenderOffsets = getElementRenderOffsets(next, this.elementRenderOffsets);
    this.embeds.update();
    this.placeFrameNames();
    this.scheduleRender(true);
  }

  /** The overrides the static layer draws with. */
  public get renderOverrides(): RenderOverrideState {
    return { overrides: this.elementRenderOverrides, offsets: this.elementRenderOffsets };
  }

  /** Excalidraw's `toggleSidebar`; whether the sidebar is open after. */
  public toggleSidebar({ name, tab, force }: ToggleSidebarOptions): boolean {
    const nextName =
      force === undefined
        ? this.state.openSidebar?.name === name && this.state.openSidebar?.tab === tab
          ? null
          : name
        : force
          ? name
          : null;
    const next: AppState["openSidebar"] = nextName ? { name: nextName } : null;
    if (next && tab) {
      next.tab = tab;
    }
    this.setState({ openSidebar: next });
    return !!nextName;
  }

  /** Excalidraw's `updateFrameRendering`: which parts of frames draw. */
  public updateFrameRendering(
    opts:
      | Partial<AppState["frameRendering"]>
      | ((prevState: AppState["frameRendering"]) => Partial<AppState["frameRendering"]>),
  ): void {
    this.setState((prevState) => {
      const next = typeof opts === "function" ? opts(prevState.frameRendering) : opts;
      return {
        frameRendering: {
          enabled: next?.enabled ?? prevState.frameRendering.enabled,
          clip: next?.clip ?? prevState.frameRendering.clip,
          name: next?.name ?? prevState.frameRendering.name,
          outline: next?.outline ?? prevState.frameRendering.outline,
        },
      };
    });
  }

  public focusContainer = (): void => {
    this.options.container.focus({ preventScroll: true });
  };

  private requestCommit(): void {
    if (this.batchDepth > 0 || this.committing) return;
    if (this.commitScheduled) return;
    this.commitScheduled = true;
    queueMicrotask(() => {
      this.commitScheduled = false;
      if (this.batchDepth === 0) this.commit();
    });
  }

  private onSceneUpdate(): void {
    this.sceneDirty = true;
    this.scheduleRender();
    this.requestCommit();
  }

  /** What Excalidraw runs in `componentDidUpdate`: the store's commit, `onChange`, the announcements. */
  private commit(): void {
    if (this.committing || this.destroyed) return;
    this.committing = true;
    try {
      for (let round = 0; round < 16 && (this.stateDirty || this.sceneDirty); round++) {
        const prevState = this.committedState;
        this.stateDirty = false;
        this.sceneDirty = false;
        this.committedState = this._state;
        this.didUpdate(prevState);
      }
    } finally {
      this.committing = false;
    }
    const callbacks = this.afterCommit;
    this.afterCommit = [];
    if (callbacks.length > 0) {
      this.batch(() => {
        for (const callback of callbacks) callback();
      });
    }
  }

  private didUpdate(prevState: AppState): void {
    // before the state listeners below hear of it
    if (!this.initialized && !this.state.isLoading && this.started) {
      this.initialized = true;
      this.lifecycleEvents.emit("editor:initialize", this.api);
    }
    // a flow that reset the tool (a finalize, a scene load) gives the forced one back
    const forced = this.host.activeTool;
    if (
      forced &&
      prevState.activeTool !== this.state.activeTool &&
      !DiagramEditor.isSameTool(forced, this.state.activeTool) &&
      (forced.type as string) !== "image" &&
      this.isToolSupported(forced.type)
    ) {
      this.setActiveTool(forced);
    }

    // the line editor ends once its line is no longer selected
    if (
      this.state.selectedLinearElement?.isEditing &&
      !this.state.selectedElementIds[this.state.selectedLinearElement.elementId]
    ) {
      this.actionManager.executeAction(actionFinalize);
    }

    // only elements in the scene are selected
    const staleSelectedElementIds = Object.keys(this.state.selectedElementIds).filter((id) => {
      const element = this.scene.getElement(id);
      return !element || element.isDeleted;
    });
    if (staleSelectedElementIds.length > 0) {
      const nextSelectedElementIds = { ...this.state.selectedElementIds };
      for (const id of staleSelectedElementIds) delete nextSelectedElementIds[id];
      this._state = {
        ...this._state,
        selectedElementIds: makeNextSelectedElementIds(nextSelectedElementIds, this._state),
      };
      this.committedState = this._state;
    }

    // neither the text tool's hover nor a pending centre click outlives the tool
    if (prevState.activeTool.type === "text" && this.state.activeTool.type !== "text") {
      this.textTool.clearHover();
      this.textTool.cancel();
    }
    if (
      prevState.zoom.value !== this.state.zoom.value ||
      prevState.scrollX !== this.state.scrollX ||
      prevState.scrollY !== this.state.scrollY
    ) {
      this.host.onScrollChange?.(this.state.scrollX, this.state.scrollY, this.state.zoom);
      this.scrollChangeEmitter.trigger(this.state.scrollX, this.state.scrollY, this.state.zoom);
      // the scene moved under a still pointer
      this.textTool.refresh();
    }
    if (isEraserActive(prevState) && !isEraserActive(this.state)) {
      this.eraserTrail.endPath();
    }
    if (Object.keys(this.state.selectedElementIds).length && isEraserActive(this.state)) {
      this._state = {
        ...this._state,
        activeTool: updateActiveTool(this._state, { type: "selection" }),
      };
      this.committedState = this._state;
    }
    if (
      (this.state.activeTool.type === "eraser" || this.state.activeTool.type === "laser") &&
      prevState.theme !== this.state.theme
    ) {
      this.cursor.applyForTool();
    }
    if (
      this.state.activeTool.type === "bucketfill" &&
      (prevState.currentItemBackgroundColor !== this.state.currentItemBackgroundColor ||
        prevState.theme !== this.state.theme)
    ) {
      this.cursor.applyForTool();
    }
    if (this.state.viewModeEnabled && !prevState.viewModeEnabled) {
      // nothing is edited in view mode
      queueMicrotask(() => this.text.textWysiwygSubmitHandler?.());
      if (this.state.activeEmbeddable) {
        this._state = { ...this._state, activeEmbeddable: null };
        this.committedState = this._state;
      }
    }

    if (
      this.state.openPopup === "convertElementType" &&
      getConversionTypeFromElements(this.scene.getSelectedElements(this.state)) === null
    ) {
      this._state = { ...this._state, openPopup: null };
      this.committedState = this._state;
    }

    // the button that scrolls back shows once nothing is in view; not while
    // text is edited
    const scrolledOutside =
      !this.state.editingTextElement &&
      this.scene.getNonDeletedElements().length > 0 &&
      this.visibleElements.length === 0;
    if (this.state.scrolledOutside !== scrolledOutside) {
      this._state = { ...this._state, scrolledOutside };
      this.committedState = this._state;
    }

    this.updateFrameNames();
    this.embeds.update();

    this.appStateObserver.flush(prevState);
    this.store.commit(this.scene.getElementsMapIncludingDeleted(), this.state);
    this.changeEmitter.trigger(this.scene.getElementsIncludingDeleted(), this.state, this.files);
    this.announceChanges(prevState);
    this.scheduleRender();
  }

  private announceChanges(prevState: AppState): void {
    const state = this.state;
    if (prevState.activeTool.type !== state.activeTool.type) {
      this.announce(describeTool(state.activeTool.type));
    }
    if (
      prevState.selectedElementIds !== state.selectedElementIds &&
      !isShallowEqual(prevState.selectedElementIds, state.selectedElementIds) &&
      !state.newElement &&
      !state.multiElement
    ) {
      this.announce(describeSelection(this.scene.getSelectedElements(state), state));
    } else if (prevState.editingGroupId !== state.editingGroupId && state.editingGroupId) {
      this.announce(EDITING_GROUP);
    }
  }

  private announce(announcement: Announcement): void {
    this.announceEmitter.trigger(announcement.text, announcement.message);
  }

  // ---------------------------------------------------------------------------
  // scene

  /**
   * Opens a scene as the initial data does, its history starting there: for
   * `initialData` that arrives after the editor mounts.
   */
  public loadInitialData(data: DiagramScene | null): void {
    this.batch(() => {
      this.loadScene(data);
      this.setState({ isLoading: false });
    });
  }

  /** Changes what the host decides, as its props change. */
  public setHost(host: Partial<EditorHost>): void {
    const prevHost = this.host;
    this.host = { ...this.host, ...host };
    this.batch(() => {
      this.handleInteractionChange(prevHost);
      this.handleForcedToolChange(prevHost);
      this.scene.triggerUpdate();
    });
  }

  /**
   * Excalidraw's `handleInteractionStateChange`: a non-interactive editor is
   * in view mode, ends what is under way, and keeps only the tools its config
   * enables; interactive again, it takes the `viewModeEnabled` prop back.
   */
  private handleInteractionChange(prevHost: EditorHost): void {
    const was = this.isInteractionEnabled(prevHost);
    const is = this.isInteractionEnabled();
    if (was !== is) {
      const viewModeEnabled = is ? this.host.viewModeEnabled === true : true;
      if (viewModeEnabled !== this.state.viewModeEnabled) {
        this.setState({ viewModeEnabled });
      }
      if (!is) {
        this.terminateActiveInteraction();
      }
    }
    if (this.isLinksEnabled(prevHost) && !this.isLinksEnabled()) {
      this.hitLinkElement = undefined;
      this.cursor.reset();
    }
    if (this.isEmbedsEnabled(prevHost) && !this.isEmbedsEnabled()) {
      this.setState({ activeEmbeddable: null });
    }
    const toolType = this.state.activeTool.type;
    if (this.isToolSupported(toolType, prevHost) !== this.isToolSupported(toolType)) {
      if (!this.isToolSupported(toolType)) {
        this.laserTrails.endPath();
      }
      this.cursor.reset();
    }
    // a tool the config does not keep (a presenter's laser after handing
    // off) goes, rather than linger in `onChange` and the pointer payloads
    if (!is && !this.isToolSupported(toolType) && toolType !== "selection") {
      this.setState({ activeTool: updateActiveTool(this.state, { type: "selection" }) });
    }
  }

  /** Ends input under way as the editor stops taking it. */
  private terminateActiveInteraction(): void {
    this.maybeCleanupAfterMissingPointerUp(null);
    this.spaceHeld = false;
    this.isDraggingScrollBar = false;
    this.gesture.pointers.clear();
    this.gesture.lastCenter = null;
    this.gesture.initialDistance = null;
    this.gesture.initialScale = null;
    this.ownerWindow.clearTimeout(this.tappedTwiceTimer);
    this.tappedTwiceTimer = 0;
    this.didTapTwice = false;
    this.resetContextMenuTimer();
    this.clipboard.clearPlainPaste();
    if (this.bindModeHandler) {
      clearTimeout(this.bindModeHandler);
      this.bindModeHandler = null;
    }
    this.flowchart.clear();
    this.bucketFill.closeTemporaryEyeDropper();
    if (this.state.editingFrame) {
      const frame = this.scene.getNonDeletedElement(this.state.editingFrame);
      this.resetEditingFrame(frame && isFrameLikeElement(frame) ? frame : null);
    }
    // after the current event, as the text editor's own blur may submit first
    queueMicrotask(() => {
      if (!this.isInteractionEnabled() || this.state.viewModeEnabled) {
        this.text.textWysiwygSubmitHandler?.();
      }
    });
    this.setState({
      contextMenu: null,
      openMenu: null,
      openPopup: null,
      cursorButton: "up",
      activeEmbeddable: null,
      selectedElementsAreBeingDragged: false,
      selectionElement: null,
      resizingElement: null,
      isResizing: false,
      isRotating: false,
      isCropping: false,
      croppingElementId: null,
      suggestedBinding: null,
      frameToHighlight: null,
      elementsToHighlight: null,
      snapLines: [],
      showHyperlinkPopup: false,
      originSnapOffset: null,
    });
    this.selection.clear();
    this.hitLinkElement = undefined;
    this.cursor.reset();
  }

  /**
   * Excalidraw's `handleForcedToolChange`: the forced tool is applied as it
   * changes or once it can be activated.
   */
  private handleForcedToolChange(prevHost: EditorHost): void {
    const forced = this.host.activeTool;
    if (!forced) {
      return;
    }
    const changed = !DiagramEditor.isSameTool(prevHost.activeTool, forced);
    if ((forced.type as string) === "image") {
      if (changed) {
        console.warn(`"image" tool cannot be forced via "props.activeTool"`);
      }
      return;
    }
    if (DiagramEditor.isSameTool(forced, this.state.activeTool)) {
      return;
    }
    if (
      changed ||
      this.isToolSupported(forced.type, prevHost) !== this.isToolSupported(forced.type)
    ) {
      this.setActiveTool(forced);
    }
  }

  private loadScene(data: DiagramScene | null): void {
    if (data?.libraryItems) {
      this.library
        .updateLibrary({ libraryItems: data.libraryItems, merge: true })
        .catch((error: unknown) => console.error(error));
    }
    const restored = restore(data, null, null, { repairBindings: true });
    const { width, height, offsetLeft, offsetTop, theme, viewModeEnabled, gridModeEnabled } =
      this.state;
    this.store.clear();
    this.history.clear();
    this.files = restored.files;
    this.loadingScene = true;
    try {
      this.syncActionResult({
        elements: restored.elements,
        appState: {
          ...restored.appState,
          width,
          height,
          offsetLeft,
          offsetTop,
          theme: this.themeUpdated
            ? theme
            : (this.options.theme ?? (data?.appState?.theme ? restored.appState.theme : theme)),
          viewModeEnabled,
          gridModeEnabled: data?.appState?.gridModeEnabled ?? gridModeEnabled,
          objectsSnapModeEnabled:
            this.options.objectsSnapModeEnabled ?? restored.appState.objectsSnapModeEnabled,
          isLoading: false,
        },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    } finally {
      this.loadingScene = false;
    }
    if (this.started) {
      const viewport = this.initialViewport();
      if (viewport) {
        this.setState(viewport);
      }
    }
    void Promise.all([this.sceneCanvas.loadFonts(), this.sceneCanvas.setFiles(this.files)]).catch(
      (error: unknown) => {
        console.error("DiagramEditor: the scene's fonts or images did not load", error);
      },
    );
  }

  /**
   * Replaces elements, merges app state or replaces the collaborators,
   * recording the change as `captureUpdate` says.
   */
  public updateScene({ elements, appState, collaborators, captureUpdate }: SceneData): void {
    if (captureUpdate) {
      this.store.scheduleMicroAction({
        action: captureUpdate,
        elements,
        appState: appState ? { ...this.store.snapshot.appState, ...appState } : undefined,
      });
    }
    if (appState) {
      this.setState(appState);
    }
    if (elements) {
      this.scene.replaceAllElements(elements);
    }
    if (collaborators) {
      this.laserTrails.updateCollabTrails(collaborators);
      this.setState({ collaborators });
      // the followed user left, as Excalidraw's app stops following them
      const { userToFollow } = this.host;
      if (userToFollow && !collaborators.has(userToFollow.socketId)) {
        this.requestUnfollow();
      }
    }
  }

  /** Asks the host to follow a collaborator or to stop, through `onUserFollow`. */
  public emitUserFollowIntent(payload: OnUserFollowedPayload): void {
    this.userFollowEmitter.trigger(payload);
    this.host.onUserFollow?.(payload);
  }

  /** Asks to stop following, when a viewport change takes the view over from the followed user. */
  public requestUnfollow(): void {
    const { userToFollow } = this.host;
    if (userToFollow) {
      this.emitUserFollowIntent({ userToFollow, action: "UNFOLLOW" });
    }
  }

  /** Reports the pointer at a client point to `onPointerUpdate`, in scene coordinates. */
  public savePointer(x: number, y: number, button: "up" | "down"): void {
    // a drag-pan reports once the viewport has settled, on its release
    if (this.panTeardown !== null) {
      return;
    }
    if (!x || !y) {
      return;
    }
    const { x: sceneX, y: sceneY } = viewportCoordsToSceneCoords(
      { clientX: x, clientY: y },
      this.state,
    );
    const payload: PointerUpdatePayload = {
      pointer: {
        x: sceneX,
        y: sceneY,
        tool: this.state.activeTool.type === "laser" ? "laser" : "pointer",
      },
      button,
      pointersMap: this.gesture.pointers,
    };
    this.host.onPointerUpdate?.(payload);
    this.pointerUpdateEmitter.trigger(payload);
  }

  /** Clears the scene, the store and the history, keeping the theme. */
  public resetScene(): void {
    this.scene.replaceAllElements([]);
    const { width, height, offsetLeft, offsetTop, theme } = this.state;
    this.setState({
      ...getDefaultAppState(),
      width,
      height,
      offsetLeft,
      offsetTop,
      theme,
    });
    this.store.clear();
    this.history.clear();
  }

  /** Applies what an action returned. */
  public syncActionResult(result: ActionResult, action?: Action): void {
    if (this.destroyed || result === false) {
      return;
    }
    this.batch(() => {
      this.store.scheduleAction(result.captureUpdate);
      let didUpdate = false;
      if (result.elements) {
        this.scene.replaceAllElements(result.elements);
        didUpdate = true;
      }
      if (result.files) {
        this.files = result.replaceFiles ? result.files : { ...this.files, ...result.files };
      }
      if (result.appState) {
        const appState = result.appState;
        this.setState((prevState) => ({
          ...prevState,
          ...appState,
          contextMenu: null,
          editingTextElement: appState.editingTextElement ?? null,
          // a non-interactive editor stays in view mode, whatever the action or the prop
          viewModeEnabled: this.isInteractionEnabled()
            ? (appState.viewModeEnabled ?? prevState.viewModeEnabled)
            : true,
          theme: appState.theme ?? prevState.theme,
          name: appState.name ?? prevState.name,
        }));
        didUpdate = true;
      }
      if (!didUpdate) {
        this.scene.triggerUpdate();
      }
      const announcement = action?.announcement;
      if (announcement) {
        const name = action.name;
        this.afterCommit.push(() => this.announce(actionAnnouncement(name, announcement)));
      }
    });
  }

  public insertNewElements(elements: readonly ExcalidrawElement[]): void {
    const chunks: ExcalidrawElement[][] = [];
    for (const element of elements) {
      const current = chunks[chunks.length - 1];
      if (current?.[0]?.frameId === element.frameId) {
        current.push(element);
      } else {
        chunks.push([element]);
      }
    }
    for (const chunk of chunks) {
      const frameId = chunk[0]?.frameId;
      const insertionIndex = frameId
        ? getFrameChildrenInsertionIndex(this.scene.getElementsIncludingDeleted(), frameId)
        : null;
      this.scene.insertElementsAtIndex(chunk, insertionIndex);
    }
  }

  public insertNewElement(element: ExcalidrawElement): void {
    this.insertNewElements([element]);
    const frame = element.frameId ? this.scene.getNonDeletedElement(element.frameId) : null;
    this.updateFrameToHighlight(frame && isFrameLikeElement(frame) ? frame : null);
  }

  // ---------------------------------------------------------------------------
  // tools

  public setActiveTool(
    tool: (StandardToolChoice | CustomToolChoice) & ToolChoiceFlags,
    opts: SetActiveToolOptions = {},
  ): void {
    if (tool.type !== "custom" && !isEditorTool(tool.type)) {
      console.warn(`DiagramEditor: the "${String(tool.type)}" tool is not available`);
      return;
    }
    if (!this.isToolSupported(tool.type)) {
      console.warn(
        this.isInteractionEnabled()
          ? `"${tool.type}" tool is disabled via "UIOptions.canvasActions.tools.${tool.type}"`
          : `"${tool.type}" tool cannot be activated while the editor is non-interactive (see "interaction.enabled.tools")`,
      );
      return;
    }
    if (this.host.activeTool && !DiagramEditor.isSameTool(this.host.activeTool, tool)) {
      console.warn(
        `"${tool.type}" tool activation ignored — the active tool is controlled by the host via "props.activeTool"`,
      );
      return;
    }
    if (this.drawShape.hasPendingGesture()) {
      this.actionManager.executeAction(actionFinalize);
    }
    const isToggleTool = TOGGLE_TOOLS.includes(tool.type);
    const toggle = opts.toggle === true && isToggleTool;

    const nextActiveTool: AppState["activeTool"] =
      toggle && this.state.activeTool.type === tool.type
        ? updateActiveTool(this.state, {
            ...(this.state.activeTool.lastActiveTool ?? {
              type: this.state.preferredSelectionTool.type,
            }),
            lastActiveTool: null,
          })
        : isToggleTool && this.state.activeTool.type !== tool.type
          ? updateActiveTool(this.state, { ...tool, lastActiveTool: this.state.activeTool })
          : updateActiveTool(this.state, tool);

    if (nextActiveTool.type === "image") {
      void this.images.openImagePicker();
    }
    if (nextActiveTool.type === "hand") {
      this.cursor.set(CURSOR_TYPE.GRAB);
    } else if (!this.spaceHeld) {
      this.cursor.applyForTool(nextActiveTool);
    }
    if (!isBindingElementType(nextActiveTool.type)) {
      this.setState({ suggestedBinding: null });
    }
    if (this.state.editingFrame) {
      const frame = this.scene.getNonDeletedElement(this.state.editingFrame);
      this.resetEditingFrame(frame && isFrameLikeElement(frame) ? frame : null);
    }

    this.setState((prevState) => {
      const commonResets = {
        snapLines: prevState.snapLines.length ? [] : prevState.snapLines,
        originSnapOffset: null,
        activeEmbeddable: null,
        selectedLinearElement: isSelectionLikeTool(nextActiveTool.type)
          ? prevState.selectedLinearElement
          : null,
        frameToHighlight: null,
      } as const;

      if (nextActiveTool.type === "freedraw") {
        this.store.scheduleCapture();
      }

      if (nextActiveTool.type === "lasso") {
        return {
          ...commonResets,
          activeTool: nextActiveTool,
          ...(opts.keepSelection
            ? {}
            : {
                selectedElementIds: makeNextSelectedElementIds({}, prevState),
                selectedGroupIds: makeNextSelectedElementIds({}, prevState),
                editingGroupId: null,
                multiElement: null,
              }),
        };
      }
      if (nextActiveTool.type !== "selection") {
        return {
          ...commonResets,
          activeTool: nextActiveTool,
          selectedElementIds: makeNextSelectedElementIds({}, prevState),
          selectedGroupIds: makeNextSelectedElementIds({}, prevState),
          editingGroupId: null,
          multiElement: null,
        };
      }
      return { ...commonResets, activeTool: nextActiveTool };
    });
  }

  public toggleLock(): void {
    this.setState((prevState) => ({
      activeTool: {
        ...prevState.activeTool,
        ...updateActiveTool(
          prevState,
          prevState.activeTool.locked
            ? { type: prevState.preferredSelectionTool.type }
            : prevState.activeTool,
        ),
        locked: !prevState.activeTool.locked,
      },
    }));
  }

  public getCurrentItemRoundness(
    elementType:
      | "selection"
      | "rectangle"
      | "stickynote"
      | "diamond"
      | "ellipse"
      | "embeddable"
      | "iframe",
  ): ExcalidrawElement["roundness"] {
    return this.state.currentItemRoundness === "round"
      ? {
          type: isUsingAdaptiveRadius(elementType)
            ? ROUNDNESS.ADAPTIVE_RADIUS
            : ROUNDNESS.PROPORTIONAL_RADIUS,
        }
      : null;
  }

  public getCurrentItemStrokeWidth(elementType: ExcalidrawElement["type"]): number {
    return getStrokeWidthByKey(elementType, this.state.currentItemStrokeWidthKey);
  }

  // ---------------------------------------------------------------------------
  // viewport

  /**
   * Moves the viewport as the user does, held to `scrollConstraints` with
   * their rubberband give; refused while an animated `setViewport` into a
   * lock is under way.
   */
  public translateViewport(
    update: Partial<ViewportState> | ((state: AppState) => Partial<ViewportState> | null),
    opts?: TranslateViewportOptions,
  ): boolean {
    return this.viewport.translate(update, opts);
  }

  /** Fits `target` (every element by default) in the viewport. */
  public scrollToContent(
    target: readonly ExcalidrawElement[] = this.scene.getNonDeletedElements(),
    opts: ScrollToContentOptions = {},
  ): void {
    this.requestUnfollow();
    const fitted = fitToContent(this.state, target, opts.fit ?? "scale-down");
    this.setState(constrainScrollState({ ...this.state, ...fitted }));
  }

  /** The initial scene, and only it, opens at the host's viewport. */
  private initialViewport(): Partial<AppState> | null {
    const initialViewport = this.options.initialState?.viewport;
    if (!initialViewport || this.initialized) return null;
    return this.viewport.resolveInitialViewport(
      initialViewport,
      this.scene.getNonDeletedElementsMap(),
      this.state,
    );
  }

  /** Measures the container, now in the page, and opens the scene at the host's viewport. */
  private start(): void {
    this.started = true;
    this.batch(() => {
      this.measure();
      // committed even when neither moved, which is what fires `editor:initialize`
      this.setState(this.initialViewport() ?? {});
    });
  }

  /** Measures the container again, after it moved or resized. */
  public refresh(): void {
    if (this.destroyed) return;
    if (!this.started) {
      if (!this.options.container.isConnected) return;
      this.start();
    }
    this.measure();
    this.scheduleRender();
  }

  private measure(): void {
    const { container } = this.options;
    const rect = container.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width || container.clientWidth));
    const height = Math.max(1, Math.round(rect.height || container.clientHeight));
    const { state } = this;
    if (
      state.width !== width ||
      state.height !== height ||
      state.offsetLeft !== rect.left ||
      state.offsetTop !== rect.top
    ) {
      this.setState({ width, height, offsetLeft: rect.left, offsetTop: rect.top });
    }
    this.refreshEditorInterface(width, height);
  }

  /**
   * The layout the size asks for, Excalidraw's `refreshEditorInterface`: a
   * phone's, a tablet's or a desktop's, whether a sidebar fits beside the
   * canvas, and whether the pointer is a finger.
   */
  private refreshEditorInterface(width: number, height: number): void {
    const formFactor =
      this.host.UIOptions.getFormFactor?.(width, height) ?? getFormFactor(width, height);
    const coarse =
      this.editorInterface.isTouchScreen ||
      (typeof this.ownerWindow.matchMedia === "function" &&
        this.ownerWindow.matchMedia("(pointer: coarse)").matches);
    const next: EditorInterface = {
      ...this.editorInterface,
      formFactor,
      canFitSidebar: this.canFitSidebar(),
      isLandscape: width > height,
      isTouchScreen: coarse,
    };
    const current = this.editorInterface;
    if (
      next.formFactor !== current.formFactor ||
      next.canFitSidebar !== current.canFitSidebar ||
      next.isLandscape !== current.isLandscape ||
      next.isTouchScreen !== current.isTouchScreen
    ) {
      this.editorInterface = next;
      this.stateDirty = true;
      this.requestCommit();
    }
  }

  // ---------------------------------------------------------------------------
  // context menu

  private handleContextMenuEvent(event: MouseEvent): void {
    // with no menu of the editor's, the browser's is not mistaken for one
    if (!this.isInteractionEnabled()) {
      return;
    }
    if (isFromEditorUI(event)) {
      return;
    }
    // the browser's menu never opens over the canvas
    event.preventDefault();
    // a long press that asks for a menu pours nothing
    this.bucketFill.cancel();
    if (this.secondaryPress) {
      this.secondaryPress.menuAsked = true;
      return;
    }
    if (this.consumeNextContextMenu) {
      this.consumeNextContextMenu = false;
      return;
    }
    if (event.target === this.options.container) {
      // the keyboard's menu key, or Shift+F10: at the selection, or the middle
      this.openContextMenuFromKeyboard();
      return;
    }
    this.openContextMenu({
      clientX: event.clientX,
      clientY: event.clientY,
      pointerType: (event as PointerEvent).pointerType,
      button: event.button,
    });
  }

  /**
   * Opens the context menu for the element under the point, selecting it
   * (locked ones too, for the menu to unlock them), or for the canvas.
   */
  public openContextMenu(pointer: ContextMenuPointer): void {
    if (
      (pointer.pointerType === "touch" ||
        (pointer.pointerType === "pen" && pointer.button !== POINTER_BUTTON.SECONDARY)) &&
      this.state.activeTool.type !== this.state.preferredSelectionTool.type
    ) {
      return;
    }
    const { x, y } = viewportCoordsToSceneCoords(pointer, this.state);
    const element = this.getElementAtPosition(x, y, {
      preferSelected: true,
      includeLockedElements: true,
    });
    const isHittingCommonBoundingBox = this.selection.isHittingCommonBoundingBoxOfSelectedElements(
      { x, y },
      this.scene.getSelectedElements(this.state),
    );
    const type = element || isHittingCommonBoundingBox ? "element" : "canvas";
    if (element && !this.state.selectedElementIds[element.id]) {
      this.selection.select(element, { includeLocked: true });
    }
    this.setState({
      showHyperlinkPopup: false,
      contextMenu: {
        top: pointer.clientY - this.state.offsetTop,
        left: pointer.clientX - this.state.offsetLeft,
        items: getContextMenuItems(type, this.state.viewModeEnabled),
      },
    });
  }

  private openContextMenuFromKeyboard(): void {
    const selected = this.scene.getSelectedElements(this.state);
    let clientX = this.state.offsetLeft + this.state.width / 2;
    let clientY = this.state.offsetTop + this.state.height / 2;
    if (selected.length > 0) {
      const [x1, y1, x2, y2] = getCommonBounds(selected);
      const centre = sceneCoordsToViewportCoords(
        { sceneX: (x1 + x2) / 2, sceneY: (y1 + y2) / 2 },
        this.state,
      );
      clientX = centre.x;
      clientY = centre.y;
    }
    this.setState({
      showHyperlinkPopup: false,
      contextMenu: {
        top: clientY - this.state.offsetTop,
        left: clientX - this.state.offsetLeft,
        items: getContextMenuItems(
          selected.length > 0 ? "element" : "canvas",
          this.state.viewModeEnabled,
        ),
      },
    });
  }

  // ---------------------------------------------------------------------------
  // hit testing

  public getElementHitThreshold(element: ExcalidrawElement): number {
    return Math.max(
      element.strokeWidth / 2 + 0.1,
      // under 0.63 the hit test turns unreliable at high zoom, from float imprecision
      0.85 * (DEFAULT_COLLISION_THRESHOLD / this.state.zoom.value),
    );
  }

  public hitElement(
    x: number,
    y: number,
    element: NonDeletedExcalidrawElement,
    considerBoundingBox = true,
  ): boolean {
    // a selected element is hit anywhere in its bounding box
    if (
      considerBoundingBox &&
      this.state.selectedElementIds[element.id] &&
      hasBoundingBox([element], this.state, this.editorInterface) &&
      hitElementBoundingBox(
        pointFrom(x, y),
        element,
        this.scene.getNonDeletedElementsMap(),
        this.getElementHitThreshold(element),
      )
    ) {
      return true;
    }
    if (hitElementBoundText(pointFrom(x, y), element, this.scene.getNonDeletedElementsMap())) {
      return true;
    }
    return hitElementItself({
      point: pointFrom(x, y),
      element,
      threshold: this.getElementHitThreshold(element),
      elementsMap: this.scene.getNonDeletedElementsMap(),
      frameNameBound: this.getFrameNameBound(element),
    });
  }

  /** Whether the element's frame clips it away at the point. */
  public isClippedByFrameAt(x: number, y: number, element: ExcalidrawElement): boolean {
    const elementsMap = this.scene.getNonDeletedElementsMap();
    const containingFrame = getContainingFrame(element, elementsMap);
    return (
      !!containingFrame &&
      this.state.frameRendering.enabled &&
      this.state.frameRendering.clip &&
      !isIframeLikeElement(element) &&
      isFrameClippable(element, elementsMap) &&
      !isCursorInFrame(
        { x, y },
        containingFrame as NonDeleted<ExcalidrawFrameLikeElement>,
        elementsMap,
      )
    );
  }

  /** The elements at a scene point, bottom first; embeds on top. */
  public getElementsAtPosition(
    x: number,
    y: number,
    opts?: HitOptions,
  ): NonDeleted<ExcalidrawElement>[] {
    const iframeLikes: Ordered<NonDeleted<ExcalidrawIframeLikeElement>>[] = [];
    const elements = this.scene
      .getNonDeletedElements()
      .filter(
        (element) =>
          (opts?.includeLockedElements || !element.locked) &&
          (opts?.includeBoundTextElement || !(isTextElement(element) && element.containerId)),
      )
      .filter((element) => this.hitElement(x, y, element))
      .filter((element) => !this.isClippedByFrameAt(x, y, element))
      .filter((element) => {
        if (isIframeLikeElement(element)) {
          iframeLikes.push(element);
          return false;
        }
        return true;
      });
    return [...elements, ...iframeLikes];
  }

  /** The topmost element at a scene point, preferring a selected one when asked. */
  public getElementAtPosition(
    x: number,
    y: number,
    opts?: (HitOptions | AllHitElements) & PreferSelected,
  ): NonDeleted<ExcalidrawElement> | null {
    const allHitElements =
      opts && "allHitElements" in opts
        ? opts.allHitElements
        : this.getElementsAtPosition(x, y, {
            includeBoundTextElement: opts?.includeBoundTextElement,
            includeLockedElements: opts?.includeLockedElements,
          });

    if (allHitElements.length > 1) {
      if (opts?.preferSelected) {
        for (let index = allHitElements.length - 1; index > -1; index--) {
          const candidate = allHitElements[index];
          if (candidate && this.state.selectedElementIds[candidate.id]) {
            return candidate;
          }
        }
      }
      const topmost = allHitElements[allHitElements.length - 1];
      if (!topmost) return null;
      // hitting the topmost only on its bounding box while hitting another's
      // shape: the other one
      return hitElementItself({
        point: pointFrom(x, y),
        element: topmost,
        threshold: this.getElementHitThreshold(topmost) / 2,
        elementsMap: this.scene.getNonDeletedElementsMap(),
        frameNameBound: this.getFrameNameBound(topmost),
      })
        ? topmost
        : (allHitElements[allHitElements.length - 2] ?? null);
    }
    return allHitElements[0] ?? null;
  }

  private isBoundTextGrabbable(
    element: NonDeletedExcalidrawElement,
    x: number,
    y: number,
  ): boolean {
    if (
      !isArrowElement(element) ||
      !hitElementBoundText(pointFrom(x, y), element, this.scene.getNonDeletedElementsMap())
    ) {
      return false;
    }
    const hitElements = this.getElementsAtPosition(x, y);
    const arrowIndex = hitElements.findIndex((el) => el.id === element.id);
    return (
      arrowIndex !== -1 &&
      !hitElements.slice(arrowIndex + 1).some((el) => this.hitElement(x, y, el, false))
    );
  }

  public getTopLayerFrameAtSceneCoords(
    sceneCoords: Coords,
    opts?: FrameAtCoordsOptions,
  ): NonDeleted<ExcalidrawFrameLikeElement> | null {
    const elementsMap = this.scene.getNonDeletedElementsMap();
    const framesUnderCursor = this.scene
      .getNonDeletedFramesLikes()
      .filter((frame) => !frame.locked && isCursorInFrame(sceneCoords, frame, elementsMap));

    const topLayerFrame = framesUnderCursor.at(-1);
    if (!topLayerFrame) {
      return null;
    }

    const hitElement = this.getElementsAtPosition(sceneCoords.x, sceneCoords.y, {
      includeLockedElements: true,
    }).findLast((element) => !opts?.excludeElementIds?.[element.id]);

    if (hitElement) {
      if (isFrameLikeElement(hitElement) && !hitElement.locked) {
        return topLayerFrame;
      }
      const hitElementIndex = this.scene.getElementIndex(hitElement.id);
      const topLayerFrameIndex = this.scene.getElementIndex(topLayerFrame.id);
      if (
        hitElementIndex !== -1 &&
        topLayerFrameIndex !== -1 &&
        hitElementIndex <= topLayerFrameIndex
      ) {
        return topLayerFrame;
      }
      // a frame child dragged under an element covering the pointer
      const currentFrame = opts?.currentFrameId
        ? (framesUnderCursor.find((frame) => frame.id === opts.currentFrameId) ?? null)
        : null;
      if (currentFrame) {
        return currentFrame;
      }
      return hitElement.frameId
        ? (framesUnderCursor.find((frame) => frame.id === hitElement.frameId) ?? null)
        : null;
    }
    return topLayerFrame;
  }

  /** Caches the points the selection snaps to, unless cached; snapping is per drag. */
  public maybeCacheReferenceSnapPoints(
    event: KeyboardModifiersObject,
    selectedElements: readonly NonDeletedExcalidrawElement[],
    recomputeAnyways = false,
  ): void {
    if (
      isSnappingEnabled({ event, app: this, selectedElements }) &&
      (recomputeAnyways || !SnapCache.getReferenceSnapPoints())
    ) {
      SnapCache.setReferenceSnapPoints(
        getReferenceSnapPoints(
          this.scene.getNonDeletedElements(),
          selectedElements,
          this.state,
          this.scene.getNonDeletedElementsMap(),
        ),
      );
    }
  }

  /** Caches the gaps between visible elements the selection snaps into, unless cached. */
  public maybeCacheVisibleGaps(
    event: KeyboardModifiersObject,
    selectedElements: readonly NonDeletedExcalidrawElement[],
    recomputeAnyways = false,
  ): void {
    if (
      isSnappingEnabled({ event, app: this, selectedElements }) &&
      (recomputeAnyways || !SnapCache.getVisibleGaps())
    ) {
      SnapCache.setVisibleGaps(
        getVisibleGaps(
          this.scene.getNonDeletedElements(),
          selectedElements,
          this.state,
          this.scene.getNonDeletedElementsMap(),
        ),
      );
    }
  }

  public updateFrameToHighlight(frameToHighlight: AppState["frameToHighlight"]): void {
    if (this.state.frameToHighlight !== frameToHighlight) {
      this.setState({ frameToHighlight });
    }
  }

  // ---------------------------------------------------------------------------
  // input: listeners

  private listen(): void {
    const { container, interactiveCanvas } = this.options;
    const on = <K extends keyof HTMLElementEventMap>(
      target: HTMLElement,
      type: K,
      handler: (event: HTMLElementEventMap[K]) => void,
      options?: AddEventListenerOptions,
    ) => {
      const wrapped = (event: HTMLElementEventMap[K]) => this.handleInput(() => handler(event));
      target.addEventListener(type, wrapped, options);
      this.listeners.push(() => target.removeEventListener(type, wrapped, options));
    };
    on(interactiveCanvas, "pointerdown", (event) => this.handleCanvasPointerDown(event));
    on(interactiveCanvas, "pointermove", (event) => this.handleCanvasPointerMove(event));
    on(interactiveCanvas, "pointerup", (event) => this.handleCanvasPointerUp(event));
    on(interactiveCanvas, "pointercancel", (event) => this.handleCanvasPointerCancel(event));
    on(interactiveCanvas, "dblclick", (event) => this.handleCanvasDoubleClick(event));
    on(interactiveCanvas, "click", (event) => this.handleCanvasClick(event));
    on(interactiveCanvas, "touchstart", (event) => this.onTouchStart(event), { passive: false });
    on(interactiveCanvas, "touchend", (event) => this.onTouchEnd(event));
    on(interactiveCanvas, "touchmove", () => {
      this.invalidateContextMenu = true;
    });
    on(container, "contextmenu", (event) => this.handleContextMenuEvent(event));
    on(container, "keydown", (event) => {
      if (!this.host.handleKeyboardGlobally) this.handleKeyDown(event);
    });
    const onDocumentKeyDown = (event: KeyboardEvent) => {
      if (this.host.handleKeyboardGlobally) this.handleInput(() => this.handleKeyDown(event));
    };
    this.ownerDocument.addEventListener("keydown", onDocumentKeyDown);
    this.listeners.push(() => this.ownerDocument.removeEventListener("keydown", onDocumentKeyDown));
    // a dropped file never makes the page navigate to it
    on(container, "dragover", (event) => event.preventDefault());
    on(container, "drop", (event) => {
      event.preventDefault();
      if (this.isInteractionEnabled() && !this.state.viewModeEnabled) {
        void this.handleDrop(event);
      }
    });
    const onDocument = <K extends "copy" | "cut" | "paste">(
      type: K,
      handler: (event: DocumentEventMap[K]) => void,
    ) => {
      const document = this.ownerDocument;
      document.addEventListener(type, handler);
      this.listeners.push(() => document.removeEventListener(type, handler));
    };
    onDocument("copy", (event) => {
      if (this.isInteractionEnabled()) this.clipboard.onCopy(event);
    });
    onDocument("cut", (event) => {
      if (this.isInteractionEnabled()) this.clipboard.onCut(event);
    });
    onDocument("paste", (event) => {
      if (this.isInteractionEnabled()) void this.clipboard.pasteFromClipboard(event);
    });
    this.listeners.push(this.embeds.start());
    on(container, "keyup", (event) => this.onKeyUp(event));
    on(container, "wheel", (event) => this.onWheel(event), { passive: false });
    // the container's place in the page, which a scroll of the page moves, as
    // Excalidraw follows it; a resize is the ResizeObserver's. Heard on the
    // document as it is captured rather than on the nearest scrolling
    // ancestor, which a container not yet in the page does not have: its
    // ownerDocument is then the inert one it was built in.
    const onScroll = debounce(() => {
      if (this.host.detectScroll) this.batch(() => this.measure());
    }, SCROLL_TIMEOUT);
    const scrollOptions = { passive: true, capture: true };
    this.ownerDocument.addEventListener("scroll", onScroll, scrollOptions);
    this.listeners.push(() => {
      onScroll.cancel();
      this.ownerDocument.removeEventListener("scroll", onScroll, scrollOptions);
    });
    on(container, "focusout", (event) => {
      if (!container.contains(event.relatedTarget as Node | null)) this.onBlur();
    });
  }

  /** Runs an input event's handler, whose draw is then a task rather than a frame. */
  private handleInput(handler: () => void): void {
    this.inputDepth++;
    try {
      this.batch(handler);
    } finally {
      this.inputDepth--;
    }
  }

  private addWindowListener<K extends keyof WindowEventMap>(
    type: K,
    handler: (event: WindowEventMap[K]) => void,
  ): () => void {
    const wrapped = (event: WindowEventMap[K]) => this.handleInput(() => handler(event));
    this.ownerWindow.addEventListener(type, wrapped);
    return () => this.ownerWindow.removeEventListener(type, wrapped);
  }

  private onBlur(): void {
    this.spaceHeld = false;
    this.setState({ isBindingEnabled: this.state.bindingPreference === "enabled" });
  }

  // ---------------------------------------------------------------------------
  // input: wheel and gestures

  private onWheel(event: WheelEvent): void {
    if (!this.isNavigationEnabled()) {
      // the page scrolls over the editor; only the browser's zoom is held back, unless kept
      if (!this.isBrowserZoomEnabled() && event[KEYS.CTRL_OR_CMD]) {
        event.preventDefault();
      }
      return;
    }
    // a panel scrolls itself; only the browser's own zoom is held back
    if (isFromEditorUI(event)) {
      if (event[KEYS.CTRL_OR_CMD]) event.preventDefault();
      return;
    }
    // a drag-pan owns the viewport
    if (this.panTeardown !== null && (event.buttons & 4) === 0) {
      return;
    }
    const next = wheelNavigation(event, this.state);
    event.preventDefault();
    if (next !== null) {
      this.requestUnfollow();
      if (next.zoom.value !== this.state.zoom.value) {
        this.setState({ ...next, ...this.zoomingFromBitmaps() });
      } else {
        this.setState(next);
      }
    }
  }

  private updateGestureOnPointerDown(event: PointerEvent): void {
    const { gesture } = this;
    gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (gesture.pointers.size === 2) {
      gesture.lastCenter = getCenter(gesture.pointers);
      gesture.initialScale = this.state.zoom.value;
      gesture.initialDistance = getDistance(gesture.pointers);
    }
  }

  /** The two-finger pinch: zooms and pans together. */
  private updateMultiTouchGesture(event: PointerEvent): void {
    const { gesture } = this;
    if (gesture.pointers.has(event.pointerId)) {
      gesture.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }
    const { initialScale, initialDistance, lastCenter } = gesture;
    if (gesture.pointers.size === 2 && lastCenter && initialScale && initialDistance) {
      const center = getCenter(gesture.pointers);
      const deltaX = center.x - lastCenter.x;
      const deltaY = center.y - lastCenter.y;
      gesture.lastCenter = center;

      const distance = getDistance(gesture.pointers);
      const scaleFactor =
        this.state.activeTool.type === "freedraw" && this.state.penMode
          ? 1
          : distance / initialDistance;
      const nextZoom = scaleFactor
        ? getNormalizedZoom(initialScale * scaleFactor)
        : this.state.zoom.value;

      this.translateViewport((state) => {
        const zoomed = getViewportForZoomWithScrollConstraints(
          { viewportX: center.x, viewportY: center.y, nextZoom },
          state,
        );
        return {
          zoom: zoomed.zoom,
          scrollX: zoomed.scrollX + deltaX / zoomed.zoom.value,
          scrollY: zoomed.scrollY + deltaY / zoomed.zoom.value,
        };
      });
      if (nextZoom !== initialScale) {
        this.setState(this.zoomingFromBitmaps());
      }
    } else {
      gesture.lastCenter = gesture.initialDistance = gesture.initialScale = null;
    }
  }

  /**
   * While a wheel or a pinch zooms, elements are drawn from the bitmaps they
   * were cached at, scaled, rather than rasterized again at every step;
   * crisp again once the gesture has paused for 300ms, as in Excalidraw.
   */
  private zoomingFromBitmaps(): Pick<AppState, "shouldCacheIgnoreZoom"> {
    if (this.resetCacheIgnoreZoom !== null) {
      this.ownerWindow.clearTimeout(this.resetCacheIgnoreZoom);
    }
    this.resetCacheIgnoreZoom = this.ownerWindow.setTimeout(() => {
      this.resetCacheIgnoreZoom = null;
      this.batch(() => this.setState({ shouldCacheIgnoreZoom: false }));
    }, 300);
    return { shouldCacheIgnoreZoom: true };
  }

  private removePointer(event: PointerEvent): void {
    if (this.touchTimeout) {
      this.resetContextMenuTimer();
    }
    this.gesture.pointers.delete(event.pointerId);
  }

  private resetTapTwice = (): void => {
    this.didTapTwice = false;
    this.firstTapPosition = null;
  };

  private onTouchStart(event: TouchEvent): void {
    if (!this.isInteractionEnabled()) {
      return;
    }
    // Apple Pencil Scribble turns a held pencil into handwriting otherwise
    if (isIOS) {
      event.preventDefault();
    }
    if (!this.didTapTwice) {
      this.didTapTwice = true;
      const [touch] = event.touches;
      if (event.touches.length === 1 && touch) {
        this.firstTapPosition = { x: touch.clientX, y: touch.clientY };
      }
      this.ownerWindow.clearTimeout(this.tappedTwiceTimer);
      this.tappedTwiceTimer = this.ownerWindow.setTimeout(this.resetTapTwice, TAP_TWICE_TIMEOUT);
      return;
    }
    // a second tap with one finger near the first writes text there; a second
    // finger (a pinch) or a tap elsewhere (a drag) does not
    const [touch] = event.touches;
    if (event.touches.length === 1 && touch && this.firstTapPosition) {
      const distance = pointDistance(
        pointFrom(touch.clientX, touch.clientY),
        pointFrom(this.firstTapPosition.x, this.firstTapPosition.y),
      );
      if (distance <= DOUBLE_TAP_POSITION_THRESHOLD) {
        this.lassoTrail.endPath();
        this.selection.clear();
        this.handleCanvasDoubleClick({
          clientX: touch.clientX,
          clientY: touch.clientY,
          type: "touch",
          altKey: false,
          ctrlKey: false,
          metaKey: false,
          shiftKey: false,
        });
      }
      this.didTapTwice = false;
      this.ownerWindow.clearTimeout(this.tappedTwiceTimer);
    }
    if (event.touches.length === 2) {
      this.setState({
        selectedElementIds: makeNextSelectedElementIds({}, this.state),
        activeEmbeddable: null,
      });
    }
  }

  private onTouchEnd(event: TouchEvent): void {
    if (!this.isInteractionEnabled()) {
      return;
    }
    this.resetContextMenuTimer();
    if (event.touches.length > 0) {
      this.setState({
        previousSelectedElementIds: {},
        selectedElementIds: makeNextSelectedElementIds(
          this.state.previousSelectedElementIds,
          this.state,
        ),
      });
    } else {
      this.gesture.pointers.clear();
    }
  }

  /** A touch held still opens the context menu, as a right click does. */
  private maybeOpenContextMenuAfterPointerDownOnTouchDevices(event: PointerEvent): void {
    if (event.pointerType !== "touch") {
      return;
    }
    this.invalidateContextMenu = false;
    if (this.touchTimeout) {
      this.invalidateContextMenu = true;
      return;
    }
    this.touchTimeout = this.ownerWindow.setTimeout(() => {
      this.touchTimeout = 0;
      if (!this.invalidateContextMenu) {
        this.batch(() => this.handleContextMenuEvent(event));
      }
    }, TOUCH_CTX_MENU_TIMEOUT);
  }

  private resetContextMenuTimer(): void {
    this.ownerWindow.clearTimeout(this.touchTimeout);
    this.touchTimeout = 0;
    this.invalidateContextMenu = false;
  }

  /**
   * Starts a drag-pan for the pointer down if it is one: the wheel or the
   * secondary button, the main button with space held or the hand tool, or
   * any button in view mode.
   */
  public startPan(event: PointerEvent): boolean {
    if (
      !(
        this.gesture.pointers.size <= 1 &&
        (((event.button === POINTER_BUTTON.WHEEL ||
          event.button === POINTER_BUTTON.SECONDARY ||
          (event.button === POINTER_BUTTON.MAIN && this.spaceHeld) ||
          isHandToolActive(this.state)) &&
          // reached while not interactive with a tool `enabled.tools` keeps:
          // panning is still navigation's
          (this.isInteractionEnabled() || this.isNavigationEnabled())) ||
          (this.state.viewModeEnabled && !this.isActiveToolPointerCapturing()))
      )
    ) {
      return false;
    }
    this.focusContainer();
    event.preventDefault();
    this.cursor.set(CURSOR_TYPE.GRABBING);

    let lastX = event.clientX;
    let lastY = event.clientY;
    const secondary =
      event.button === POINTER_BUTTON.SECONDARY
        ? { x: event.clientX, y: event.clientY, moved: false, menuAsked: false }
        : null;
    this.secondaryPress = secondary;
    this.consumeNextContextMenu = false;
    const offMove = this.addWindowListener("pointermove", (move) => {
      if (
        secondary &&
        !secondary.moved &&
        Math.hypot(move.clientX - secondary.x, move.clientY - secondary.y) >= DRAGGING_THRESHOLD
      ) {
        secondary.moved = true;
      }
      const deltaX = lastX - move.clientX;
      const deltaY = lastY - move.clientY;
      lastX = move.clientX;
      lastY = move.clientY;
      this.translateViewport((state) => ({
        scrollX: state.scrollX - deltaX / state.zoom.value,
        scrollY: state.scrollY - deltaY / state.zoom.value,
      }));
    });
    const teardown = () => {
      this.panTeardown = null;
      offMove();
      offUp();
      if (!this.spaceHeld) this.cursor.reset();
      this.setState({ cursorButton: "up" });
      this.savePointer(lastX, lastY, "up");
    };
    const offUp = this.addWindowListener("pointerup", (up) => {
      teardown();
      if (secondary && this.secondaryPress === secondary) {
        this.secondaryPress = null;
        if (secondary.menuAsked && !secondary.moved) {
          this.openContextMenu({ clientX: up.clientX, clientY: up.clientY });
        } else {
          // the menu event that follows the release ends this press
          this.consumeNextContextMenu = secondary.moved || secondary.menuAsked;
        }
      }
    });
    this.panTeardown = teardown;
    return true;
  }

  // ---------------------------------------------------------------------------
  // input: pointer

  private handleCanvasPointerDown(event: PointerEvent): void {
    if (!this.isInteractionEnabled() && !this.isToolSupported(this.state.activeTool.type)) {
      if (this.isLinksEnabled() || this.isEmbedsEnabled()) {
        // what a link's or an embed's click measures its drag from
        this.lastPointerDownEvent = event;
      }
      if (this.isNavigationEnabled()) {
        this.updateGestureOnPointerDown(event);
        if (this.panTeardown === null) {
          this.startPan(event);
        }
      }
      return;
    }
    if (!event.ctrlKey) {
      const preferenceEnabled = this.state.bindingPreference === "enabled";
      if (this.state.isBindingEnabled !== preferenceEnabled) {
        this.setState({ isBindingEnabled: preferenceEnabled });
      }
    }

    const scenePointer = viewportCoordsToSceneCoords(event, this.state);
    this.lastPointerMoveCoords = { x: scenePointer.x, y: scenePointer.y };

    const target = event.target as HTMLElement | null;
    target?.setPointerCapture?.(event.pointerId);

    // a pointer up may never have come (the user tabbed away)
    this.maybeCleanupAfterMissingPointerUp(event);
    // the laser is a presentation aid, not an edit: it keeps following
    if (this.state.activeTool.type !== "laser") {
      this.requestUnfollow();
    }
    this.focusContainer();

    if (this.state.contextMenu) {
      this.setState({ contextMenu: null });
    }
    if (this.state.snapLines.length) {
      this.setState({ snapLines: [] });
    }

    this.updateGestureOnPointerDown(event);

    // a second finger on a freedraw stroke: a short stroke is a spike and
    // goes; a longer one stays
    if (event.pointerType === "touch" && this.state.newElement?.type === "freedraw") {
      const element = this.state.newElement;
      this.updateScene({
        ...(element.points.length < 10
          ? {
              elements: this.scene
                .getElementsIncludingDeleted()
                .filter((el) => el.id !== element.id),
            }
          : {}),
        appState: {
          newElement: null,
          editingTextElement: null,
          suggestedBinding: null,
          selectedElementIds: makeNextSelectedElementIds(
            Object.fromEntries(
              Object.entries(this.state.selectedElementIds).filter(([id]) => id !== element.id),
            ) as AppState["selectedElementIds"],
            this.state,
          ),
        },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      return;
    }

    this.maybeOpenContextMenuAfterPointerDownOnTouchDevices(event);

    if (!this.state.penDetected && event.pointerType === "pen") {
      this.setState({
        penMode: true,
        penDetected: true,
        currentItemStrokeVariability: "variable",
      });
    }
    if (!this.editorInterface.isTouchScreen && ["pen", "touch"].includes(event.pointerType)) {
      this.editorInterface = { ...this.editorInterface, isTouchScreen: true };
    }

    if (this.panTeardown !== null) {
      return;
    }

    this.lastPointerDownEvent = event;

    if (this.startPan(event)) {
      return;
    }

    this.setState({
      lastPointerDownWith: event.pointerType as AppState["lastPointerDownWith"],
      cursorButton: "down",
    });
    this.savePointer(event.clientX, event.clientY, "down");

    // a pen's eraser end erases for as long as it is pressed
    if (event.button === POINTER_BUTTON.ERASER && this.state.activeTool.type !== "eraser") {
      this.setState({
        activeTool: updateActiveTool(this.state, {
          type: "eraser",
          lastActiveTool: this.state.activeTool,
        }),
      });
      const offUp = this.addWindowListener("pointerup", () => {
        offUp();
        if (isEraserActive(this.state)) {
          this.setState({
            activeTool: updateActiveTool(this.state, {
              ...(this.state.activeTool.lastActiveTool ?? { type: "selection" }),
              lastActiveTool: null,
            }),
          });
        }
      });
    }

    // only the main button and touch
    if (event.button !== POINTER_BUTTON.MAIN && event.button !== POINTER_BUTTON.TOUCH) {
      return;
    }

    // a two-finger gesture navigates
    if (this.gesture.pointers.size > 1) {
      return;
    }

    const pointerDownState = this.initialPointerDownState(event);

    this.setState({ selectedElementsAreBeingDragged: false });

    if (
      this.text.handleTextAutoResizeHandlePointerDown(
        this.scene.getSelectedElements(this.state),
        pointerDownState.origin,
      )
    ) {
      return;
    }

    if (this.handleDraggingScrollBar(event, pointerDownState)) {
      return;
    }

    this.clearSelectionIfNotUsingSelection();

    if (this.selectionTool.handleSelectionOnPointerDown(event, pointerDownState)) {
      return;
    }

    const allowOnPointerDown =
      !this.state.penMode ||
      event.pointerType !== "touch" ||
      this.state.activeTool.type === "selection" ||
      this.state.activeTool.type === "lasso" ||
      this.state.activeTool.type === "text" ||
      this.state.activeTool.type === "image";
    if (!allowOnPointerDown) {
      return;
    }

    const toolType = this.state.activeTool.type;
    if (toolType === "lasso") {
      const hitSelectedElement =
        pointerDownState.hit.element &&
        this.selection.isASelectedElement(pointerDownState.hit.element);
      const shouldForceLassoReselect =
        event.altKey && event[KEYS.CTRL_OR_CMD] && !pointerDownState.resize.handleType;
      const shouldStartLassoSelection =
        shouldForceLassoReselect ||
        (!pointerDownState.hit.hasHitCommonBoundingBoxOfSelectedElements &&
          !pointerDownState.resize.handleType &&
          !hitSelectedElement);
      if (shouldStartLassoSelection) {
        if (!this.lassoTrail.hasCurrentTrail) {
          this.lassoTrail.startPath(
            pointerDownState.origin.x,
            pointerDownState.origin.y,
            event.shiftKey,
          );
        }
        // on a desktop the lasso's press does not drag what it selects
        pointerDownState.drag.blockDragging = this.editorInterface.formFactor === "desktop";
      }
      // on a phone or tablet, a hit is selected at once
      if (
        this.editorInterface.formFactor !== "desktop" &&
        pointerDownState.hit.element &&
        !hitSelectedElement
      ) {
        this.selection.add(pointerDownState.hit.element);
        pointerDownState.hit.wasAddedToSelection = true;
      }
    } else if (toolType === "frame" || toolType === "magicframe") {
      this.createFrameElementOnPointerDown(pointerDownState, toolType);
    } else if (toolType === "laser") {
      this.laserTrails.startPath(pointerDownState.lastCoords.x, pointerDownState.lastCoords.y);
    } else if (toolType === "bucketfill") {
      this.bucketFill.handlePointerDown(pointerDownState.origin);
    } else if (toolType === "autoshape") {
      this.drawShape.handlePointerDown(pointerDownState.lastCoords, () =>
        this.actionManager.executeAction(actionFinalize),
      );
    } else if (toolType === "text") {
      this.textTool.handlePointerDown(event, pointerDownState);
    } else if (toolType === "arrow" || toolType === "line") {
      this.handleLinearElementOnPointerDown(event, toolType, pointerDownState);
    } else if (toolType === "freedraw") {
      this.handleFreeDrawElementOnPointerDown(event, pointerDownState);
    } else if (
      toolType === "rectangle" ||
      toolType === "diamond" ||
      toolType === "ellipse" ||
      toolType === "stickynote" ||
      toolType === "embeddable" ||
      toolType === "selection"
    ) {
      this.createGenericElementOnPointerDown(toolType, pointerDownState);
    } else if (toolType === "custom") {
      this.cursor.applyForTool();
    }

    this.host.onPointerDown?.(this.state.activeTool, pointerDownState);
    this.pointerDownEmitter.trigger(this.state.activeTool, pointerDownState, event);

    if (toolType === "eraser") {
      this.eraserTrail.startPath(pointerDownState.lastCoords.x, pointerDownState.lastCoords.y);
    }

    const onPointerMove = (moveEvent: PointerEvent) =>
      this.onPointerMoveFromPointerDownHandler(pointerDownState, moveEvent);
    const onPointerUp = (upEvent: PointerEvent | null) =>
      this.onPointerUpFromPointerDownHandler(pointerDownState, upEvent ?? event);
    const onKeyChange = (keyEvent: KeyboardEvent) => {
      if (this.selectionTool.maybeHandleResize(pointerDownState, keyEvent)) {
        return;
      }
      this.maybeDragNewGenericElement(pointerDownState, keyEvent);
    };

    const offMove = this.addWindowListener("pointermove", onPointerMove);
    const offUp = this.addWindowListener("pointerup", (upEvent) => onPointerUp(upEvent));
    const offKeyDown = this.addWindowListener("keydown", onKeyChange);
    const offKeyUp = this.addWindowListener("keyup", onKeyChange);
    pointerDownState.eventListeners.onMove = onPointerMove;
    pointerDownState.eventListeners.onUp = onPointerUp;
    pointerDownState.eventListeners.onKeyDown = onKeyChange;
    pointerDownState.eventListeners.onKeyUp = onKeyChange;
    this.pendingPointerUp = (upEvent) => {
      offMove();
      offUp();
      offKeyDown();
      offKeyUp();
      this.pendingPointerUp = null;
      onPointerUp(upEvent);
    };
  }

  /** Ends a pointer interaction whose pointer up never came. */
  private maybeCleanupAfterMissingPointerUp(event: PointerEvent | null): void {
    this.panTeardown?.();
    this.pendingPointerUp?.(event);
  }

  private handleCanvasPointerCancel(event: PointerEvent): void {
    this.bucketFill.cancel();
    this.removePointer(event);
    this.maybeCleanupAfterMissingPointerUp(event);
  }

  /** Links and embeds over a non-interactive editor that keeps them: hover. */
  private handleInteractiveContentPointerMove(event: PointerEvent): void {
    const scenePointer = viewportCoordsToSceneCoords(event, this.state);
    const hitElementMightBeLocked = this.getElementAtPosition(scenePointer.x, scenePointer.y, {
      includeLockedElements: true,
    });
    if (this.isEmbedsEnabled()) {
      const hitElement = hitElementMightBeLocked?.locked ? null : hitElementMightBeLocked;
      if (this.embeds.handleHover({ hitElement, scenePointer, moveEvent: event })) {
        return;
      }
    }
    this.hitLinkElement = this.isLinksEnabled()
      ? this.getElementLinkAtPosition(scenePointer, hitElementMightBeLocked)
      : undefined;
    if (!this.applyElementLinkHoverAffordance()) {
      this.cursor.reset();
    }
  }

  /** Links and embeds over a non-interactive editor that keeps them: the click. */
  private handleInteractiveContentPointerUp(event: PointerEvent): void {
    this.lastPointerUpEvent = event;
    if (this.isEmbedsEnabled() && this.embeds.handleCenterClick()) {
      return;
    }
    const scenePointer = viewportCoordsToSceneCoords(event, this.state);
    if (this.isLinksEnabled() && this.maybeHandleElementLinkClick(event, scenePointer)) {
      return;
    }
    // a click away ends an active embed, as in view mode
    if (this.state.activeEmbeddable?.state === "active") {
      this.setState({ activeEmbeddable: null });
    }
  }

  private handleCanvasPointerUp(event: PointerEvent): void {
    if (!this.isInteractionEnabled() && !this.isToolSupported(this.state.activeTool.type)) {
      this.removePointer(event);
      if (this.isLinksEnabled() || this.isEmbedsEnabled()) {
        this.handleInteractiveContentPointerUp(event);
      }
      return;
    }
    this.removePointer(event);
    this.lastPointerUpIsDoubleClick =
      this.lastPointerUpEvent !== null &&
      event.timeStamp - this.lastPointerUpEvent.timeStamp <= TAP_TWICE_TIMEOUT;
    this.lastPointerUpEvent = event;
    if (!event.ctrlKey) {
      const preferenceEnabled = this.state.bindingPreference === "enabled";
      if (this.state.isBindingEnabled !== preferenceEnabled) {
        this.setState({ isBindingEnabled: preferenceEnabled });
      }
    }
    const scenePointer = viewportCoordsToSceneCoords(event, this.state);
    this.lastPointerMoveCoords = { x: scenePointer.x, y: scenePointer.y };
    const isEmbedClick = this.embeds.handleCenterClick();
    // the window listener ends the interaction; a pointer up the window does
    // not see (its listener is added on pointer down, after this one)
    if (this.pendingPointerUp) {
      this.pendingPointerUp(event);
    }
    if (isEmbedClick) {
      return;
    }
    if (!this.maybeHandleElementLinkClick(event, scenePointer) && this.state.viewModeEnabled) {
      this.setState({ activeEmbeddable: null, selectedElementIds: {} });
    }
  }

  /** The element whose link icon is at a scene point, above whatever is hit there. */
  public getElementLinkAtPosition(
    scenePointer: Readonly<Coords>,
    hitElementMightBeLocked: NonDeletedExcalidrawElement | null,
  ): NonDeletedExcalidrawElement | undefined {
    if (hitElementMightBeLocked?.locked) {
      return undefined;
    }
    const elements = this.scene.getNonDeletedElements();
    let hitElementIndex = -1;
    for (let index = elements.length - 1; index >= 0; index--) {
      const element = elements[index];
      if (!element) {
        continue;
      }
      if (hitElementMightBeLocked && element.id === hitElementMightBeLocked.id) {
        hitElementIndex = index;
      }
      if (element.link && index >= hitElementIndex && this.isHittingLink(element, scenePointer)) {
        return element;
      }
    }
    return undefined;
  }

  /** The pointer over a link icon of an element not selected; whether it is. */
  private applyElementLinkHoverAffordance(): boolean {
    if (this.hitLinkElement && !this.state.selectedElementIds[this.hitLinkElement.id]) {
      this.cursor.set(CURSOR_TYPE.POINTER);
      return true;
    }
    return false;
  }

  /**
   * A click on a link icon of an element not selected opens its link:
   * `onLinkOpen` first, which may `preventDefault()`, then a new tab, or this
   * one for a link to the page itself. Whether the click was a link's.
   */
  private maybeHandleElementLinkClick(event: PointerEvent, scenePointer: Coords): boolean {
    if (this.editorInterface.isTouchScreen) {
      const hitElement = this.getElementAtPosition(scenePointer.x, scenePointer.y, {
        includeLockedElements: true,
      });
      this.hitLinkElement = this.isLinksEnabled()
        ? this.getElementLinkAtPosition(scenePointer, hitElement)
        : undefined;
    }
    if (
      !this.hitLinkElement ||
      !this.lastPointerDownEvent ||
      this.state.selectedElementIds[this.hitLinkElement.id]
    ) {
      return false;
    }
    this.handleElementLinkClick(event, this.hitLinkElement);
    return true;
  }

  private handleElementLinkClick(event: PointerEvent, element: NonDeletedExcalidrawElement): void {
    const down = this.lastPointerDownEvent;
    const up = this.lastPointerUpEvent;
    if (!down || !up) {
      return;
    }
    const dragged = pointDistance(
      pointFrom(down.clientX, down.clientY),
      pointFrom(up.clientX, up.clientY),
    );
    if (dragged > DRAGGING_THRESHOLD) {
      return;
    }
    const downCoords = viewportCoordsToSceneCoords(down, this.state);
    const upCoords = viewportCoordsToSceneCoords(up, this.state);
    if (!this.isHittingLink(element, downCoords) || !this.isHittingLink(element, upCoords)) {
      return;
    }
    if (element.link) {
      this.openElementLink(element, event);
    }
  }

  private isHittingLink(element: NonDeletedExcalidrawElement, point: Coords) {
    return isPointHittingLink(
      element,
      this.scene.getNonDeletedElementsMap(),
      this.state,
      pointFrom<GlobalPoint>(point.x, point.y),
      this.editorInterface.formFactor === "phone",
    );
  }

  /**
   * Tells the host's `onLinkOpen` an element's link is opening; whether it
   * called `preventDefault()`, keeping the editor from opening it.
   */
  public notifyLinkOpen(
    element: NonDeletedExcalidrawElement,
    event: MouseEvent | PointerEvent,
  ): boolean {
    if (!element.link || !this.host.onLinkOpen) {
      return false;
    }
    const customEvent = wrapEvent(EVENT.EXCALIDRAW_LINK, event);
    this.host.onLinkOpen({ ...element, link: normalizeLink(element.link) }, customEvent);
    return customEvent.defaultPrevented;
  }

  /**
   * Opens an element's link, `onLinkOpen` deciding first: a link to an
   * element shows and selects it, another opens in a new tab, or in this one
   * for the page itself.
   */
  public openElementLink(
    element: NonDeletedExcalidrawElement,
    event: MouseEvent | PointerEvent,
  ): void {
    if (!element.link || this.notifyLinkOpen(element, event)) {
      return;
    }
    const url = normalizeLink(element.link);
    if (isElementLink(url)) {
      this.scrollToElementLink(url);
      return;
    }
    const target = isLocalLink(url) ? "_self" : "_blank";
    const opened = this.ownerWindow.open(undefined, target);
    // https://mathiasbynens.github.io/rel-noopener/
    if (opened) {
      opened.opener = null;
      opened.location = url;
    }
  }

  /** Shows and selects the element or group a link to an element names, or says it is gone. */
  public scrollToElementLink(link: string): void {
    const id = parseElementLinkFromURL(link);
    if (!id) {
      return;
    }
    const targets = this.scene
      .getNonDeletedElements()
      .filter((element) => element.id === id || element.groupIds.includes(id));
    if (targets.length === 0) {
      this.setState({ toast: { message: { key: "elementLink.notFound" } } });
      return;
    }
    this.scrollToContent(targets, { fit: "contain" });
    this.selection.select(targets);
  }

  private handleCanvasClick(event: MouseEvent): void {
    if (!this.isInteractionEnabled()) {
      return;
    }
    if (event.button !== POINTER_BUTTON.MAIN) {
      this.lastCompletedCanvasClicks = [];
      return;
    }
    this.lastCompletedCanvasClicks = [
      ...this.lastCompletedCanvasClicks.slice(-1),
      { x: event.clientX, y: event.clientY },
    ];
  }

  private initialPointerDownState(event: PointerEvent): PointerDownState {
    const origin = viewportCoordsToSceneCoords(event, this.state);
    const selectedElements = this.scene.getSelectedElements(this.state);
    const [minX, minY, maxX, maxY] = getCommonBounds(selectedElements);
    const isElbowArrowOnly = selectedElements.findIndex(isElbowArrow) === 0;

    return {
      origin,
      withCmdOrCtrl: event[KEYS.CTRL_OR_CMD],
      originInGrid: tupleToCoors(
        getGridPoint(
          origin.x,
          origin.y,
          event[KEYS.CTRL_OR_CMD] || isElbowArrowOnly ? null : this.getEffectiveGridSize(),
        ),
      ),
      scrollbars: isOverScrollBars(
        this.scrollBars ?? { horizontal: null, vertical: null },
        event.clientX - this.state.offsetLeft,
        event.clientY - this.state.offsetTop,
      ),
      lastCoords: { ...origin },
      originalElements: this.scene
        .getNonDeletedElements()
        .reduce((acc: PointerDownState["originalElements"], element) => {
          acc.set(element.id, deepCopyElement(element));
          return acc;
        }, new Map()),
      resize: {
        handleType: false,
        isResizing: false,
        offset: { x: 0, y: 0 },
        arrowDirection: "origin",
        center: { x: (maxX + minX) / 2, y: (maxY + minY) / 2 },
      },
      hit: {
        element: null,
        allHitElements: [],
        wasAddedToSelection: false,
        cycleTarget: null,
        hasBeenDuplicated: false,
        advancedListMarkers: [],
        editedTextId: this.handedOverTextId,
        arrowLabel: false,
        hasHitCommonBoundingBoxOfSelectedElements:
          this.selection.isHittingCommonBoundingBoxOfSelectedElements(origin, selectedElements),
      },
      drag: {
        hasOccurred: false,
        offset: null,
        origin: { ...origin },
        lastOffset: { x: 0, y: 0 },
        blockDragging: false,
      },
      eventListeners: { onMove: null, onUp: null, onKeyUp: null, onKeyDown: null },
      boxSelection: { hasOccurred: false },
    };
  }

  /** Dragging a scrollbar, when the pointer went down on one. */
  private handleDraggingScrollBar(
    event: PointerEvent,
    pointerDownState: PointerDownState,
  ): boolean {
    if (!(pointerDownState.scrollbars.isOverEither && !this.state.multiElement)) {
      return false;
    }
    this.isDraggingScrollBar = true;
    pointerDownState.lastCoords.x = event.clientX;
    pointerDownState.lastCoords.y = event.clientY;
    const offMove = this.addWindowListener("pointermove", (move) => {
      this.handlePointerMoveOverScrollbars(move, pointerDownState);
    });
    const offUp = this.addWindowListener("pointerup", (up) => {
      this.isDraggingScrollBar = false;
      this.setState({ cursorButton: "up" });
      this.savePointer(up.clientX, up.clientY, "up");
      offMove();
      offUp();
    });
    return true;
  }

  private handlePointerMoveOverScrollbars(
    event: PointerEvent,
    pointerDownState: PointerDownState,
  ): boolean {
    if (pointerDownState.scrollbars.isOverHorizontal) {
      const dx = event.clientX - pointerDownState.lastCoords.x;
      this.translateViewport({
        scrollX:
          this.state.scrollX -
          (dx * (this.scrollBars?.horizontal?.deltaMultiplier ?? 1)) / this.state.zoom.value,
      });
      pointerDownState.lastCoords.x = event.clientX;
      return true;
    }
    if (pointerDownState.scrollbars.isOverVertical) {
      const dy = event.clientY - pointerDownState.lastCoords.y;
      this.translateViewport({
        scrollY:
          this.state.scrollY -
          (dy * (this.scrollBars?.vertical?.deltaMultiplier ?? 1)) / this.state.zoom.value,
      });
      pointerDownState.lastCoords.y = event.clientY;
      return true;
    }
    return false;
  }

  private clearSelectionIfNotUsingSelection(): void {
    if (!isSelectionLikeTool(this.state.activeTool.type)) {
      this.selection.clear();
    }
  }

  private handleFreeDrawElementOnPointerDown(
    event: PointerEvent,
    pointerDownState: PointerDownState,
  ): void {
    const [gridX, gridY] = getGridPoint(pointerDownState.origin.x, pointerDownState.origin.y, null);
    const topLayerFrame = this.getTopLayerFrameAtSceneCoords({ x: gridX, y: gridY });
    const simulatePressure = event.pressure === 0.5;

    const element = newFreeDrawElement({
      type: "freedraw",
      x: gridX,
      y: gridY,
      strokeColor: this.state.currentItemStrokeColor,
      backgroundColor: this.state.currentItemBackgroundColor,
      fillStyle: this.state.currentItemFillStyle,
      strokeWidth: this.getCurrentItemStrokeWidth("freedraw"),
      strokeStyle: this.state.currentItemStrokeStyle,
      roughness: this.state.currentItemRoughness,
      opacity: this.state.currentItemOpacity,
      roundness: null,
      simulatePressure,
      strokeOptions: {
        variability: this.state.currentItemStrokeVariability,
        streamline:
          event.pointerType !== "mouse"
            ? DEFAULT_STROKE_STREAMLINE_PRECISE
            : DEFAULT_STROKE_STREAMLINE,
      },
      locked: false,
      frameId: topLayerFrame ? topLayerFrame.id : null,
      points: [pointFrom<LocalPoint>(0, 0)],
      // pressures matter only to a stroke with real pressure
      pressures: simulatePressure ? [] : [event.pressure],
    });

    this.insertNewElement(element);

    this.setState((prevState) => {
      const nextSelectedElementIds = { ...prevState.selectedElementIds };
      delete nextSelectedElementIds[element.id];
      return {
        selectedElementIds: makeNextSelectedElementIds(nextSelectedElementIds, prevState),
      };
    });
    this.setState({ newElement: element, suggestedBinding: null });
  }

  private handleLinearElementOnPointerDown(
    event: PointerEvent,
    elementType: ExcalidrawLinearElement["type"],
    pointerDownState: PointerDownState,
  ): void {
    if (event.ctrlKey) {
      this.setState({ isBindingEnabled: this.state.bindingPreference !== "enabled" });
    }

    if (this.state.multiElement) {
      const { multiElement, selectedLinearElement } = this.state;
      invariant(selectedLinearElement, "selectedLinearElement is expected to be set");

      // a line whose ends meet closes
      if (multiElement.type === "line" && isPathALoop(multiElement.points, this.state.zoom.value)) {
        this.setState({
          selectedLinearElement: patchLinearEditor(selectedLinearElement, {
            lastCommittedPoint: multiElement.points[multiElement.points.length - 1] ?? null,
            initialState: { ...selectedLinearElement.initialState, lastClickedPoint: -1 },
          }),
        });
        this.actionManager.executeAction(actionFinalize);
        return;
      }

      // an elbow arrow takes its two ends only
      if (isElbowArrow(multiElement) && multiElement.points.length > 1) {
        this.actionManager.executeAction(actionFinalize, {
          event,
          sceneCoords: { x: pointerDownState.origin.x, y: pointerDownState.origin.y },
        } satisfies FinalizeData);
        return;
      }

      const { x: rx, y: ry } = multiElement;
      const { lastCommittedPoint } = selectedLinearElement;
      const sceneCoords = viewportCoordsToSceneCoords(event, this.state);
      const lastPoint = multiElement.points[multiElement.points.length - 1];
      const noBinding: BindingStrategy = { mode: undefined };
      const { start, end } =
        isBindingElement(multiElement) && isBindingEnabled(this.state) && lastPoint
          ? getBindingStrategyForDraggingBindingElementEndpoints(
              multiElement,
              new Map([[multiElement.points.length - 1, { point: lastPoint, isDragging: false }]]),
              sceneCoords.x,
              sceneCoords.y,
              this.scene.getNonDeletedElementsMap(),
              this.scene.getNonDeletedElements(),
              this.state,
              { newArrow: Boolean(this.state.newElement) },
            )
          : { start: noBinding, end: noBinding };

      const elementsMap = this.scene.getNonDeletedElementsMap();
      // both ends on the same element, the end on its outline: done
      const endOutsideSameElement =
        start.mode !== undefined &&
        start.mode !== null &&
        end.mode !== undefined &&
        end.mode !== null &&
        start.element.id === end.element.id &&
        !isPointInElement(end.focusPoint, end.element, elementsMap);
      const boundOutsideFromElsewhere =
        end.mode === "orbit" && multiElement.startBinding?.elementId !== end.element?.id;
      const lastCommittedPointIsInsideCommitZone =
        lastCommittedPoint &&
        pointDistance(
          pointFrom(pointerDownState.origin.x - rx, pointerDownState.origin.y - ry),
          lastCommittedPoint,
        ) < LINE_CONFIRM_THRESHOLD;

      if (
        boundOutsideFromElsewhere ||
        endOutsideSameElement ||
        (multiElement.points.length > 1 && lastCommittedPointIsInsideCommitZone)
      ) {
        this.actionManager.executeAction(actionFinalize, {
          event,
          sceneCoords: { x: pointerDownState.origin.x, y: pointerDownState.origin.y },
        } satisfies FinalizeData);
        return;
      }

      this.setState((prevState) => ({
        selectedElementIds: makeNextSelectedElementIds(
          { ...prevState.selectedElementIds, [multiElement.id]: true },
          prevState,
        ),
      }));
      this.cursor.set(CURSOR_TYPE.POINTER);
      return;
    }

    const [gridX, gridY] = getGridPoint(
      pointerDownState.origin.x,
      pointerDownState.origin.y,
      event[KEYS.CTRL_OR_CMD] ? null : this.getEffectiveGridSize(),
    );
    const topLayerFrame = this.getTopLayerFrameAtSceneCoords({ x: gridX, y: gridY });

    const { currentItemStartArrowhead, currentItemEndArrowhead } = this.state;
    const [startArrowhead, endArrowhead] =
      elementType === "arrow" ? [currentItemStartArrowhead, currentItemEndArrowhead] : [null, null];

    const base = {
      x: gridX,
      y: gridY,
      strokeColor: this.state.currentItemStrokeColor,
      backgroundColor: this.state.currentItemBackgroundColor,
      fillStyle: this.state.currentItemFillStyle,
      strokeWidth: this.getCurrentItemStrokeWidth(elementType),
      strokeStyle: this.state.currentItemStrokeStyle,
      roughness: this.state.currentItemRoughness,
      opacity: this.state.currentItemOpacity,
      locked: false,
      frameId: topLayerFrame ? topLayerFrame.id : null,
    };
    const element =
      elementType === "arrow"
        ? newArrowElement({
            ...base,
            type: elementType,
            roundness:
              this.state.currentItemArrowType === ARROW_TYPE.round
                ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
                : null,
            startArrowhead,
            endArrowhead,
            elbowed: this.state.currentItemArrowType === ARROW_TYPE.elbow,
            fixedSegments: this.state.currentItemArrowType === ARROW_TYPE.elbow ? [] : null,
          })
        : newLinearElement({
            ...base,
            type: elementType,
            roundness:
              this.state.currentItemRoundness === "round"
                ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
                : null,
          });

    const point = pointFrom<GlobalPoint>(pointerDownState.origin.x, pointerDownState.origin.y);
    const elementsMap = this.scene.getNonDeletedElementsMap();
    const boundElement = isBindingEnabled(this.state)
      ? getHoveredElementForBinding(
          point,
          this.scene.getNonDeletedElements(),
          elementsMap,
          this.state.zoom,
        )
      : null;

    this.scene.mutateElement(element, {
      points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(0, 0)],
    });

    this.insertNewElement(element);

    if (isBindingElement(element)) {
      // the first binding, for the binding strategy to start from
      bindOrUnbindBindingElement(
        element,
        new Map([[0, { point: pointFrom<LocalPoint>(0, 0), isDragging: false }]]),
        point[0],
        point[1],
        this.scene,
        this.state,
        {
          newArrow: true,
          altKey: event.altKey,
          initialBinding: true,
          angleLocked: shouldRotateWithDiscreteAngle(event),
        },
      );
    }

    this.setState((prevState) => {
      let linearElementEditor: LinearElementEditor | null = null;
      if (isLinearElement(element)) {
        const editor = new LinearElementEditor(element, this.scene.getNonDeletedElementsMap());
        const endIdx = element.points.length - 1;
        linearElementEditor = patchLinearEditor(editor, {
          selectedPointsIndices: [endIdx],
          initialState: {
            ...editor.initialState,
            arrowStartIsInside: event.altKey,
            lastClickedPoint: endIdx,
            origin: pointFrom<GlobalPoint>(pointerDownState.origin.x, pointerDownState.origin.y),
          },
        });
      }
      return {
        bindMode: "orbit",
        newElement: element,
        suggestedBinding:
          boundElement && isBindingElement(element)
            ? {
                element: boundElement,
                midPoint: getSnapOutlineMidPoint(
                  point,
                  boundElement,
                  elementsMap,
                  this.state.zoom,
                  element,
                ),
              }
            : null,
        selectedElementIds: !this.isToolLocked()
          ? makeNextSelectedElementIds({ [element.id]: true }, prevState)
          : prevState.selectedElementIds,
        selectedLinearElement: linearElementEditor,
      };
    });
  }

  private createGenericElementOnPointerDown(
    elementType: ExcalidrawGenericElement["type"] | "stickynote" | "embeddable",
    pointerDownState: PointerDownState,
  ): void {
    const [gridX, gridY] = getGridPoint(
      pointerDownState.origin.x,
      pointerDownState.origin.y,
      this.lastPointerDownEvent?.[KEYS.CTRL_OR_CMD] ? null : this.getEffectiveGridSize(),
    );
    const topLayerFrame = this.getTopLayerFrameAtSceneCoords({ x: gridX, y: gridY });
    const baseElementAttributes = {
      x: gridX,
      y: gridY,
      strokeColor:
        elementType === "stickynote"
          ? this.state.currentItemStickynoteStrokeColor
          : this.state.currentItemStrokeColor,
      backgroundColor:
        elementType === "stickynote"
          ? this.state.currentItemStickynoteBackgroundColor
          : this.state.currentItemBackgroundColor,
      fillStyle: this.state.currentItemFillStyle,
      strokeWidth: this.getCurrentItemStrokeWidth(elementType),
      strokeStyle: this.state.currentItemStrokeStyle,
      roughness: this.state.currentItemRoughness,
      opacity: this.state.currentItemOpacity,
      roundness: this.getCurrentItemRoundness(elementType),
      locked: false,
      frameId: topLayerFrame ? topLayerFrame.id : null,
    } as const;
    const element =
      elementType === "embeddable"
        ? newEmbeddableElement({ type: "embeddable", ...baseElementAttributes })
        : elementType === "stickynote"
          ? newStickyNoteElement({ type: "stickynote", ...baseElementAttributes })
          : newElement({ type: elementType, ...baseElementAttributes });

    if (element.type === "selection") {
      this.setState({ selectionElement: element });
    } else {
      this.insertNewElement(element);
      this.setState({ multiElement: null, newElement: element });
    }
  }

  private createFrameElementOnPointerDown(
    pointerDownState: PointerDownState,
    type: "frame" | "magicframe",
  ): void {
    const [gridX, gridY] = getGridPoint(
      pointerDownState.origin.x,
      pointerDownState.origin.y,
      this.lastPointerDownEvent?.[KEYS.CTRL_OR_CMD] ? null : this.getEffectiveGridSize(),
    );
    const constructorOpts = {
      x: gridX,
      y: gridY,
      opacity: this.state.currentItemOpacity,
      locked: false,
      ...FRAME_STYLE,
    } as const;
    const frame =
      type === "magicframe"
        ? newMagicFrameElement(constructorOpts)
        : newFrameElement(constructorOpts);
    this.insertNewElement(frame);
    this.setState({ multiElement: null, newElement: frame });
  }

  /** Sizes the element being drawn out, or the selection box, to the pointer. */
  public maybeDragNewGenericElement(
    pointerDownState: PointerDownState,
    event: MouseEvent | KeyboardEvent,
    informMutation = true,
  ): void {
    const { selectionElement } = this.state;
    const pointerCoords = pointerDownState.lastCoords;
    if (selectionElement && pointerDownState.boxSelection.hasOccurred) {
      dragNewElement({
        newElement: selectionElement,
        elementType: this.state.activeTool.type,
        originX: pointerDownState.origin.x,
        originY: pointerDownState.origin.y,
        x: pointerCoords.x,
        y: pointerCoords.y,
        width: Math.abs(pointerDownState.origin.x - pointerCoords.x),
        height: Math.abs(pointerDownState.origin.y - pointerCoords.y),
        shouldMaintainAspectRatio: shouldMaintainAspectRatio(event),
        shouldResizeFromCenter: false,
        scene: this.scene,
        zoom: this.state.zoom.value,
        renderEnvironment: this.renderEnvironment,
        informMutation: false,
      });
      return;
    }

    const newElementBeingDrawn = this.state.newElement;
    if (!newElementBeingDrawn) {
      return;
    }

    if (this.arrowText.maybeDragNewText(newElementBeingDrawn, pointerCoords)) {
      return;
    }

    let [gridX, gridY] = getGridPoint(
      pointerCoords.x,
      pointerCoords.y,
      event[KEYS.CTRL_OR_CMD] ? null : this.getEffectiveGridSize(),
    );

    this.maybeCacheReferenceSnapPoints(event, [newElementBeingDrawn]);

    const { snapOffset, snapLines } = snapNewElement(
      newElementBeingDrawn,
      this,
      event,
      {
        x: pointerDownState.originInGrid.x + (this.state.originSnapOffset?.x ?? 0),
        y: pointerDownState.originInGrid.y + (this.state.originSnapOffset?.y ?? 0),
      },
      {
        x: gridX - pointerDownState.originInGrid.x,
        y: gridY - pointerDownState.originInGrid.y,
      },
      this.scene.getNonDeletedElementsMap(),
    );
    gridX += snapOffset.x;
    gridY += snapOffset.y;
    this.setState({ snapLines });

    if (!isBindingElement(newElementBeingDrawn)) {
      dragNewElement({
        newElement: newElementBeingDrawn,
        elementType: this.state.activeTool.type,
        originX: pointerDownState.originInGrid.x,
        originY: pointerDownState.originInGrid.y,
        x: gridX,
        y: gridY,
        width: Math.abs(pointerDownState.originInGrid.x - gridX),
        height: Math.abs(pointerDownState.originInGrid.y - gridY),
        // images and sticky notes are proportional unless Shift frees them;
        // other shapes are free unless Shift constrains them
        shouldMaintainAspectRatio:
          isImageElement(newElementBeingDrawn) || isStickyNoteElement(newElementBeingDrawn)
            ? !shouldMaintainAspectRatio(event)
            : shouldMaintainAspectRatio(event),
        shouldResizeFromCenter: shouldResizeFromCenter(event),
        zoom: this.state.zoom.value,
        scene: this.scene,
        renderEnvironment: this.renderEnvironment,
        widthAspectRatio: null,
        originOffset: this.state.originSnapOffset,
        informMutation,
      });
    }

    this.setState({ newElement: newElementBeingDrawn });
  }

  private onPointerMoveFromPointerDownHandler(
    pointerDownState: PointerDownState,
    event: PointerEvent,
  ): void {
    const pointerCoords = viewportCoordsToSceneCoords(event, this.state);

    if (this.state.activeLockedId) {
      this.setState({ activeLockedId: null });
    }

    const linear = this.state.selectedLinearElement;
    if (linear?.elbowed && linear.initialState.segmentMidpoint.index) {
      const [gridX, gridY] = getGridPoint(
        pointerCoords.x,
        pointerCoords.y,
        event[KEYS.CTRL_OR_CMD] ? null : this.getEffectiveGridSize(),
      );
      let index = linear.initialState.segmentMidpoint.index;
      if (index < 0) {
        const nextCoords = LinearElementEditor.getSegmentMidpointHitCoords(
          patchLinearEditor(linear, { segmentMidPointHoveredCoords: null }),
          { x: gridX, y: gridY },
          this.state,
          this.scene.getNonDeletedElementsMap(),
        );
        index = nextCoords
          ? LinearElementEditor.getSegmentMidPointIndex(
              linear,
              this.state,
              nextCoords,
              this.scene.getNonDeletedElementsMap(),
            )
          : -1;
      }
      const ret = LinearElementEditor.moveFixedSegment(linear, index, gridX, gridY, this.scene);
      this.setState({
        selectedLinearElement: patchLinearEditor(linear, {
          isDragging: true,
          segmentMidPointHoveredCoords: ret.segmentMidPointHoveredCoords,
          initialState: ret.initialState,
        }),
      });
      return;
    }

    // set here rather than on pointer down, once the selection has settled
    if (pointerDownState.drag.offset === null) {
      pointerDownState.drag.offset = tupleToCoors(
        getDragOffsetXY(
          this.scene.getSelectedElements(this.state),
          pointerDownState.origin.x,
          pointerDownState.origin.y,
        ),
      );
    }

    if (this.handlePointerMoveOverScrollbars(event, pointerDownState)) {
      return;
    }

    if (this.textTool.handlePointerMove(event, pointerDownState)) {
      return;
    }

    if (isEraserActive(this.state)) {
      this.handleEraser(event, pointerCoords);
      return;
    }

    if (this.state.activeTool.type === "laser") {
      this.laserTrails.addPointToPath(pointerCoords.x, pointerCoords.y);
    }

    if (this.drawShape.handlePointerMove(pointerCoords)) {
      return;
    }

    const [gridX, gridY] = getGridPoint(
      pointerCoords.x,
      pointerCoords.y,
      event[KEYS.CTRL_OR_CMD] ? null : this.getEffectiveGridSize(),
    );

    if (pointerDownState.resize.isResizing) {
      pointerDownState.lastCoords.x = pointerCoords.x;
      pointerDownState.lastCoords.y = pointerCoords.y;
      if (this.selectionTool.maybeHandleResize(pointerDownState, event)) {
        return;
      }
    }
    const elementsMap = this.scene.getNonDeletedElementsMap();

    if (this.state.selectedLinearElement) {
      const linearElementEditor = this.state.selectedLinearElement;

      if (linearElementEditor.draggedFocusPointBinding) {
        handleFocusPointDrag(
          linearElementEditor,
          elementsMap,
          pointerCoords,
          this.scene,
          this.state,
          this.getEffectiveGridSize(),
          event.altKey,
        );
        this.setState({
          selectedLinearElement: patchLinearEditor(linearElementEditor, {
            isDragging: false,
            selectedPointsIndices: [],
            initialState: { ...linearElementEditor.initialState, lastClickedPoint: -1 },
          }),
        });
        return;
      }

      if (this.maybeDragArrowLabel(linearElementEditor, pointerDownState, pointerCoords)) {
        return;
      }

      if (
        LinearElementEditor.shouldAddMidpoint(
          linearElementEditor,
          pointerCoords,
          this.state,
          elementsMap,
        )
      ) {
        const ret = LinearElementEditor.addMidpoint(
          linearElementEditor,
          pointerCoords,
          this.elementApp,
          !event[KEYS.CTRL_OR_CMD],
          this.scene,
        );
        if (!ret) {
          return;
        }
        if (this.state.selectedLinearElement) {
          this.setState({
            selectedLinearElement: patchLinearEditor(this.state.selectedLinearElement, {
              initialState: ret.pointerDownState,
              selectedPointsIndices: ret.selectedPointsIndices,
              segmentMidPointHoveredCoords: null,
              isDragging: true,
            }),
          });
        }
        return;
      } else if (
        linearElementEditor.initialState.segmentMidpoint.value !== null &&
        !linearElementEditor.initialState.segmentMidpoint.added
      ) {
        return;
      } else if (linearElementEditor.initialState.lastClickedPoint > -1) {
        const element = LinearElementEditor.getElement(linearElementEditor.elementId, elementsMap);
        if (element?.isDeleted) {
          return;
        }

        const newState = LinearElementEditor.handlePointDragging(
          event,
          this.elementApp,
          pointerCoords.x,
          pointerCoords.y,
          linearElementEditor,
        );

        if (newState) {
          pointerDownState.lastCoords.x = pointerCoords.x;
          pointerDownState.lastCoords.y = pointerCoords.y;
          pointerDownState.drag.hasOccurred = true;
          this.setState(newState);
          return;
        }
      }
    }

    if (
      this.selectionTool.handleSelectionDragOnPointerMove(event, pointerDownState, pointerCoords)
    ) {
      return;
    }

    if (this.state.selectionElement) {
      pointerDownState.lastCoords.x = pointerCoords.x;
      pointerDownState.lastCoords.y = pointerCoords.y;
      if (event.altKey) {
        // alt turns the box into a lasso
        this.setActiveTool(
          { type: "lasso", fromSelection: true },
          { keepSelection: event.shiftKey },
        );
        this.lassoTrail.startPath(
          pointerDownState.origin.x,
          pointerDownState.origin.y,
          event.shiftKey,
        );
        this.setState({ selectionElement: null });
        return;
      }
      this.maybeDragNewGenericElement(pointerDownState, event);
    } else if (this.state.activeTool.type === "lasso") {
      if (!event.altKey && this.state.activeTool.fromSelection) {
        // letting go of alt turns it back into a box
        this.setActiveTool({ type: "selection" });
        this.createGenericElementOnPointerDown("selection", pointerDownState);
        pointerDownState.lastCoords.x = pointerCoords.x;
        pointerDownState.lastCoords.y = pointerCoords.y;
        this.maybeDragNewGenericElement(pointerDownState, event);
        this.lassoTrail.endPath();
      } else {
        this.lassoTrail.addPointToLasso(pointerCoords.x, pointerCoords.y, event.shiftKey);
      }
    } else {
      // read on every move: the state changes under the drag
      const newElementBeingDrawn = this.state.newElement;
      if (!newElementBeingDrawn) {
        return;
      }

      if (newElementBeingDrawn.type === "freedraw") {
        const { points } = newElementBeingDrawn;
        const dx = pointerCoords.x - newElementBeingDrawn.x;
        const dy = pointerCoords.y - newElementBeingDrawn.y;
        const lastPoint = points[points.length - 1];
        const discardPoint = lastPoint !== undefined && lastPoint[0] === dx && lastPoint[1] === dy;

        if (!discardPoint) {
          const pressures = newElementBeingDrawn.simulatePressure
            ? newElementBeingDrawn.pressures
            : [...newElementBeingDrawn.pressures, event.pressure];
          this.scene.mutateElement(
            newElementBeingDrawn,
            { points: [...points, pointFrom<LocalPoint>(dx, dy)], pressures },
            { informMutation: false, isDragging: false },
          );
          this.setState({ newElement: newElementBeingDrawn });
        }
      } else if (isLinearElement(newElementBeingDrawn) && !newElementBeingDrawn.isDeleted) {
        pointerDownState.drag.hasOccurred = true;
        const { points } = newElementBeingDrawn;
        invariant(points.length > 1, "Do not create linear elements with less than 2 points");

        let linearElementEditor = this.state.selectedLinearElement;
        if (!linearElementEditor || linearElementEditor.elementId !== newElementBeingDrawn.id) {
          linearElementEditor = new LinearElementEditor(
            newElementBeingDrawn,
            this.scene.getNonDeletedElementsMap(),
          );
        }
        if (
          linearElementEditor.initialState.lastClickedPoint < 0 ||
          linearElementEditor.initialState.lastClickedPoint >= points.length
        ) {
          linearElementEditor = patchLinearEditor(linearElementEditor, {
            selectedPointsIndices: [points.length - 1],
            initialState: {
              ...linearElementEditor.initialState,
              prevSelectedPointsIndices: null,
              lastClickedPoint: points.length - 1,
            },
            hoverPointIndex: points.length - 1,
          });
        }
        this.setState({
          newElement: newElementBeingDrawn,
          ...LinearElementEditor.handlePointDragging(
            event,
            this.elementApp,
            gridX,
            gridY,
            linearElementEditor,
          ),
        });
      } else {
        pointerDownState.lastCoords.x = pointerCoords.x;
        pointerDownState.lastCoords.y = pointerCoords.y;
        this.maybeDragNewGenericElement(pointerDownState, event, false);
      }
    }

    this.selectionTool.handleBoxSelectionOnPointerMove(event, pointerDownState);
  }

  /** Dragging a label along its arrow, when the pointer went down on it. */
  private maybeDragArrowLabel(
    linearElementEditor: LinearElementEditor,
    pointerDownState: PointerDownState,
    pointerCoords: Coords,
  ): boolean {
    if (!pointerDownState.hit.arrowLabel) {
      return false;
    }
    this.cursor.set(CURSOR_TYPE.GRABBING);
    if (
      linearElementEditor.isDragging ||
      pointDistance(
        pointFrom(pointerDownState.origin.x, pointerDownState.origin.y),
        pointFrom(pointerCoords.x, pointerCoords.y),
      ) >=
        DRAGGING_THRESHOLD / this.state.zoom.value
    ) {
      const updatedEditor = LinearElementEditor.handleBoundTextDragging(
        linearElementEditor,
        this.scene,
        pointerCoords.x,
        pointerCoords.y,
      );
      if (updatedEditor) {
        pointerDownState.drag.hasOccurred = true;
        this.setState({ selectedLinearElement: updatedEditor });
      }
    }
    return true;
  }

  private onPointerUpFromPointerDownHandler(
    pointerDownState: PointerDownState,
    childEvent: PointerEvent,
  ): void {
    const elementsMap = this.scene.getNonDeletedElementsMap();

    this.removePointer(childEvent);
    pointerDownState.drag.blockDragging = false;

    // only a genuine pointer up of the tool pours the fill its press armed
    if (childEvent.type === "pointerup" && this.state.activeTool.type === "bucketfill") {
      this.bucketFill.handlePointerUp();
    } else {
      this.bucketFill.cancel();
    }

    this.textTool.handlePointerUp(childEvent, pointerDownState);

    if (pointerDownState.hit.hasBeenDuplicated) {
      // a replay by the missing-pointer-up cleanup edits nothing
      commitDraggedDuplicates(this, pointerDownState, {
        editText: childEvent.type === "pointerup",
      });
    }

    const {
      newElement: newElementAtUp,
      resizingElement,
      croppingElementId,
      multiElement,
      activeTool,
      isResizing,
      isRotating,
      isCropping,
    } = this.state;

    // the state as the pointer went up: Excalidraw reads it through the
    // pointer up, which resets it only once its handler is done
    const stateAtUp = this.state;
    this.activeResizeHandle = null;
    this.setState((prevState) => ({
      isResizing: false,
      isRotating: false,
      isCropping: false,
      resizingElement: null,
      selectionElement: null,
      frameToHighlight: null,
      elementsToHighlight: null,
      cursorButton: "up",
      snapLines: updateStable(prevState.snapLines, []),
      originSnapOffset: null,
    }));

    // the tool may have changed mid-drag: the lasso always ends
    this.lassoTrail.endPath();

    SnapCache.setReferenceSnapPoints(null);
    SnapCache.setVisibleGaps(null);
    this.savePointer(childEvent.clientX, childEvent.clientY, "up");

    this.host.onPointerUp?.(activeTool, pointerDownState);
    this.pointerUpEmitter.trigger(this.state.activeTool, pointerDownState, childEvent);

    const hitElements = pointerDownState.hit.allHitElements;
    const sceneCoords = viewportCoordsToSceneCoords(
      { clientX: childEvent.clientX, clientY: childEvent.clientY },
      this.state,
    );

    // a click on a locked element marks it, for unlocking
    if (
      this.state.activeTool.type === "selection" &&
      !pointerDownState.boxSelection.hasOccurred &&
      !pointerDownState.resize.isResizing &&
      !hitElements.some((el) => this.state.selectedElementIds[el.id])
    ) {
      const hitLockedElement = this.getElementAtPosition(sceneCoords.x, sceneCoords.y, {
        includeLockedElements: true,
      });
      if (!this.text.isEditingTextContent()) {
        this.store.scheduleCapture();
      }
      this.setState({
        activeLockedId: hitLockedElement?.locked
          ? hitLockedElement.groupIds.length > 0
            ? (hitLockedElement.groupIds.at(-1) ?? "")
            : hitLockedElement.id
          : null,
      });
    } else {
      this.setState({ activeLockedId: null });
    }

    this.setState({ selectedElementsAreBeingDragged: false, bindMode: "orbit" });

    if (pointerDownState.drag.hasOccurred && pointerDownState.hit.element?.id) {
      const element = elementsMap.get(pointerDownState.hit.element.id);
      if (isBindableElement(element)) {
        // elbow arrows moved indirectly are normalized
        for (const bound of element.boundElements ?? []) {
          if (bound.type !== "arrow") continue;
          const arrow = elementsMap.get(bound.id);
          if (arrow && isElbowArrow(arrow)) {
            this.scene.mutateElement(arrow, {});
          }
        }
      }
    }

    // the end of dragging a line editor's point: may close a loop, and binds
    if (
      this.state.selectedLinearElement?.isEditing &&
      !this.state.newElement &&
      this.state.selectedLinearElement.draggedFocusPointBinding === null
    ) {
      if (
        !pointerDownState.boxSelection.hasOccurred &&
        pointerDownState.hit?.element?.id !== this.state.selectedLinearElement.elementId
      ) {
        this.actionManager.executeAction(actionFinalize);
      } else {
        const editingLinearElement = LinearElementEditor.handlePointerUp(
          childEvent,
          this.state.selectedLinearElement,
          this.state,
          this.scene,
        );
        this.actionManager.executeAction(actionFinalize, {
          event: childEvent,
          sceneCoords,
          hitBoundText: pointerDownState.hit.arrowLabel,
        } satisfies FinalizeData);
        if (editingLinearElement !== this.state.selectedLinearElement) {
          this.setState({ selectedLinearElement: editingLinearElement, suggestedBinding: null });
        }
      }
    } else if (this.state.selectedLinearElement) {
      // elbow arrows lose their close parallel segments
      if (this.state.selectedLinearElement.elbowed) {
        const element = LinearElementEditor.getElement(
          this.state.selectedLinearElement.elementId,
          this.scene.getNonDeletedElementsMap(),
        );
        if (element) {
          this.scene.mutateElement(element as ExcalidrawElbowArrowElement, {});
        }
      }

      if (this.state.selectedLinearElement.draggedFocusPointBinding) {
        handleFocusPointPointerUp(this.state.selectedLinearElement, this.scene);
        this.setState({
          selectedLinearElement: patchLinearEditor(this.state.selectedLinearElement, {
            draggedFocusPointBinding: null,
            initialState: {
              ...this.state.selectedLinearElement.initialState,
              arrowOtherEndpointInitialBinding: null,
            },
          }),
        });
      } else if (pointerDownState.hit?.element?.id !== this.state.selectedLinearElement.elementId) {
        // no line handles with more than one element selected
        if (this.scene.getSelectedElements(this.state).length > 1) {
          this.setState({ selectedLinearElement: null });
        }
      } else if (this.state.selectedLinearElement.isDragging) {
        this.setState({
          selectedLinearElement: patchLinearEditor(this.state.selectedLinearElement, {
            isDragging: false,
          }),
        });
        this.actionManager.executeAction(actionFinalize, {
          event: childEvent,
          sceneCoords,
          hitBoundText: pointerDownState.hit.arrowLabel,
        } satisfies FinalizeData);
      }

      const current = this.state;
      if (
        current.newElement &&
        current.multiElement &&
        isLinearElement(current.newElement) &&
        current.selectedLinearElement
      ) {
        this.setState({
          selectedLinearElement: patchLinearEditor(current.selectedLinearElement, {
            lastCommittedPoint:
              current.multiElement.points[current.multiElement.points.length - 1] ?? null,
          }),
        });
      }
    }

    if (newElementAtUp?.type === "freedraw") {
      const pointerCoords = viewportCoordsToSceneCoords(childEvent, this.state);
      const { points } = newElementAtUp;
      let dx = pointerCoords.x - newElementAtUp.x;
      let dy = pointerCoords.y - newElementAtUp.y;
      // a dot is not invisibly small
      const first = points[0];
      if (first && dx === first[0] && dy === first[1]) {
        dy += 0.0001;
        dx += 0.0001;
      }
      const pressures = newElementAtUp.simulatePressure
        ? []
        : [...newElementAtUp.pressures, childEvent.pressure];
      this.scene.mutateElement(newElementAtUp, {
        points: [...points, pointFrom<LocalPoint>(dx, dy)],
        pressures,
      });
      this.actionManager.executeAction(actionFinalize);
      return;
    }

    // the autoshape tool's preview is not in the scene: `actionFinalize` commits the sketch
    if (isLinearElement(newElementAtUp) && activeTool.type !== "autoshape") {
      const pointerCoords = viewportCoordsToSceneCoords(childEvent, this.state);
      const dragDistance =
        pointDistance(
          pointFrom(pointerCoords.x, pointerCoords.y),
          pointFrom(pointerDownState.origin.x, pointerDownState.origin.y),
        ) * this.state.zoom.value;

      if (
        (!pointerDownState.drag.hasOccurred || dragDistance < MINIMUM_ARROW_SIZE) &&
        !multiElement
      ) {
        if (this.editorInterface.isTouchScreen) {
          const FIXED_DELTA_X = Math.min((this.state.width * 0.7) / this.state.zoom.value, 100);
          this.scene.mutateElement(
            newElementAtUp,
            {
              x: newElementAtUp.x - FIXED_DELTA_X / 2,
              points: [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(FIXED_DELTA_X, 0)],
            },
            { informMutation: false, isDragging: false },
          );
          this.actionManager.executeAction(actionFinalize);
        } else {
          // moving out of the commit zone adds the next point
          this.setState({ multiElement: newElementAtUp, newElement: newElementAtUp });
        }
      } else if (pointerDownState.drag.hasOccurred && !multiElement) {
        this.store.scheduleCapture();
        this.actionManager.executeAction(actionFinalize, {
          event: childEvent,
          sceneCoords,
        } satisfies FinalizeData);
        this.setState({ suggestedBinding: null });
        if (!this.isToolLocked()) {
          this.setState(
            (prevState) => ({
              newElement: null,
              activeTool: updateActiveTool(prevState, {
                type: prevState.preferredSelectionTool.type,
              }),
              selectedElementIds: makeNextSelectedElementIds(
                { ...prevState.selectedElementIds, [newElementAtUp.id]: true },
                prevState,
              ),
              selectedLinearElement: new LinearElementEditor(
                newElementAtUp,
                this.scene.getNonDeletedElementsMap(),
              ),
            }),
            () => this.cursor.reset(),
          );
        } else {
          this.setState({ newElement: null });
        }
        this.scene.triggerUpdate();
      }
      return;
    }

    if (isTextElement(newElementAtUp)) {
      const minWidth = getMinTextElementWidth(
        getFontString({ fontSize: newElementAtUp.fontSize, fontFamily: newElementAtUp.fontFamily }),
        newElementAtUp.lineHeight,
        this.renderEnvironment,
      );
      // too narrow to have been sized: it grows with its content
      if (newElementAtUp.width < minWidth) {
        this.scene.mutateElement(newElementAtUp, { autoResize: true });
      }
      this.cursor.reset();
      this.text.handleTextWysiwyg(newElementAtUp, { isExistingElement: true });
    }

    if (newElementAtUp && isStickyNoteElement(newElementAtUp)) {
      // under the drag threshold a click: the default square, centred on the
      // pointer; a drag keeps its size, snapped up to the minimum now, growing
      // away from where it started as the drag did
      const zoom = this.state.zoom.value;
      const isClick =
        newElementAtUp.width * zoom < DRAGGING_THRESHOLD &&
        newElementAtUp.height * zoom < DRAGGING_THRESHOLD;
      let nextGeometry;
      if (isClick) {
        const size = DEFAULT_STICKY_NOTE_SIZE;
        const [x, y] = getGridPoint(
          pointerDownState.origin.x - size / 2,
          pointerDownState.origin.y - size / 2,
          childEvent[KEYS.CTRL_OR_CMD] ? null : this.getEffectiveGridSize(),
        );
        nextGeometry = { x, y, width: size, height: size };
      } else {
        // a line at the font's ceiling must fit, or the first keystroke grows it
        const minSize = getStickyNoteMinSize({
          fontSize: this.state.currentItemFontSize,
          fontFamily: this.state.currentItemFontFamily,
        });
        let width = Math.max(newElementAtUp.width, minSize.width);
        let height = Math.max(newElementAtUp.height, minSize.height);
        if (!shouldMaintainAspectRatio(childEvent)) {
          // a plain drag is proportional (Shift frees it)
          width = height = Math.max(width, height);
        }
        const { originInGrid } = pointerDownState;
        nextGeometry = {
          x: newElementAtUp.x < originInGrid.x ? originInGrid.x - width : newElementAtUp.x,
          y: newElementAtUp.y < originInGrid.y ? originInGrid.y - height : newElementAtUp.y,
          width,
          height,
        };
      }
      this.scene.mutateElement(
        newElementAtUp,
        { ...nextGeometry, baseHeight: nextGeometry.height },
        { informMutation: false, isDragging: false },
      );
      this.store.scheduleCapture();
      this.scene.triggerUpdate();
      if (activeTool.locked) {
        this.setState((prevState) => ({
          newElement: null,
          selectedElementIds: makeNextSelectedElementIds({}, prevState),
        }));
        this.cursor.applyForTool();
        return;
      }
      this.cursor.reset();
      this.setState({
        newElement: null,
        activeTool: updateActiveTool(this.state, { type: this.state.preferredSelectionTool.type }),
      });
      this.text.startTextEditing({
        sceneX: newElementAtUp.x + newElementAtUp.width / 2,
        sceneY: newElementAtUp.y + newElementAtUp.height / 2,
        container: newElementAtUp,
      });
      return;
    }

    if (
      activeTool.type !== "selection" &&
      activeTool.type !== "autoshape" &&
      newElementAtUp &&
      isInvisiblySmallElement(newElementAtUp)
    ) {
      // a click without a drag leaves nothing, and nothing for undo
      this.updateScene({
        elements: this.scene
          .getElementsIncludingDeleted()
          .filter((el) => el.id !== newElementAtUp.id),
        appState: { newElement: null },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      return;
    }

    if (isFrameLikeElement(newElementAtUp)) {
      // a new frame takes in what it was drawn around
      const elementsInsideFrame = getElementsInNewFrame(
        this.scene.getElementsIncludingDeleted(),
        newElementAtUp,
        this.scene.getNonDeletedElementsMap(),
      );
      this.scene.replaceAllElements(
        addElementsToFrame(
          this.scene.getElementsMapIncludingDeleted(),
          elementsInsideFrame,
          newElementAtUp,
        ),
      );
    }

    if (newElementAtUp) {
      this.scene.mutateElement(newElementAtUp, getNormalizedDimensions(newElementAtUp), {
        informMutation: false,
        isDragging: false,
      });
      this.scene.triggerUpdate();
    }

    if (pointerDownState.drag.hasOccurred) {
      const linear = this.state.selectedLinearElement;
      if (linear?.isDragging) {
        // a line dragged out of its frame leaves it
        const linearElement = this.scene.getElement(linear.elementId);
        if (linearElement?.frameId) {
          const frame = getContainingFrame(linearElement, elementsMap);
          if (
            frame &&
            !elementOverlapsWithFrame(linearElement, frame, this.scene.getNonDeletedElementsMap())
          ) {
            this.scene.mutateElement(linearElement, { groupIds: [] });
            removeElementsFromFrame([linearElement], this.scene.getNonDeletedElementsMap());
            this.scene.triggerUpdate();
          }
        }
      } else {
        this.selectionTool.handleSelectionDragOnPointerUp(childEvent, stateAtUp);
      }
    }

    if (resizingElement) {
      this.store.scheduleCapture();
    }

    if (resizingElement && isInvisiblySmallElement(resizingElement)) {
      this.updateScene({
        elements: this.scene
          .getElementsIncludingDeleted()
          .filter((el) => el.id !== resizingElement.id),
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }

    // frame membership after resizing frames or their children
    if (pointerDownState.resize.isResizing) {
      let nextElements = updateFrameMembershipOfSelectedElements(
        this.scene.getElementsIncludingDeleted(),
        this.state,
        this.elementApp,
      );
      for (const frame of this.scene.getSelectedElements(this.state).filter(isFrameLikeElement)) {
        nextElements = replaceAllElementsInFrame(
          nextElements,
          getElementsInResizingFrame(
            this.scene.getElementsIncludingDeleted(),
            frame,
            this.state,
            elementsMap,
          ),
          frame,
        );
      }
      this.scene.replaceAllElements(nextElements);
    }

    const hitElement = pointerDownState.hit.element;
    if (
      this.state.selectedLinearElement?.elementId !== hitElement?.id &&
      isLinearElement(hitElement)
    ) {
      if (this.scene.getSelectedElements(this.state).length === 1) {
        this.setState({
          selectedLinearElement: new LinearElementEditor(
            hitElement,
            this.scene.getNonDeletedElementsMap(),
          ),
        });
      }
    }

    // a click outside the image being cropped ends the crop
    if (
      !croppingElementId ||
      (!hitElement && !isCropping && !pointerDownState.resize.handleType) ||
      (hitElement && hitElement.id !== croppingElementId)
    ) {
      this.finishImageCropping();
    }

    const pointerStart = this.lastPointerDownEvent;
    const pointerEnd = this.lastPointerUpEvent ?? this.lastPointerMoveEvent;
    if (isEraserActive(this.state) && pointerStart && pointerEnd) {
      this.eraserTrail.endPath();
      const draggedDistance = pointDistance(
        pointFrom(pointerStart.clientX, pointerStart.clientY),
        pointFrom(pointerEnd.clientX, pointerEnd.clientY),
      );
      // a click erases what it is on
      if (draggedDistance === 0) {
        const scenePointer = viewportCoordsToSceneCoords(
          { clientX: pointerEnd.clientX, clientY: pointerEnd.clientY },
          this.state,
        );
        for (const hit of this.getElementsAtPosition(scenePointer.x, scenePointer.y)) {
          this.elementsPendingErasure.add(hit.id);
        }
      }
      this.eraseElements();
      return;
    } else if (this.elementsPendingErasure.size) {
      this.restoreReadyToEraseElements();
    }

    if (this.selectionTool.handleSelectionOnPointerUp(childEvent, pointerDownState, elementsMap)) {
      return;
    }

    const selectedTextEditingContainer = this.text.getSelectedTextEditingContainerAtPosition(
      hitElement,
      sceneCoords,
    );
    if (
      activeTool.type === this.state.preferredSelectionTool.type &&
      !this.state.editingTextElement &&
      !pointerDownState.drag.hasOccurred &&
      !pointerDownState.hit.wasAddedToSelection &&
      !childEvent.shiftKey &&
      !childEvent[KEYS.CTRL_OR_CMD] &&
      !childEvent.altKey &&
      childEvent.pointerType !== "touch" &&
      hitElement &&
      ((isTextElement(hitElement) &&
        this.state.selectedElementIds[hitElement.id] &&
        this.scene.getSelectedElements(this.state).length === 1) ||
        selectedTextEditingContainer)
    ) {
      // a click on the selected text, or on a selected shape's label, edits it
      // with the caret where it was clicked
      this.text.startTextEditing({
        sceneX: sceneCoords.x,
        sceneY: sceneCoords.y,
        container: selectedTextEditingContainer,
        initialCaretSceneCoords: this.lastPointerUpIsDoubleClick ? undefined : sceneCoords,
      });
      return;
    }

    if (!this.isToolLocked() && activeTool.type !== "freedraw" && newElementAtUp) {
      this.setState((prevState) => ({
        selectedElementIds: makeNextSelectedElementIds(
          { ...prevState.selectedElementIds, [newElementAtUp.id]: true },
          prevState,
        ),
        showHyperlinkPopup:
          isEmbeddableElement(newElementAtUp) && !newElementAtUp.link
            ? "editor"
            : prevState.showHyperlinkPopup,
      }));
    }

    if (
      !this.text.isEditingTextContent() &&
      (activeTool.type !== "selection" ||
        this.scene.getSelectedElements(this.state).length > 0 ||
        !isShallowEqual(this.state.previousSelectedElementIds, this.state.selectedElementIds))
    ) {
      this.store.scheduleCapture();
    }

    if (
      (pointerDownState.drag.hasOccurred && !this.state.selectedLinearElement) ||
      isResizing ||
      isRotating
    ) {
      // only arrows bind, by their ends
      bindOrUnbindBindingElements(
        this.scene.getSelectedElements(this.state).filter(isArrowElement),
        this.scene,
        this.state,
      );
    }

    if (activeTool.type === "laser") {
      this.laserTrails.endPath();
      return;
    }

    if (activeTool.type === "autoshape") {
      this.actionManager.executeAction(actionFinalize);
      return;
    }

    if (
      // only a genuine pointer up is a click of the tool, which reverts it
      childEvent.type === "pointerup" &&
      !this.isToolLocked() &&
      activeTool.type !== "freedraw" &&
      // the bucket stays for the next region, locked or not
      activeTool.type !== "bucketfill" &&
      // a lasso reverts only when it came from the selection tool's alt
      (activeTool.type !== "lasso" || activeTool.fromSelection)
    ) {
      this.setState(
        (prevState) => ({
          newElement: null,
          suggestedBinding: null,
          activeTool: updateActiveTool(prevState, { type: prevState.preferredSelectionTool.type }),
        }),
        () => this.cursor.reset(),
      );
    } else {
      this.setState({ newElement: null, suggestedBinding: null });
    }
  }

  /** The hover: the cursor, line handles, binding suggestions, and the line being drawn point by point. */
  private handleCanvasPointerMove(event: PointerEvent): void {
    if (!this.isInteractionEnabled()) {
      if (this.isToolSupported(this.state.activeTool.type)) {
        // a presenter's cursor stays with the others between laser strokes
        this.savePointer(event.clientX, event.clientY, this.state.cursorButton);
      }
      if (this.isNavigationEnabled()) {
        this.updateMultiTouchGesture(event);
      }
      if ((this.isLinksEnabled() || this.isEmbedsEnabled()) && this.panTeardown === null) {
        this.handleInteractiveContentPointerMove(event);
      }
      if (!this.isToolSupported(this.state.activeTool.type)) {
        return;
      }
    }
    this.savePointer(event.clientX, event.clientY, this.state.cursorButton);
    this.lastPointerMoveEvent = event;
    this.lastPosition = { x: event.clientX, y: event.clientY };
    const scenePointer = viewportCoordsToSceneCoords(event, this.state);
    const { x: scenePointerX, y: scenePointerY } = scenePointer;
    this.lastPointerMoveCoords = { x: scenePointerX, y: scenePointerY };

    this.updateMultiTouchGesture(event);

    if (
      this.spaceHeld ||
      this.panTeardown !== null ||
      this.isDraggingScrollBar ||
      isHandToolActive(this.state)
    ) {
      return;
    }

    const isOverScrollBar = isOverScrollBars(
      this.scrollBars ?? { horizontal: null, vertical: null },
      event.clientX - this.state.offsetLeft,
      event.clientY - this.state.offsetTop,
    ).isOverEither;
    if (
      !this.state.newElement &&
      !this.state.selectionElement &&
      !this.state.selectedElementsAreBeingDragged &&
      !this.state.multiElement
    ) {
      if (isOverScrollBar) {
        this.cursor.set(CURSOR_TYPE.AUTO);
      } else {
        this.cursor.applyForTool();
      }
    }

    if (
      !this.state.newElement &&
      !this.state.multiElement &&
      !this.state.selectionElement &&
      !this.state.selectedElementsAreBeingDragged
    ) {
      this.updateFrameToHighlight(
        !isOverScrollBar && isEligibleFrameChildType(this.state.activeTool.type)
          ? this.getTopLayerFrameAtSceneCoords(scenePointer)
          : null,
      );
    }

    const textToolTarget = this.textTool.updateHover(scenePointer, event, isOverScrollBar);

    if (!this.state.newElement && isActiveToolNonLinearSnappable(this.state.activeTool.type)) {
      // where a shape would start, snapped to the others
      const { originOffset, snapLines } = getSnapLinesAtPointer(
        this.scene.getNonDeletedElements(),
        this,
        { x: scenePointerX, y: scenePointerY },
        event,
        this.scene.getNonDeletedElementsMap(),
      );
      this.setState((prevState) => {
        const nextSnapLines = updateStable(prevState.snapLines, snapLines);
        const nextOriginOffset = prevState.originSnapOffset
          ? updateStable(prevState.originSnapOffset, originOffset)
          : originOffset;
        if (
          prevState.snapLines === nextSnapLines &&
          prevState.originSnapOffset === nextOriginOffset
        ) {
          return null;
        }
        return { snapLines: nextSnapLines, originSnapOffset: nextOriginOffset };
      });
    } else if (
      !this.state.newElement &&
      !this.state.selectedElementsAreBeingDragged &&
      !this.state.selectionElement &&
      this.state.snapLines.length
    ) {
      this.setState({ snapLines: [] });
    }

    if (
      this.state.selectedLinearElement?.isEditing &&
      !this.state.selectedLinearElement.isDragging
    ) {
      const editingLinearElement = this.state.newElement
        ? null
        : LinearElementEditor.handlePointerMoveInEditMode(
            event as unknown as ReactCanvasPointerEvent,
            scenePointerX,
            scenePointerY,
            this.elementApp,
          );
      if (editingLinearElement && editingLinearElement !== this.state.selectedLinearElement) {
        this.setState({ selectedLinearElement: editingLinearElement });
      }
    }

    if (isBindingElementType(this.state.activeTool.type)) {
      // a binding suggestion while hovering with the arrow tool, or between
      // the points of a line drawn by clicks
      if (!this.state.newElement && isBindingEnabled(this.state)) {
        const globalPoint = pointFrom<GlobalPoint>(scenePointerX, scenePointerY);
        const elementsMap = this.scene.getNonDeletedElementsMap();
        const hoveredElement = getHoveredElementForBinding(
          globalPoint,
          this.scene.getNonDeletedElements(),
          elementsMap,
          this.state.zoom,
        );
        if (hoveredElement) {
          this.setState({
            suggestedBinding: {
              element: hoveredElement,
              midPoint: getSnapOutlineMidPoint(
                globalPoint,
                hoveredElement,
                elementsMap,
                this.state.zoom,
                { elbowed: this.state.currentItemArrowType === ARROW_TYPE.elbow },
              ),
            },
          });
        } else if (this.state.suggestedBinding) {
          this.setState({ suggestedBinding: null });
        }
      }
    }

    if (this.state.multiElement && this.state.selectedLinearElement) {
      this.handleMultiElementPointerMove(event, scenePointerX, scenePointerY);
      return;
    }

    if (this.state.activeTool.type === "arrow" && !this.state.newElement) {
      const point = pointFrom<GlobalPoint>(scenePointerX, scenePointerY);
      const elementsMap = this.scene.getNonDeletedElementsMap();
      const hit = getHoveredElementForBinding(
        point,
        this.scene.getNonDeletedElements(),
        elementsMap,
        this.state.zoom,
      );
      if (hit && !isPointInElement(point, hit, elementsMap)) {
        this.setState({
          suggestedBinding: {
            element: hit,
            midPoint: getSnapOutlineMidPoint(point, hit, elementsMap, this.state.zoom, {
              elbowed: this.state.currentItemArrowType === ARROW_TYPE.elbow,
            }),
          },
        });
      }
    }

    if (
      Boolean(event.buttons) ||
      // the laser goes on, for its hover over an embed
      (this.state.activeTool.type !== "laser" &&
        this.state.activeTool.type !== "selection" &&
        this.state.activeTool.type !== "lasso" &&
        this.state.activeTool.type !== "text" &&
        this.state.activeTool.type !== "eraser")
    ) {
      return;
    }

    const selectedElements = this.scene.getSelectedElements(this.state);

    if (this.text.isHittingTextAutoResizeHandle(selectedElements, scenePointer)) {
      this.cursor.set(CURSOR_TYPE.POINTER);
      return;
    }

    const editedTextResizeHandle = this.text.getEditedTextResizeHandleAt(scenePointer);
    if (editedTextResizeHandle) {
      this.cursor.set(getCursorForResizingElement(editedTextResizeHandle));
      return;
    }

    if (!isOverScrollBar) {
      // a line's points take precedence over the edge it can be resized by
      if (
        selectedElements.length === 1 &&
        !this.state.selectedLinearElement?.isEditing &&
        this.state.selectedLinearElement
      ) {
        this.handleHoverSelectedLinearElement(
          this.state.selectedLinearElement,
          scenePointerX,
          scenePointerY,
        );
      }

      const transformHandle = this.selectionTool.getTransformHandleAt(
        selectedElements,
        scenePointerX,
        scenePointerY,
        event.pointerType as Parameters<SelectionTool["getTransformHandleAt"]>[3],
      );
      if (transformHandle) {
        this.cursor.set(getCursorForResizingElement(transformHandle));
        return;
      }
    }

    const hitElementMightBeLocked = this.getElementAtPosition(scenePointerX, scenePointerY, {
      preferSelected: true,
      includeLockedElements: true,
    });
    const hitElement = hitElementMightBeLocked?.locked ? null : hitElementMightBeLocked;

    if (
      !isEraserActive(this.state) &&
      !this.embeds.handleHover({ hitElement, scenePointer, moveEvent: event })
    ) {
      this.hitLinkElement = this.isLinksEnabled()
        ? this.getElementLinkAtPosition(scenePointer, hitElementMightBeLocked)
        : undefined;
    }
    if (this.applyElementLinkHoverAffordance()) {
      return;
    }
    if (this.state.activeTool.type === "laser") {
      return;
    }

    if (
      hitElement &&
      (hitElement.link || isEmbeddableElement(hitElement)) &&
      this.state.selectedElementIds[hitElement.id] &&
      !this.state.contextMenu &&
      !this.state.showHyperlinkPopup
    ) {
      this.setState({ showHyperlinkPopup: "info" });
    } else if (this.state.activeTool.type === "text") {
      this.cursor.set(this.textTool.cursorFor(textToolTarget));
    } else if (
      !event[KEYS.CTRL_OR_CMD] &&
      this.selection.isHittingCommonBoundingBoxOfSelectedElements(scenePointer, selectedElements)
    ) {
      this.cursor.set(CURSOR_TYPE.MOVE);
    } else if (this.state.viewModeEnabled) {
      this.cursor.set(CURSOR_TYPE.GRAB);
    } else if (isOverScrollBar) {
      this.cursor.set(CURSOR_TYPE.AUTO);
    } else if (!event[KEYS.CTRL_OR_CMD]) {
      if (hitElement && !hitElement.locked) {
        // an elbow arrow moves only when unconnected
        if (!isElbowArrow(hitElement) || !(hitElement.startBinding || hitElement.endBinding)) {
          this.cursor.set(CURSOR_TYPE.MOVE);
        }
      }
    } else {
      this.cursor.set(CURSOR_TYPE.AUTO);
    }

    if (this.state.selectedLinearElement) {
      this.handleHoverSelectedLinearElement(
        this.state.selectedLinearElement,
        scenePointerX,
        scenePointerY,
      );
    }
  }

  /** Between the clicks of a line drawn point by point: the rubber-band point, and the commit zone. */
  private handleMultiElementPointerMove(
    event: PointerEvent,
    scenePointerX: number,
    scenePointerY: number,
  ): void {
    const { multiElement, selectedLinearElement } = this.state;
    if (!multiElement || !selectedLinearElement) return;
    const { x: rx, y: ry, points } = multiElement;
    const lastPoint = points[points.length - 1];
    const { lastCommittedPoint } = selectedLinearElement;

    this.cursor.applyForTool();

    if (lastPoint === lastCommittedPoint) {
      // past the commit zone with no point being placed: start placing one
      if (
        lastPoint &&
        pointDistance(pointFrom(scenePointerX - rx, scenePointerY - ry), lastPoint) >=
          LINE_CONFIRM_THRESHOLD
      ) {
        this.store.scheduleCapture();
        this.setState({
          selectedLinearElement: patchLinearEditor(selectedLinearElement, {
            lastCommittedPoint: lastPoint,
            selectedPointsIndices: [multiElement.points.length],
            initialState: {
              ...selectedLinearElement.initialState,
              lastClickedPoint: multiElement.points.length,
            },
          }),
        });
        this.scene.mutateElement(
          multiElement,
          { points: [...points, pointFrom<LocalPoint>(scenePointerX - rx, scenePointerY - ry)] },
          { informMutation: false, isDragging: false },
        );
      } else {
        this.cursor.set(CURSOR_TYPE.POINTER);
      }
    } else if (
      points.length > 2 &&
      lastCommittedPoint &&
      pointDistance(pointFrom(scenePointerX - rx, scenePointerY - ry), lastCommittedPoint) <
        LINE_CONFIRM_THRESHOLD
    ) {
      // back in the commit zone: the point being placed goes
      this.cursor.set(CURSOR_TYPE.POINTER);
      this.scene.mutateElement(
        multiElement,
        { points: points.slice(0, -1) },
        { informMutation: false, isDragging: false },
      );
      const newLastIdx = multiElement.points.length - 1;
      this.setState({
        selectedLinearElement: patchLinearEditor(selectedLinearElement, {
          selectedPointsIndices: selectedLinearElement.selectedPointsIndices
            ? [
                ...new Set(
                  selectedLinearElement.selectedPointsIndices.map((idx) =>
                    Math.min(idx, newLastIdx),
                  ),
                ),
              ]
            : selectedLinearElement.selectedPointsIndices,
          lastCommittedPoint: multiElement.points[newLastIdx] ?? null,
          initialState: { ...selectedLinearElement.initialState, lastClickedPoint: newLastIdx },
        }),
      });
    } else {
      if (isPathALoop(points, this.state.zoom.value)) {
        this.cursor.set(CURSOR_TYPE.POINTER);
      }
      const newState = LinearElementEditor.handlePointerMove(
        event,
        this.elementApp,
        scenePointerX,
        scenePointerY,
        selectedLinearElement,
      );
      if (newState) {
        this.setState(newState);
      }
    }
  }

  /** The hover over a selected line or arrow: its points, its midpoints, its focus points. */
  private handleHoverSelectedLinearElement(
    linearElementEditor: LinearElementEditor,
    scenePointerX: number,
    scenePointerY: number,
  ): void {
    const elementsMap = this.scene.getNonDeletedElementsMap();
    const element = LinearElementEditor.getElement(linearElementEditor.elementId, elementsMap);
    if (!element || this.state.editingTextElement || !this.state.selectedLinearElement) {
      return;
    }

    const hoverPointIndex = LinearElementEditor.getPointIndexUnderCursor(
      element,
      elementsMap,
      this.state.zoom,
      scenePointerX,
      scenePointerY,
    );
    const isHoveringAPointHandle = LinearElementEditor.isPointHandle(element, hoverPointIndex);
    const segmentMidPointHoveredCoords = isHoveringAPointHandle
      ? null
      : LinearElementEditor.getSegmentMidpointHitCoords(
          linearElementEditor,
          { x: scenePointerX, y: scenePointerY },
          this.state,
          elementsMap,
        );

    if (isHoveringAPointHandle || segmentMidPointHoveredCoords) {
      this.cursor.set(CURSOR_TYPE.POINTER);
    } else if (this.isBoundTextGrabbable(element, scenePointerX, scenePointerY)) {
      this.cursor.set(CURSOR_TYPE.GRAB);
    } else if (
      this.hitElement(scenePointerX, scenePointerY, element) &&
      (!isElbowArrow(element) || !(element.startBinding || element.endBinding))
    ) {
      this.cursor.set(CURSOR_TYPE.MOVE);
    }

    if (this.state.selectedLinearElement.hoverPointIndex !== hoverPointIndex) {
      this.setState((prevState) => ({
        selectedLinearElement:
          prevState.selectedLinearElement &&
          patchLinearEditor(prevState.selectedLinearElement, {
            hoverPointIndex,
          }),
      }));
    }

    if (
      !LinearElementEditor.arePointsEqual(
        this.state.selectedLinearElement?.segmentMidPointHoveredCoords ?? null,
        segmentMidPointHoveredCoords,
      )
    ) {
      this.setState((prevState) => ({
        selectedLinearElement:
          prevState.selectedLinearElement &&
          patchLinearEditor(prevState.selectedLinearElement, {
            segmentMidPointHoveredCoords,
          }),
      }));
    }

    let hoveredFocusPointBinding: "start" | "end" | null = null;
    if (isArrowElement(element) && (element.startBinding || element.endBinding)) {
      hoveredFocusPointBinding = handleFocusPointHover(
        element,
        scenePointerX,
        scenePointerY,
        this.scene,
        this.state,
      );
    }
    if (this.state.selectedLinearElement?.hoveredFocusPointBinding !== hoveredFocusPointBinding) {
      this.setState((prevState) => ({
        selectedLinearElement:
          prevState.selectedLinearElement &&
          patchLinearEditor(prevState.selectedLinearElement, {
            isDragging: false,
            hoveredFocusPointBinding,
          }),
      }));
    }
    if (hoveredFocusPointBinding) {
      this.cursor.set(CURSOR_TYPE.POINTER);
    }
  }

  private shouldHandleBrowserCanvasDoubleClick(type: string): boolean {
    if (type === "touch" || this.lastCompletedCanvasClicks.length === 0) {
      return true;
    }
    const [firstClick, secondClick] = this.lastCompletedCanvasClicks;
    if (!firstClick || !secondClick) {
      return false;
    }
    return (
      pointDistance(
        pointFrom(firstClick.x, firstClick.y),
        pointFrom(secondClick.x, secondClick.y),
      ) <= DOUBLE_TAP_POSITION_THRESHOLD
    );
  }

  /**
   * A double-click: into the line editor on a line, into the group under the
   * pointer on a selected group, and otherwise a request to edit text there.
   */
  private handleCanvasDoubleClick(
    event: Pick<
      MouseEvent,
      "clientX" | "clientY" | "type" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey"
    >,
  ): void {
    if (
      !this.isInteractionEnabled() ||
      this.state.editingTextElement ||
      !this.shouldHandleBrowserCanvasDoubleClick(event.type) ||
      // alt-clicks cycle the selection (in the crop editor, alt mirrors the
      // sides a double-click uncrops); the autoshape tool selects nothing,
      // and alt is its way to write text where it clicks
      (event.altKey &&
        this.state.activeTool.type !== "autoshape" &&
        !this.state.croppingElementId) ||
      // a double-click with the line tool would both create text and draw
      this.state.multiElement ||
      // the autoshape tool writes text without leaving the tool
      (this.state.activeTool.type !== this.state.preferredSelectionTool.type &&
        this.state.activeTool.type !== "autoshape")
    ) {
      return;
    }

    const selectedElements = this.scene.getSelectedElements(this.state);
    const { x: sceneX, y: sceneY } = viewportCoordsToSceneCoords(event, this.state);
    const [selected] = selectedElements;

    if (selectedElements.length === 1 && selected && isLinearElement(selected)) {
      if (
        ((event[KEYS.CTRL_OR_CMD] && isSimpleArrow(selected)) || isLineElement(selected)) &&
        (!this.state.selectedLinearElement?.isEditing ||
          this.state.selectedLinearElement.elementId !== selected.id)
      ) {
        this.actionManager.executeAction(actionToggleLinearEditor);
        return;
      } else if (this.state.selectedLinearElement && isElbowArrow(selected)) {
        const hitCoords = LinearElementEditor.getSegmentMidpointHitCoords(
          this.state.selectedLinearElement,
          { x: sceneX, y: sceneY },
          this.state,
          this.scene.getNonDeletedElementsMap(),
        );
        const midPoint = hitCoords
          ? LinearElementEditor.getSegmentMidPointIndex(
              this.state.selectedLinearElement,
              this.state,
              hitCoords,
              this.scene.getNonDeletedElementsMap(),
            )
          : -1;
        if (midPoint && midPoint > -1) {
          this.store.scheduleCapture();
          LinearElementEditor.deleteFixedSegment(selected, this.scene, midPoint);
          return;
        }
      } else if (
        this.state.selectedLinearElement?.isEditing &&
        this.state.selectedLinearElement.elementId === selected.id &&
        isLineElement(selected)
      ) {
        return;
      }
    }

    if (selectedElements.length === 1 && selected && isImageElement(selected)) {
      if (!this.selectionTool.maybeUncropSides(selected, sceneX, sceneY, event.altKey)) {
        this.startImageCropping(selected);
      }
      return;
    }

    this.cursor.reset();

    if (getSelectedGroupIds(this.state).length > 0) {
      const hitElement = this.getElementAtPosition(sceneX, sceneY);
      const selectedGroupId =
        hitElement && getSelectedGroupIdForElement(hitElement, this.state.selectedGroupIds);
      if (hitElement && selectedGroupId) {
        this.store.scheduleCapture();
        this.setState((prevState) => ({
          ...selectGroupsForSelectedElements(
            { editingGroupId: selectedGroupId, selectedElementIds: { [hitElement.id]: true } },
            this.scene.getNonDeletedElements(),
            prevState,
            this,
          ),
        }));
        return;
      }
    }

    if (!this.state.viewModeEnabled) {
      const hitElement = this.getElementAtPosition(sceneX, sceneY);
      if (isIframeLikeElement(hitElement)) {
        if (this.embeds.isInteractive(hitElement)) {
          this.setState({ activeEmbeddable: { element: hitElement, state: "active" } });
        }
        return;
      }
    }

    if (this.state.viewModeEnabled || this.state.selectedLinearElement?.isEditing) {
      // the line editor's double-click is too often a false positive
      return;
    }
    let textX = sceneX;
    let textY = sceneY;
    const container: NonDeleted<ExcalidrawTextContainer> | null =
      // Ctrl or Cmd skips binding to a container
      !event[KEYS.CTRL_OR_CMD]
        ? // a single selected element is what the double-click is about,
          // wherever it lands
          selectedElements.length === 1
          ? selected && isTextBindableContainer(selected, false)
            ? selected
            : null
          : this.text.getTextBindableContainerAtPosition(sceneX, sceneY)
        : null;
    if (
      container &&
      // with the autoshape tool, anywhere in a shape writes in it
      (this.state.activeTool.type === "autoshape" ||
        hasBoundTextElement(container) ||
        !isTransparent(container.backgroundColor) ||
        hitElementItself({
          point: pointFrom(sceneX, sceneY),
          element: container,
          elementsMap: this.scene.getNonDeletedElementsMap(),
          threshold: this.getElementHitThreshold(container),
          frameNameBound: null,
        }))
    ) {
      const midPoint = getContainerCenter(container, this.scene.getNonDeletedElementsMap());
      textX = midPoint.x;
      textY = midPoint.y;
    }
    this.text.startTextEditing({
      sceneX: textX,
      sceneY: textY,
      insertAtParentCenter: !event.altKey,
      container,
    });
  }

  /** Opens the crop editor on the image: its handles crop it, a drag moves it within its crop. */
  public startImageCropping(image: ExcalidrawImageElement): void {
    this.store.scheduleCapture();
    this.setState({ croppingElementId: image.id });
  }

  public finishImageCropping(): void {
    if (this.state.croppingElementId) {
      this.store.scheduleCapture();
      this.setState({ croppingElementId: null });
    }
  }

  /** Marks what the eraser's trail touches, faded until the pointer goes up. */
  private handleEraser(event: PointerEvent, scenePointer: Coords): void {
    this.elementsPendingErasure = new Set(
      this.eraserTrail.addPointToPathAndErase(scenePointer.x, scenePointer.y, event.altKey),
    );
    this.scheduleRender(true);
  }

  private restoreReadyToEraseElements(): void {
    this.elementsPendingErasure = new Set();
    this.scheduleRender(true);
  }

  /** Deletes what the eraser marked, a frame's children and labels with it, in one undo step. */
  private eraseElements(): void {
    let didChange = false;
    const elementsMap = this.scene.getElementsMapIncludingDeleted();
    // a binding is held on both ends: the deleted one goes from the other
    for (const id of this.elementsPendingErasure) {
      const element = this.scene.getElement(id);
      if (isBindingElement(element)) {
        for (const binding of [element.startBinding, element.endBinding]) {
          const bindable = binding ? this.scene.getElement(binding.elementId) : null;
          if (bindable) {
            mutateElement(bindable, elementsMap, {
              boundElements: (bindable.boundElements ?? []).filter(
                (bound) => bound.id !== element.id,
              ),
            });
          }
        }
      } else if (isBindableElement(element)) {
        for (const bound of element.boundElements ?? []) {
          if (bound.type !== "arrow") continue;
          const arrow = this.scene.getElement(bound.id);
          if (!arrow || !isArrowElement(arrow)) continue;
          if (arrow.startBinding?.elementId === element.id) {
            mutateElement(arrow, elementsMap, { startBinding: null });
          }
          if (arrow.endBinding?.elementId === element.id) {
            mutateElement(arrow, elementsMap, { endBinding: null });
          }
        }
      }
    }
    const elements = this.scene.getElementsIncludingDeleted().map((element) => {
      if (
        this.elementsPendingErasure.has(element.id) ||
        (element.frameId && this.elementsPendingErasure.has(element.frameId)) ||
        (isBoundToContainer(element) && this.elementsPendingErasure.has(element.containerId))
      ) {
        didChange = true;
        return newElementWith(element, { isDeleted: true });
      }
      return element;
    });
    this.elementsPendingErasure = new Set();
    if (didChange) {
      this.store.scheduleCapture();
      this.scene.replaceAllElements(elements);
    }
  }

  /**
   * An alt-press on the text being edited, once it ended the edit, is handed
   * to the canvas, for the text to be alt-dragged (duplicated) as on it.
   */
  public handOverTextEditorPress(event: PointerEvent, textElementId: string): void {
    this.handedOverTextId = textElementId;
    try {
      this.interactiveCanvas.dispatchEvent(new this.ownerWindow.PointerEvent(event.type, event));
    } finally {
      this.handedOverTextId = null;
    }
  }

  // ---------------------------------------------------------------------------
  // input: keyboard

  /**
   * A key for the editor: everything while interactive; otherwise the page
   * keys and the navigation actions when navigation is on, and the browser's
   * zoom keys held back unless `browserZoom` keeps them.
   */
  private handleKeyDown(event: KeyboardEvent): void {
    if (this.isInteractionEnabled()) {
      this.onKeyDown(event);
      return;
    }
    if (this.isNavigationEnabled()) {
      if (this.maybeHandlePageScrollKeyDown(event)) {
        event.preventDefault();
        return;
      }
      this.actionManager.handleKeyDown(event);
      return;
    }
    if (
      !this.isBrowserZoomEnabled() &&
      event[KEYS.CTRL_OR_CMD] &&
      (event.key === "-" || event.key === "=" || event.key === "+" || event.key === "0")
    ) {
      event.preventDefault();
    }
  }

  private onKeyDown(event: KeyboardEvent): void {
    // CapsLock inverts the case of letters; the shortcuts read the key as if
    // it were off
    if (
      (!event.shiftKey && /^[A-Z]$/.test(event.key)) ||
      (event.shiftKey && /^[a-z]$/.test(event.key))
    ) {
      const key = event.shiftKey ? event.key.toUpperCase() : event.key.toLowerCase();
      event = new Proxy(event, {
        get(target, prop) {
          if (prop === "key") return key;
          const value: unknown = Reflect.get(target, prop);
          return typeof value === "function" ? value.bind(target) : value;
        },
      });
    }

    // a key a focused control of the UI moves or presses with is its own
    if (
      isFromEditorUI(event) &&
      CONTROL_KEYS.has(event.key) &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      return;
    }

    // inside an input (but Escape), or arrows over a button
    if (
      (isWritableElement(event.target) && event.key !== KEYS.ESCAPE) ||
      (isArrowKey(event.key) && isInputLike(event.target))
    ) {
      return;
    }

    if (this.maybeHandlePageScrollKeyDown(event)) {
      event.preventDefault();
      return;
    }

    if (event[KEYS.CTRL_OR_CMD] && event.key.toLowerCase() === KEYS.V) {
      this.clipboard.onPasteShortcut(event);
    }

    if (event.key === KEYS.ALT) {
      if (this.state.activeTool.type === "bucketfill" && !event.repeat) {
        this.bucketFill.openTemporaryEyeDropper();
        event.preventDefault();
        return;
      }
      maybeHandleArrowPointlikeDrag({ app: this.elementApp, event });
    }

    if (!isInputLike(event.target)) {
      if (
        (event.key === KEYS.ESCAPE || event.key === KEYS.ENTER) &&
        this.state.openPopup === "convertElementType"
      ) {
        // only the panel closes: no deselection, no text or line editing
        event.preventDefault();
        this.setState({ openPopup: null });
        this.focusContainer();
        return;
      }
      if ((event.key === KEYS.ESCAPE || event.key === KEYS.ENTER) && this.state.croppingElementId) {
        this.finishImageCropping();
        return;
      }
      const selectedElements = this.scene.getSelectedElements(this.state);
      const [onlySelected] = selectedElements;
      if (
        selectedElements.length === 1 &&
        onlySelected &&
        isImageElement(onlySelected) &&
        event.key === KEYS.ENTER
      ) {
        this.startImageCropping(onlySelected);
        return;
      }
      // Excalidraw's shape switch, its Tab and Shift+Tab: Tab moves through
      // the elements here instead, which no selection can trap it in
      if (
        event.altKey &&
        event.shiftKey &&
        !event[KEYS.CTRL_OR_CMD] &&
        (event.code === "Period" || event.code === "Comma")
      ) {
        const conversionType = getConversionTypeFromElements(selectedElements);
        if (conversionType) {
          event.preventDefault();
          if (
            convertElementTypes(this, {
              conversionType,
              direction: event.code === "Comma" ? "left" : "right",
            })
          ) {
            this.store.scheduleCapture();
          }
          // the shape switch's panel shows the types it steps through
          this.setState({ openPopup: "convertElementType" });
          return;
        }
      }

      if (this.flowchart.handleKeyEvent(event)) {
        return;
      }
    }

    if (this.actionManager.handleKeyDown(event)) {
      return;
    }

    if (this.state.viewModeEnabled && event.key === KEYS.ESCAPE) {
      return;
    }

    if (
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey &&
      !this.state.newElement &&
      !this.state.selectionElement &&
      !this.state.selectedElementsAreBeingDragged
    ) {
      const shape = findToolByKey(event.key, this.state, event.shiftKey);
      if (this.state.viewModeEnabled && shape !== "hand" && shape !== "laser") {
        return;
      }
      if (shape) {
        if (shape === "arrow" && this.state.activeTool.type === "arrow") {
          // the arrow key again cycles the arrow's kind
          this.setState({
            currentItemArrowType:
              this.state.currentItemArrowType === ARROW_TYPE.sharp
                ? ARROW_TYPE.round
                : this.state.currentItemArrowType === ARROW_TYPE.round
                  ? ARROW_TYPE.elbow
                  : ARROW_TYPE.sharp,
          });
        }
        if (shape === "bucketfill" && this.state.activeTool.type === "bucketfill") {
          this.bucketFill.cycleBackgroundColor();
        } else if (shape === "lasso" && this.state.activeTool.type === "laser") {
          this.setActiveTool({ type: this.state.preferredSelectionTool.type });
        } else {
          this.setActiveTool({ type: shape }, { toggle: true });
        }
        event.stopPropagation();
        event.preventDefault();
        return;
      } else if (event.key.toLowerCase() === KEYS.Q) {
        this.toggleLock();
        event.stopPropagation();
        return;
      }
    }

    if (this.state.viewModeEnabled) {
      return;
    }

    if (event[KEYS.CTRL_OR_CMD] && !event.repeat) {
      this.setState({ isBindingEnabled: this.state.bindingPreference !== "enabled" });
      // what a text-tool click here would do changed, with no pointer move
      this.textTool.refresh(event);
      maybeHandleArrowPointlikeDrag({ app: this.elementApp, event });
    }

    if (isArrowKey(event.key)) {
      this.handleArrowKey(event);
      event.preventDefault();
    } else if (event.key === KEYS.ENTER) {
      this.handleEnterKey(event);
    } else if (event.key === KEYS.TAB && !event[KEYS.CTRL_OR_CMD] && !event.altKey) {
      this.cycleSelection(event);
    }

    if (event.key === KEYS.SPACE && this.gesture.pointers.size === 0) {
      this.spaceHeld = true;
      this.cursor.set(CURSOR_TYPE.GRAB);
      event.preventDefault();
    }
  }

  /**
   * Arrow keys move the selection, by a grid cell on the grid (by a larger
   * step with shift) or by a pixel (by five with shift); with nothing
   * selected they pan, by a tenth of the viewport (a whole one with shift).
   */
  private handleArrowKey(event: KeyboardEvent): void {
    const selectedElements = this.scene.getSelectedElements({
      selectedElementIds: this.state.selectedElementIds,
      includeBoundTextElement: true,
      includeElementsInFrames: true,
    });

    if (selectedElements.length === 0) {
      const page = (size: number) => (event.shiftKey ? size : size / 10) / this.state.zoom.value;
      const dx =
        event.key === KEYS.ARROW_LEFT
          ? page(this.state.width)
          : event.key === KEYS.ARROW_RIGHT
            ? -page(this.state.width)
            : 0;
      const dy =
        event.key === KEYS.ARROW_UP
          ? page(this.state.height)
          : event.key === KEYS.ARROW_DOWN
            ? -page(this.state.height)
            : 0;
      this.translateViewport((state) => ({
        scrollX: state.scrollX + dx,
        scrollY: state.scrollY + dy,
      }));
      return;
    }

    const selectedElementIds = new Set(selectedElements.map((element) => element.id));
    const frameArrowIds = getFrameArrowIdsToReattach(selectedElements);
    // an arrow bound to an unselected element moves only with what it is
    // bound to, unless its frame moves it
    const movedElements = selectedElements.filter(
      (element) =>
        !isBindingElement(element) ||
        frameArrowIds.has(element.id) ||
        !isBoundToElementNotIn(element, selectedElementIds),
    );

    const gridSize = this.getEffectiveGridSize();
    const step: number =
      (gridSize && (event.shiftKey ? ELEMENT_TRANSLATE_AMOUNT : gridSize)) ||
      (event.shiftKey ? ELEMENT_SHIFT_TRANSLATE_AMOUNT : ELEMENT_TRANSLATE_AMOUNT);

    const offsetX =
      event.key === KEYS.ARROW_LEFT ? -step : event.key === KEYS.ARROW_RIGHT ? step : 0;
    const offsetY = event.key === KEYS.ARROW_UP ? -step : event.key === KEYS.ARROW_DOWN ? step : 0;

    for (const element of movedElements) {
      if (frameArrowIds.has(element.id)) continue;
      this.scene.mutateElement(
        element,
        { x: element.x + offsetX, y: element.y + offsetY },
        { informMutation: false, isDragging: false },
      );
      updateBoundElements(element, this.scene, {
        simultaneouslyUpdated: movedElements,
        renderEnvironment: this.renderEnvironment,
      });
    }
    moveFrameArrows(frameArrowIds, { x: offsetX, y: offsetY }, this.scene, {
      renderEnvironment: this.renderEnvironment,
    });
    removeArrowsWithoutEndInFrame(movedElements, this.scene.getNonDeletedElementsMap());
    this.scene.triggerUpdate();
  }

  /**
   * Enter: the line editor on a line (on an arrow with ctrl or cmd), a text
   * edit request on text; with a drawing tool, a shape of the tool's at the
   * middle of the viewport, which is how a keyboard draws.
   */
  private handleEnterKey(event: KeyboardEvent): void {
    const toolType = this.state.activeTool.type;
    if (
      toolType === "rectangle" ||
      toolType === "diamond" ||
      toolType === "ellipse" ||
      toolType === "arrow" ||
      toolType === "line"
    ) {
      this.insertShapeAtViewportCenter(toolType);
      event.preventDefault();
      return;
    }

    const selectedElements = this.scene.getSelectedElements(this.state);
    const [selected] = selectedElements;
    if (selectedElements.length !== 1 || !selected) {
      return;
    }
    if (event[KEYS.CTRL_OR_CMD] || isLineElement(selected)) {
      if (
        isLinearElement(selected) &&
        (!this.state.selectedLinearElement?.isEditing ||
          this.state.selectedLinearElement.elementId !== selected.id)
      ) {
        this.store.scheduleCapture();
        if (!isElbowArrow(selected)) {
          this.actionManager.executeAction(actionToggleLinearEditor);
        }
      }
      event.preventDefault();
    } else if (isFrameLikeElement(selected)) {
      this.setState({ editingFrame: selected.id });
      event.preventDefault();
    } else if (isTextElement(selected) || isValidTextContainer(selected)) {
      const midPoint = getContainerCenter(selected, this.scene.getNonDeletedElementsMap());
      this.text.startTextEditing({
        sceneX: midPoint.x,
        sceneY: midPoint.y,
        container: isTextElement(selected) ? undefined : selected,
      });
      event.preventDefault();
    }
  }

  /** A shape of the active tool's, its default size, at the middle of the viewport. */
  private insertShapeAtViewportCenter(
    type: "rectangle" | "diamond" | "ellipse" | "arrow" | "line",
  ): void {
    const { x, y } = viewportCoordsToSceneCoords(
      {
        clientX: this.state.offsetLeft + this.state.width / 2,
        clientY: this.state.offsetTop + this.state.height / 2,
      },
      this.state,
    );
    const size = KEYBOARD_SHAPE_SIZE;
    const [gridX, gridY] = getGridPoint(x - size / 2, y - size / 2, this.getEffectiveGridSize());
    const base = {
      x: gridX,
      y: gridY,
      strokeColor: this.state.currentItemStrokeColor,
      backgroundColor: this.state.currentItemBackgroundColor,
      fillStyle: this.state.currentItemFillStyle,
      strokeWidth: this.getCurrentItemStrokeWidth(type),
      strokeStyle: this.state.currentItemStrokeStyle,
      roughness: this.state.currentItemRoughness,
      opacity: this.state.currentItemOpacity,
      locked: false,
    };
    const points = [pointFrom<LocalPoint>(0, 0), pointFrom<LocalPoint>(size, 0)];
    const element =
      type === "arrow"
        ? newArrowElement({
            ...base,
            y: gridY + size / 2,
            width: size,
            height: 0,
            type,
            points,
            roundness:
              this.state.currentItemArrowType === ARROW_TYPE.round
                ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
                : null,
            startArrowhead: this.state.currentItemStartArrowhead,
            endArrowhead: this.state.currentItemEndArrowhead,
            elbowed: this.state.currentItemArrowType === ARROW_TYPE.elbow,
            fixedSegments: this.state.currentItemArrowType === ARROW_TYPE.elbow ? [] : null,
          })
        : type === "line"
          ? newLinearElement({
              ...base,
              y: gridY + size / 2,
              width: size,
              height: 0,
              type,
              points,
              roundness:
                this.state.currentItemRoundness === "round"
                  ? { type: ROUNDNESS.PROPORTIONAL_RADIUS }
                  : null,
            })
          : newElement({
              ...base,
              type,
              width: size,
              height: size,
              roundness: this.getCurrentItemRoundness(type),
            });

    this.store.scheduleCapture();
    this.insertNewElement(element);
    if (!this.isToolLocked()) {
      this.setState({
        activeTool: updateActiveTool(this.state, { type: this.state.preferredSelectionTool.type }),
      });
      this.cursor.reset();
    }
    this.selection.select(element);
  }

  /**
   * Tab and Shift+Tab move the selection to the next or the previous element
   * (a group counts as one); past the last, the selection clears and the key
   * moves focus on, out of the editor.
   */
  private cycleSelection(event: KeyboardEvent): void {
    const units: NonDeletedExcalidrawElement[] = [];
    const seen = new Set<string>();
    for (const element of this.scene.getNonDeletedElements()) {
      if (element.locked || (isTextElement(element) && element.containerId)) continue;
      const unit = element.groupIds.at(-1) ?? element.id;
      if (seen.has(unit)) continue;
      seen.add(unit);
      units.push(element);
    }
    if (units.length === 0) return;

    const selected = this.scene.getSelectedElements(this.state);
    const current = selected[0];
    const currentIndex = current
      ? units.findIndex(
          (unit) => (unit.groupIds.at(-1) ?? unit.id) === (current.groupIds.at(-1) ?? current.id),
        )
      : -1;
    const nextIndex = event.shiftKey
      ? currentIndex === -1
        ? units.length - 1
        : currentIndex - 1
      : currentIndex + 1;
    const next = units[nextIndex];
    if (!next) {
      if (selected.length > 0) this.selection.clear();
      return;
    }
    event.preventDefault();
    this.selection.select(next);
  }

  private maybeHandlePageScrollKeyDown(event: KeyboardEvent): boolean {
    if (event.key !== KEYS.PAGE_UP && event.key !== KEYS.PAGE_DOWN) {
      return false;
    }
    let offset = (event.shiftKey ? this.state.width : this.state.height) / this.state.zoom.value;
    if (event.key === KEYS.PAGE_DOWN) {
      offset = -offset;
    }
    if (event.shiftKey) {
      this.translateViewport((state) => ({ scrollX: state.scrollX + offset }));
    } else {
      this.translateViewport((state) => ({ scrollY: state.scrollY + offset }));
    }
    return true;
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (!this.isInteractionEnabled()) {
      return;
    }
    if (isFromEditorUI(event) && CONTROL_KEYS.has(event.key)) {
      return;
    }
    if (event.key === KEYS.SPACE) {
      if (this.state.viewModeEnabled) {
        this.cursor.set(CURSOR_TYPE.GRAB);
      } else if (isSelectionLikeTool(this.state.activeTool.type)) {
        this.cursor.reset();
      } else {
        this.cursor.applyForTool();
        this.selection.clear();
      }
      this.spaceHeld = false;
    }

    if (event.key === KEYS.ALT) {
      this.bucketFill.closeTemporaryEyeDropper();
      maybeHandleArrowPointlikeDrag({ app: this.elementApp, event });
    }

    if (
      (event.key === KEYS.ALT && this.state.bindMode === "skip") ||
      (!event[KEYS.CTRL_OR_CMD] && !isBindingEnabled(this.state))
    ) {
      this.setState({ bindMode: "orbit" });
    }

    if (!event[KEYS.CTRL_OR_CMD]) {
      const preferenceEnabled = this.state.bindingPreference === "enabled";
      if (this.state.isBindingEnabled !== preferenceEnabled) {
        this.setState({ isBindingEnabled: preferenceEnabled });
        this.textTool.refresh(event);
      }
      maybeHandleArrowPointlikeDrag({ app: this.elementApp, event });
    }

    this.flowchart.handleKeyEvent(event);

    if (isArrowKey(event.key)) {
      bindOrUnbindBindingElements(
        this.scene.getSelectedElements(this.state).filter(isArrowElement),
        this.scene,
        this.state,
      );

      const elementsMap = this.scene.getNonDeletedElementsMap();
      // a simple arrow's fixed points follow where it was moved to
      for (const element of this.scene.getSelectedElements(this.state).filter(isSimpleArrow)) {
        if (element.startBinding) {
          this.scene.mutateElement(element, {
            startBinding: {
              ...element.startBinding,
              ...calculateFixedPointForNonElbowArrowBinding(
                element,
                elementsMap.get(
                  element.startBinding.elementId,
                ) as NonDeleted<ExcalidrawBindableElement>,
                "start",
                elementsMap,
              ),
            },
          });
        }
        if (element.endBinding) {
          this.scene.mutateElement(element, {
            endBinding: {
              ...element.endBinding,
              ...calculateFixedPointForNonElbowArrowBinding(
                element,
                elementsMap.get(
                  element.endBinding.elementId,
                ) as NonDeleted<ExcalidrawBindableElement>,
                "end",
                elementsMap,
              ),
            },
          });
        }
      }

      this.setState({ suggestedBinding: null });
      // an arrow-key move is one undo step per key press
      this.store.scheduleCapture();
    }
  }

  // ---------------------------------------------------------------------------
  // rendering

  /**
   * Draws on the next frame, or once the input event being handled is done;
   * many calls before then draw once. `invalidate` redraws the scene too
   * when nothing its key covers changed.
   *
   * An input's draw runs in a task of its own, as Excalidraw's does in
   * React's scheduler: canvases drawn inside a frame are flushed during its
   * commit, which blocks the main thread while the compositor takes them,
   * about 0.6 ms a frame on a 1280 by 1024 editor. The rest wait for a frame,
   * so what a mount or an API call changes in several steps draws once.
   */
  public scheduleRender(invalidate = false): void {
    if (invalidate) {
      this.lastStaticKey = null;
    }
    if (this.inputDepth === 0) {
      this.scheduleAnimationFrame();
      return;
    }
    if (this.renderPending || this.destroyed) return;
    if (this.frame !== null) {
      this.ownerWindow.cancelAnimationFrame(this.frame);
      this.frame = null;
    }
    this.renderPending = true;
    this.renderTask.port2.postMessage(null);
  }

  private readonly onRenderTask = (): void => {
    if (!this.renderPending) return;
    this.renderPending = false;
    this.render(this.ownerWindow.performance.now());
  };

  private scheduleAnimationFrame(): void {
    if (this.renderPending || this.frame !== null || this.destroyed) return;
    this.frame = this.ownerWindow.requestAnimationFrame((time) => {
      this.frame = null;
      this.render(time);
    });
  }

  /** Draws all three canvases now. */
  public render(time = 0): void {
    if (this.destroyed) return;
    const { state } = this;
    const scale = this.ownerWindow.devicePixelRatio || 1;
    const selectedElements = this.scene.getSelectedElements(state);

    const staticKey = [
      this.scene.getSceneNonce(),
      state.zoom.value,
      state.shouldCacheIgnoreZoom,
      state.scrollX,
      state.scrollY,
      state.width,
      state.height,
      state.theme,
      state.viewBackgroundColor,
      state.gridModeEnabled,
      state.gridSize,
      state.gridStep,
      state.newElement?.id,
      state.newElement?.versionNonce,
      state.editingTextElement?.id,
      state.selectedElementsAreBeingDragged,
      state.frameToHighlight?.id,
      state.editingGroupId,
      state.frameRendering.enabled,
      state.frameRendering.clip,
      state.frameRendering.name,
      state.frameRendering.outline,
      this.isLinksEnabled(),
      scale,
    ].join("|");
    if (staticKey !== this.lastStaticKey || this.renderable === null) {
      this.lastStaticKey = staticKey;
      this.renderable = this.sceneCanvas.render(state, scale, {
        selectedElements,
        renderGrid: state.gridModeEnabled,
        elementsPendingErasure: this.elementsPendingErasure,
        embedsValidationStatus: this.embeds.embedsValidationStatus,
        pendingFlowchartNodes: this.flowchart.pendingNodes,
        renderLinks: this.isLinksEnabled(),
        elementRenderOverrides: this.elementRenderOverrides,
        elementRenderOffsets: this.elementRenderOffsets,
      });
    }
    const renderable = this.renderable;
    const allElementsMap = this.scene.getNonDeletedElementsMap();

    const { newElementCanvas, interactiveCanvas, container } = this.options;
    // drawn only while something is drawn out, and cleared once after, as
    // Excalidraw mounts this canvas only then
    // and out of the page otherwise, a layer fewer to composite each frame
    const dragged = this.toolDrag.preview;
    const previewElement = dragged ?? renderable.newElementCanvasElement;
    if (previewElement || this.newElementCanvasDrawn) {
      this.newElementCanvasDrawn = !!previewElement;
      newElementCanvas.style.display = previewElement ? "" : "none";
      // a tool dragged out of the toolbar shows where it will land, translucent
      newElementCanvas.style.opacity = dragged ? String(TOOL_DRAG_PREVIEW_OPACITY) : "";
      this.sizeCanvas(newElementCanvas, scale);
      this.drawNewElementCanvas(
        newElementCanvas,
        previewElement,
        renderable,
        allElementsMap,
        scale,
      );
    } else if (newElementCanvas.style.display !== "none") {
      newElementCanvas.style.display = "none";
    }

    this.sizeCanvas(interactiveCanvas, scale);
    const deltaTime = this.lastFrameTime ? time - this.lastFrameTime : 0;
    this.lastFrameTime = time;
    const result = renderInteractiveScene({
      app: this,
      canvas: interactiveCanvas,
      elementsMap: renderable.elementsMap,
      visibleElements: renderable.visibleElements,
      selectedElements,
      allElementsMap,
      scale,
      appState: state,
      renderConfig: {
        ...getCollaboratorsRenderConfig(state),
        selectionColor: this.selectionColor(container),
        renderScrollbars: this.host.renderScrollbars,
        lastViewportPosition: this.lastPosition,
      },
      editorInterface: this.editorInterface,
      callback: ({ scrollBars }) => {
        if (scrollBars) this.scrollBars = scrollBars;
      },
      animationState: this.animationState ?? { bindingHighlight: undefined },
      deltaTime,
    });
    this.placeFrameNames();
    this.embeds.place();
    const next = result.animationState;
    this.animationState = next;
    if (next && Object.values(next).some((value) => value !== undefined)) {
      this.scheduleAnimationFrame();
    } else {
      this.lastFrameTime = 0;
    }
  }

  private drawNewElementCanvas(
    newElementCanvas: HTMLCanvasElement,
    previewElement: RenderableElements["newElementCanvasElement"],
    renderable: RenderableElements,
    allElementsMap: ReturnType<DiagramEditor["scene"]["getNonDeletedElementsMap"]>,
    scale: number,
  ): void {
    const state = this.state;
    renderNewElementScene({
      canvas: newElementCanvas,
      rc: this.sceneCanvas.rc,
      newElement: previewElement,
      elementsMap: renderable.elementsMap,
      allElementsMap,
      scale,
      appState: state,
      renderConfig: {
        imageCache: this.sceneCanvas.imageCache,
        isExporting: false,
        scale,
        renderEnvironment: this.renderEnvironment,
        renderGrid: false,
        canvasBackgroundColor: state.viewBackgroundColor,
        embedsValidationStatus: this.embeds.embedsValidationStatus,
        elementsPendingErasure: new Set(),
        pendingFlowchartNodes: null,
        theme: state.theme,
      },
    });
  }

  /**
   * The selection's colour, from the container's `--color-selection`: read
   * again only when the theme changes, as reading a computed style each frame
   * would recompute the page's styles whenever anything had dirtied them.
   */
  private selectionColor(container: HTMLElement): string {
    const theme = this.state.theme;
    if (this.cachedSelectionColor?.theme !== theme) {
      this.cachedSelectionColor = { theme, color: getSelectionColor(container) };
    }
    return this.cachedSelectionColor.color;
  }

  private sizeCanvas(canvas: HTMLCanvasElement, scale: number): void {
    const { width, height } = this.state;
    const pixelWidth = Math.max(1, Math.round(width * scale));
    const pixelHeight = Math.max(1, Math.round(height * scale));
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    // unchanged styles are not written: a write dirties style, which the
    // next measure would then recompute
    const cssWidth = `${width}px`;
    const cssHeight = `${height}px`;
    if (canvas.style.width !== cssWidth) canvas.style.width = cssWidth;
    if (canvas.style.height !== cssHeight) canvas.style.height = cssHeight;
  }

  /**
   * As Excalidraw's unmount does: `isDestroyed` turns true and the getters
   * and subscriptions throw rather than answer with what is no longer there.
   */
  private markApiDestroyed(): void {
    const api = this.api as unknown as Record<string, unknown>;
    api.isDestroyed = true;
    for (const key of Object.keys(api)) {
      if (
        (key.startsWith("get") || key === "onStateChange" || key === "onEvent") &&
        typeof api[key] === "function"
      ) {
        api[key] = () => {
          throw new Error(
            "ExcalidrawAPI is no longer usable after the editor has been unmounted and will return invalid/empty data. You should check for `ExcalidrawAPI.isDestroyed` before calling get* methods on subscribing to state/event changes.",
          );
        };
      }
    }
  }

  public destroy(): void {
    if (this.destroyed) return;
    this.markApiDestroyed();
    this.lifecycleEvents.emit("editor:unmount");
    this.elementRenderOverrides = new Map();
    this.elementRenderOffsets = new Map();
    this.viewport.destroy();
    this.maybeCleanupAfterMissingPointerUp(null);
    this.toolDrag.cancel();
    this.library.destroy();
    this.text.destroy();
    this.clipboard.clearPlainPaste();
    this.flowchart.clear();
    this.laserTrails.stop();
    this.drawShape.stop();
    this.bucketFill.closeTemporaryEyeDropper();
    this.eraserTrail.stop();
    this.lassoTrail.stop();
    this.resetContextMenuTimer();
    this.ownerWindow.clearTimeout(this.tappedTwiceTimer);
    this.destroyed = true;
    if (this.frame !== null) this.ownerWindow.cancelAnimationFrame(this.frame);
    this.renderTask.port1.removeEventListener("message", this.onRenderTask);
    this.renderTask.port1.close();
    if (this.resetCacheIgnoreZoom !== null)
      this.ownerWindow.clearTimeout(this.resetCacheIgnoreZoom);
    this.resize?.disconnect();
    for (const remove of this.listeners) remove();
    this.changeEmitter.clear();
    this.pointerUpdateEmitter.clear();
    this.scrollChangeEmitter.clear();
    this.userFollowEmitter.clear();
    this.pointerDownEmitter.clear();
    this.pointerUpEmitter.clear();
    this.store.onStoreIncrementEmitter.clear();
    this.appStateObserver.clear();
    this.lifecycleEvents.clear();
    this.announceEmitter.clear();
    this.textEditEmitter.clear();
    this.textEditEndEmitter.clear();
    this.store.onDurableIncrementEmitter.clear();
    SnapCache.destroy();
    this.sceneCanvas.destroy();
  }
}
