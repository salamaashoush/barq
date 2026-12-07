import { type Child, Show } from "@barqjs/core";
import { ShieldCheck } from "@barqjs/lucide/icons/shield-check";

import { Link } from "@barqjs/arc";

import { webLink } from "./failure.ts";

export interface ConnectNoteProps {
  /** What connecting means, in a sentence. */
  children: Child;
  /** Where to read more. Drawn only for an `http` or `https` address. */
  href?: string;
  /** @default "Learn more" */
  linkLabel?: string;
}

/**
 * The line along a connect dialog's foot: a shield, a sentence on what
 * connecting does, and a link to read more.
 *
 * ```tsx
 * <ConnectDialog footer={<ConnectNote href="https://example.com/wallets">Connecting shares your address.</ConnectNote>} … />
 * ```
 */
export function ConnectNote(props: ConnectNoteProps) {
  return (
    <>
      <ShieldCheck aria-hidden="true" />
      <span>
        {props.children}
        <Show when={webLink(props.href)}>
          {(href: () => string) => (
            <>
              {" "}
              <Link href={href()} external color="inherit">
                {props.linkLabel ?? "Learn more"}
              </Link>
            </>
          )}
        </Show>
      </span>
    </>
  );
}
