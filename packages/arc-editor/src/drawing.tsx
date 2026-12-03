import { type Child, Show, createSignal, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { useLexicalEditor } from "@barqjs/lexical";
import { PenTool } from "@barqjs/lucide/icons/pen-tool";
import { Field, FieldLabel } from "@barqjs/ui/field";
import { Input } from "@barqjs/ui/input";
import { Textarea } from "@barqjs/ui/textarea";
import type { ElementFormatType, LexicalNode } from "lexical";

import { EmptyState, Image } from "@barqjs/arc";
import {
  arcLayer as arc,
  edge,
  fg,
  gap,
  layout,
  place,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import { BlockEditActions, BlockEditDialog } from "./block-edit.tsx";
import { blockOptions } from "./block-options.ts";
import { type BlockProps, defineBlock, storedBlockData } from "./blocks.tsx";
import { type EditorExtension, defineEditorExtension } from "./extension.ts";
import { useEditorMedia } from "./media.tsx";
import { type ImageSize, sizeAndAlignment } from "./picture.tsx";
import { blockGap, documentStyles } from "./theme.ts";

/**
 * Stored data for a whiteboard drawing block (`type: "diagram"`).
 * Supports both stored file IDs (`fileId` / `sceneFileId`, matching faridalms)
 * and inline scene payloads (`scene` JSON or `src` image/SVG URL) so it pairs
 * cleanly with `@barqjs/diagram`'s `DiagramEditor` and `DiagramViewer`.
 */
export interface DrawingData {
  fileId?: string;
  sceneFileId?: string;
  src?: string;
  scene?: unknown;
  alt: string;
  caption: string;
  size?: ImageSize;
}

export interface DrawingEditorSlotProps {
  data: DrawingData;
  onChange: (next: DrawingData) => void;
}

export interface DrawingExtensionOptions {
  /** Custom whiteboard editor (e.g. lazy `@barqjs/diagram` `DiagramEditor`). */
  renderEditor?: (props: DrawingEditorSlotProps) => Child;
  /** Custom whiteboard viewer (e.g. `@barqjs/diagram` `DiagramViewer`). */
  renderViewer?: (data: DrawingData) => Child;
}

const drawingOptions = blockOptions<DrawingExtensionOptions>();

export const drawingStyles = variants({
  slots: {
    figure: arc(surface.card, layout.column, gap[2], place.padded, blockGap, {
      marginInline: space.x0,
    }),
    stage: arc(surface.sunken, edge.all, rounded.md, layout.clip, {
      minHeight: "10rem",
    }),
    caption: arc(type.meta, { textAlign: "center" }),
    actions: arc(layout.row, layout.end, gap[1]),
    form: arc(layout.column, gap[3]),
    sceneInput: arc(type.mono, type.xs),
    emptyWrap: arc(place.padded, fg.muted),
  },
  variants: {
    size: {
      small: { figure: arc({ maxWidth: "22rem" }) },
      medium: { figure: arc({ maxWidth: "34rem" }) },
      large: { figure: arc({ maxWidth: "46rem" }) },
      full: { figure: arc({ maxWidth: "100%" }) },
    },
    align: {
      start: {},
      center: { figure: arc({ marginInline: "auto" }) },
      end: { figure: arc({ marginInlineStart: "auto" }) },
    },
  },
  defaults: { size: "large", align: "center" },
});

function alignOf(format: ElementFormatType): "start" | "center" | "end" {
  if (format === "left" || format === "start") return "start";
  if (format === "right" || format === "end") return "end";
  return "center";
}

export interface DrawingViewProps {
  data: DrawingData;
  format?: ElementFormatType;
  selected?: boolean;
  renderViewer?: (data: DrawingData) => Child;
  actions?: Child;
}

/** Displays a drawing via `renderViewer` (e.g. `@barqjs/diagram`), a stored image, or an empty prompt. */
export function DrawingView(props: DrawingViewProps) {
  const media = useEditorMedia();

  function cls() {
    return drawingStyles({
      size: props.data.size ?? "large",
      align: alignOf(props.format ?? ""),
    });
  }

  function imageSrc(): string | undefined {
    if (props.data.src !== undefined && props.data.src !== "") return props.data.src;
    if (props.data.fileId !== undefined && props.data.fileId !== "") {
      return media().fileUrl?.(props.data.fileId);
    }
    return undefined;
  }

  function renderStage(): Child {
    if (props.renderViewer !== undefined && props.data.scene !== undefined) {
      return props.renderViewer(props.data);
    }
    const src = imageSrc();
    if (src !== undefined) {
      return <Image src={src} alt={props.data.alt} aspectRatio={3 / 2} fit="contain" />;
    }
    return (
      <div class={cls().emptyWrap}>
        <EmptyState
          placement="section"
          icon={<PenTool />}
          heading="Empty drawing"
          description="Open the whiteboard editor to sketch a diagram."
        />
      </div>
    );
  }

  return (
    <figure
      class={arc(
        cls().figure,
        props.selected === true ? documentStyles().blockSelected : undefined,
      )}
      data-slot="editor-drawing"
    >
      <div class={cls().stage}>{renderStage()}</div>
      <Show when={props.data.caption.trim() !== ""}>
        <figcaption class={cls().caption} dir="auto">
          {props.data.caption}
        </figcaption>
      </Show>
      {props.actions}
    </figure>
  );
}

function DrawingBlockComponent(props: BlockProps<DrawingData>) {
  const editor = useLexicalEditor();
  const [editing, setEditing] = createSignal(false, { ownedWrite: true });
  const [draft, setDraft] = createSignal<DrawingData>(props.data, { ownedWrite: true });
  const altId = createUniqueId();
  const captionId = createUniqueId();
  const srcId = createUniqueId();
  const cls = drawingStyles();

  function opts(): DrawingExtensionOptions | undefined {
    return drawingOptions.read(editor);
  }

  function openDialog(): void {
    setDraft(structuredClone(props.data));
    setEditing(true);
  }

  function renderForm(): Child {
    const custom = opts()?.renderEditor;
    return (
      <div class={cls.form} data-slot="drawing-editor-form">
        <Show
          when={custom !== undefined}
          fallback={
            <Field>
              <FieldLabel for={srcId}>Diagram image URL</FieldLabel>
              <Input
                id={srcId}
                class={cls.sceneInput}
                dir="ltr"
                value={draft().src ?? ""}
                placeholder="https://… or data:image/svg+xml,…"
                onInput={(e: Event) =>
                  setDraft({ ...draft(), src: (e.currentTarget as HTMLInputElement).value })
                }
              />
            </Field>
          }
        >
          {custom?.({ data: draft(), onChange: setDraft })}
        </Show>
        <Field>
          <FieldLabel for={altId}>Alt text</FieldLabel>
          <Textarea
            id={altId}
            rows={2}
            dir="auto"
            value={draft().alt}
            placeholder="Describe what the diagram shows"
            onInput={(e: Event) =>
              setDraft({ ...draft(), alt: (e.currentTarget as HTMLTextAreaElement).value })
            }
          />
        </Field>
        <Field>
          <FieldLabel for={captionId}>Caption</FieldLabel>
          <Input
            id={captionId}
            dir="auto"
            value={draft().caption}
            placeholder="Optional caption"
            onInput={(e: Event) =>
              setDraft({ ...draft(), caption: (e.currentTarget as HTMLInputElement).value })
            }
          />
        </Field>
      </div>
    );
  }

  return (
    <>
      <DrawingView
        data={props.data}
        format={props.format}
        selected={props.selected}
        renderViewer={opts()?.renderViewer}
        actions={
          <Show when={props.editable}>
            <BlockEditActions class={cls.actions} onEdit={openDialog} />
          </Show>
        }
      />
      <Show when={props.editable}>
        <BlockEditDialog
          open={editing()}
          onOpenChange={setEditing}
          heading="Edit drawing"
          form={renderForm()}
          preview={<DrawingView data={draft()} renderViewer={opts()?.renderViewer} />}
          onSave={() => props.setData(draft())}
        />
      </Show>
    </>
  );
}

/** Whiteboard drawing block stored as `{ type: "diagram", fileId?, sceneFileId?, scene?, alt, caption, size? }`. */
export const DrawingBlock = defineBlock<DrawingData>({
  type: "diagram",
  label: "Drawing",
  group: (messages) => messages.mediaBlocks,
  icon: () => <PenTool />,
  keywords: ["whiteboard", "diagram", "sketch", "excalidraw", "drawing"],
  defaultData: () => ({ alt: "", caption: "", size: "large" }),
  component: DrawingBlockComponent,
  toMarkdown: (data) => {
    const label = data.caption.trim() || data.alt.trim() || "Drawing";
    return data.src ? `![${label}](${data.src})` : `[Drawing: ${label}]`;
  },
});

export function $isDrawingNode(node: LexicalNode | null | undefined): boolean {
  return node?.getType() === "diagram";
}

/**
 * Whiteboard drawing extension: pairs with `@barqjs/diagram`'s `DiagramEditor`
 * and `DiagramViewer` via `renderEditor` / `renderViewer`, or renders stored
 * diagram images with alt text, captions, sizes, and alignment.
 */
export function drawingExtension(options: DrawingExtensionOptions = {}): EditorExtension {
  return defineEditorExtension({
    name: "arc/drawing",
    dependencies: [DrawingBlock],
    register: (editor) => drawingOptions.provide(editor, options),
    blockMenu: sizeAndAlignment($isDrawingNode),
    render: {
      diagram: (node, scope) => {
        const data = storedBlockData<DrawingData>(DrawingBlock, node);
        return (
          <DrawingView
            data={data}
            format={(typeof node.format === "string" ? node.format : "") as ElementFormatType}
            renderViewer={options.renderViewer}
            actions={
              <Show when={scope.editing}>
                <BlockEditActions class={drawingStyles().actions} label={scope.messages.edit} />
              </Show>
            }
          />
        );
      },
    },
  });
}
