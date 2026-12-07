import { type Child, Loading, Show, children, lazy } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { CheckCircle2 } from "@barqjs/lucide/icons/check-circle-2";
import { RefreshCw } from "@barqjs/lucide/icons/refresh-cw";
import { Smartphone } from "@barqjs/lucide/icons/smartphone";
import { XCircle } from "@barqjs/lucide/icons/x-circle";
import { Button } from "@barqjs/ui/button";
import { Spinner } from "@barqjs/ui/spinner";

import { arcLayer as arc } from "../layer.ts";
import { Given } from "../lib/given.tsx";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  bg,
  edge,
  fg,
  gap,
  glyph,
  layout,
  place,
  rounded,
  space,
  surface,
  tone,
  type,
} from "../style/index.ts";
import { CopyButton } from "./copy-button.tsx";
import type { QrErrorCorrectionLevel } from "./qr-encode.ts";

// The encoder is the bulk of this module and a page shows a code only at a
// pairing or an enrolment step, so it arrives with the first code drawn; the
// frame keeps its size meanwhile.
const QrSvg = lazy(() => import("./qr-svg.tsx"), { export: "QrSvg" });

export const qrCodeStyles = variants({
  slots: {
    frame: arc(edge.all, rounded.lg, layout.inlineCentre, surface.optical, {
      overflow: "hidden",
    }),
    svg: arc({ display: "block" }),
  },
});

export type QrCodeSlots = ReturnType<typeof qrCodeStyles>;

export interface QrCodeProps extends Customisable<QrCodeSlots> {
  /** Data encoded into the QR code (URL, `otpauth://`, credential offer, etc.). */
  value: string;
  /** Rendered square size in pixels. @default 180 */
  size?: number;
  /** Quiet zone modules around the code. @default 2 */
  quietZone?: number;
  /** Error correction level (`"H"` tolerates a centred brand mark). @default "M" */
  level?: QrErrorCorrectionLevel;
  /** Accessible label describing what scanning the QR code does. */
  label?: string;
  id?: string;
}

/**
 * Crisp, zero-dependency, SSR-safe SVG QR code component rendered on a high-contrast
 * white backing so mobile cameras scan reliably in both light and dark themes.
 */
export function QrCode(props: QrCodeProps) {
  function cls(): QrCodeSlots {
    return parts(qrCodeStyles(), props.classes);
  }

  function quiet(): number {
    return props.quietZone ?? 2;
  }

  function px(): number {
    return props.size ?? 180;
  }

  return (
    <div
      id={props.id}
      role="img"
      aria-label={props.label ?? "QR code"}
      class={arc(cls().frame, props.class, props.className)}
      data-slot="qr-code"
    >
      <Loading
        fallback={
          <svg class={cls().svg} width={px()} height={px()} aria-hidden="true">
            <rect width="100%" height="100%" fill="white" />
          </svg>
        }
      >
        <QrSvg
          value={props.value}
          quietZone={quiet()}
          size={px()}
          level={props.level}
          class={cls().svg}
        />
      </Loading>
    </div>
  );
}

// --- QrVerificationCard -------------------------------------------------------

export type QrVerificationStatus = "pending" | "verifying" | "verified" | "expired" | "failed";

export const qrVerificationStyles = variants({
  slots: {
    root: arc(surface.card, layout.column, layout.centre, gap[4], place.paddedWell),
    stage: arc(layout.relative, layout.inlineCentre),
    overlay: arc(place.cover, layout.column, layout.centre, gap[2], rounded.lg, bg.card, {
      opacity: "0.94",
    }),
    statusIcon: arc(fg.tone, { "& > svg": { width: space.x10, height: space.x10 } }),
    message: arc(type.label),
    hint: arc(type.meta),
    manualRow: arc(surface.sunken, edge.all, rounded.md, layout.row, gap[2], place.paddedStrip, {
      maxWidth: "100%",
    }),
    manualCode: arc(type.mono, type.xs, layout.minZero, { overflowWrap: "anywhere" }),
    actions: arc(layout.row, layout.wrap, layout.centre, gap[2]),
  },
  variants: {
    status: {
      pending: { statusIcon: tone.info },
      verifying: { statusIcon: tone.info },
      verified: { statusIcon: tone.success },
      expired: { statusIcon: tone.warning },
      failed: { statusIcon: tone.danger },
    },
  },
  defaults: { status: "pending" },
});

export type QrVerificationSlots = ReturnType<typeof qrVerificationStyles>;

export interface QrVerificationCardProps extends Customisable<QrVerificationSlots> {
  value: string;
  status: QrVerificationStatus;
  /** Primary status message below the QR code. */
  message?: Child;
  /** Secondary helper text (e.g. "Open your authenticator app"). */
  hint?: Child;
  /** Optional mobile deep link (e.g. `openid4vp://...`) shown as a button. */
  deepLinkHref?: string;
  deepLinkLabel?: string;
  /** Optional manual secret or code shown with a copy button. */
  manualCode?: string;
  /** Retry handler offered when `status` is `"expired"` or `"failed"`. */
  onRetry?: () => void;
  retryLabel?: string;
  size?: number;
  label?: string;
  id?: string;
}

/**
 * Interactive QR verification / pairing card with live status overlays
 * (`pending`, `verifying`, `verified`, `expired`, `failed`), mobile deep-link
 * launch button, copyable manual fallback code, and retry action.
 */
export function QrVerificationCard(props: QrVerificationCardProps) {
  const message = children(() => props.message);
  function cls(): QrVerificationSlots {
    return parts(qrVerificationStyles({ status: props.status }), props.classes);
  }

  function defaultMessage(): string {
    switch (props.status) {
      case "pending":
        return "Scan the QR code with your mobile app";
      case "verifying":
        return "Verifying…";
      case "verified":
        return "Verified";
      case "expired":
        return "QR code expired";
      case "failed":
        return "Verification failed";
      default:
        return "Scan the QR code with your mobile app";
    }
  }

  return (
    <section
      id={props.id}
      class={arc(cls().root, props.class, props.className)}
      data-slot="qr-verification-card"
      data-status={props.status}
    >
      <div class={cls().stage}>
        <QrCode value={props.value} size={props.size ?? 192} label={props.label} />
        <Show when={props.status !== "pending"}>
          <div class={cls().overlay} role="status">
            <span class={cls().statusIcon} aria-hidden="true">
              <Show when={props.status === "verifying"}>
                <Spinner />
              </Show>
              <Show when={props.status === "verified"}>
                <CheckCircle2 />
              </Show>
              <Show when={props.status === "expired"}>
                <RefreshCw />
              </Show>
              <Show when={props.status === "failed"}>
                <XCircle />
              </Show>
            </span>
          </div>
        </Show>
      </div>

      <div class={arc(layout.column, gap[1])}>
        <p class={cls().message}>{message.isEmpty() ? defaultMessage() : message()}</p>
        <Given part={props.hint}>{(hint) => <p class={cls().hint}>{hint()}</p>}</Given>
      </div>

      <Show when={props.manualCode !== undefined && props.status === "pending"}>
        <div class={cls().manualRow}>
          <code class={cls().manualCode} dir="ltr">
            {props.manualCode}
          </code>
          <CopyButton value={props.manualCode ?? ""} label="Copy manual code" />
        </div>
      </Show>

      <div class={cls().actions}>
        <Show when={props.deepLinkHref !== undefined && props.status === "pending"}>
          <Button variant="outline" size="sm" href={props.deepLinkHref}>
            <Smartphone class={glyph.sm} aria-hidden="true" />
            {props.deepLinkLabel ?? "Open on this device"}
          </Button>
        </Show>
        <Show
          when={
            props.onRetry !== undefined && (props.status === "expired" || props.status === "failed")
          }
        >
          <Button type="button" size="sm" onPress={() => props.onRetry?.()}>
            <RefreshCw aria-hidden="true" />
            {props.retryLabel ?? "Try again"}
          </Button>
        </Show>
      </div>
    </section>
  );
}
