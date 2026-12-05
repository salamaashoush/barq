import { type Child, Show } from "@barqjs/core";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@barqjs/ui/drawer";

import { Given } from "../lib/given.tsx";
import type { ResponsiveOverlaySlots } from "./responsive-overlay.tsx";

export interface OverlaySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  hasTrigger: boolean;
  trigger?: Child;
  heading: Child;
  leading?: Child;
  description?: Child;
  footer?: Child;
  classes: ResponsiveOverlaySlots;
  root: string;
  children: Child;
}

/** `ResponsiveOverlay` as a sheet from the bottom, dragged down to close. */
export function OverlaySheet(props: OverlaySheetProps) {
  return (
    <Drawer open={props.open} onOpenChange={props.onOpenChange}>
      <Show when={props.hasTrigger}>
        <DrawerTrigger>{props.trigger}</DrawerTrigger>
      </Show>
      <DrawerContent class={props.root} data-slot="responsive-overlay" data-presentation="sheet">
        {/* From the start, as its dialog is and as the body under it reads. */}
        <DrawerHeader class={props.classes.header} centered={false}>
          {props.leading}
          <DrawerTitle class={props.classes.title}>{props.heading}</DrawerTitle>
          <Given part={props.description}>
            {(description) => (
              <DrawerDescription class={props.classes.description}>
                {description()}
              </DrawerDescription>
            )}
          </Given>
        </DrawerHeader>
        {props.children}
        <Given part={props.footer}>
          {(footer) => <DrawerFooter class={props.classes.footer}>{footer()}</DrawerFooter>}
        </Given>
      </DrawerContent>
    </Drawer>
  );
}
