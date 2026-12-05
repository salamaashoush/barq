import type { Child } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Pencil } from "@barqjs/lucide/icons/pencil";
import { on } from "@barqjs/ui/conditions";
import { Button } from "@barqjs/ui/button";

import {
  type Customisable,
  ENGLISH,
  Given,
  parts,
  ResponsiveOverlay,
  useArcMessages,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  edge,
  gap,
  layout,
  place,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";

export const blockEditStyles = variants({
  slots: {
    overlay: arc({ [on.md]: { maxWidth: "60rem" } }),
    body: arc({
      display: "grid",
      gap: space.x5,
      gridTemplateColumns: "repeat(auto-fit, minmax(min(20rem, 100%), 1fr))",
      alignItems: "start",
    }),
    form: arc(layout.column, gap[3], layout.minZero),
    previewPane: arc(layout.column, gap[2], layout.minZero, {
      [on.md]: { position: "sticky", top: space.x2 },
    }),
    previewLabel: arc(type.meta, type.strong),
    previewBox: arc(surface.sunken, edge.all, rounded.lg, place.padded, layout.minZero),
    footer: arc(layout.row, layout.end, gap[2]),
  },
});

export type BlockEditSlots = ReturnType<typeof blockEditStyles>;

export interface BlockEditDialogProps extends Customisable<BlockEditSlots> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  heading: string;
  description?: string;
  /** The editable fields for the block. */
  form: Child;
  /** Optional live preview rendered beside the form on desktop and below on mobile. */
  preview?: Child;
  previewLabel?: string;
  /** Commits the draft as a single undo step and closes the dialog. */
  onSave: () => void;
  saveLabel?: string;
  cancelLabel?: string;
  saveDisabled?: boolean;
  /** Optional leading footer action (e.g. Delete block). */
  leadingAction?: Child;
}

/**
 * Shared one-undo-step setup dialog for structured editor blocks (charts,
 * graphs, drawings, and custom `defineBlock` extensions), pairing editable
 * fields with a live preview of how readers will see the block.
 */
export function BlockEditDialog(props: BlockEditDialogProps) {
  const messages = useArcMessages(ENGLISH);
  function cls(): BlockEditSlots {
    return parts(blockEditStyles(), props.classes);
  }
  return (
    <ResponsiveOverlay
      heading={props.heading}
      description={props.description}
      open={props.open}
      onOpenChange={props.onOpenChange}
      classes={{ root: arc(cls().overlay, props.class, props.className) }}
      footer={
        <>
          {props.leadingAction}
          <Button variant="ghost" size="sm" onPress={() => props.onOpenChange(false)}>
            {props.cancelLabel ?? messages().cancel}
          </Button>
          <Button
            size="sm"
            disabled={props.saveDisabled === true}
            onPress={() => {
              props.onSave();
              props.onOpenChange(false);
            }}
          >
            {props.saveLabel ?? messages().save}
          </Button>
        </>
      }
    >
      <div class={cls().body} data-slot="block-edit-dialog">
        <div class={cls().form} data-slot="block-edit-form">
          {props.form}
        </div>
        <Given part={props.preview}>
          {(preview) => (
            <div class={cls().previewPane} data-slot="block-edit-preview">
              <span class={cls().previewLabel}>{props.previewLabel ?? "Preview"}</span>
              <div class={cls().previewBox}>{preview()}</div>
            </div>
          )}
        </Given>
      </div>
    </ResponsiveOverlay>
  );
}

export interface BlockEditActionsProps {
  class?: string;
  label?: string;
  onEdit?: () => void;
}

/** Edit trigger bar rendered under structured editor blocks while editing, shared with SSR previews. */
export function BlockEditActions(props: BlockEditActionsProps) {
  const messages = useArcMessages(ENGLISH);
  return (
    <div class={props.class}>
      <Button type="button" size="sm" variant="ghost" onPress={props.onEdit}>
        <Pencil aria-hidden="true" />
        {props.label ?? messages().edit}
      </Button>
    </div>
  );
}
