import type { EmptyStateProps } from "@barqjs/arc";
import { arcLayer as arc } from "@barqjs/arc/style";

/** Centres a section-placed `EmptyState` inside a workbench panel's empty area. */
export const centeredEmptyState: NonNullable<EmptyStateProps["classes"]> = {
  root: arc({ alignItems: "center", textAlign: "center" }),
  header: arc({ justifyItems: "center", textAlign: "center" }),
  body: arc({ alignItems: "center", paddingInlineStart: "0px" }),
  actions: arc({ justifyContent: "center", paddingInlineStart: "0px" }),
};
