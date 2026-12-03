import { For, Show, createSignal, createUniqueId } from "@barqjs/core";
import { variants } from "@barqjs/css";
import { Fingerprint } from "@barqjs/lucide/icons/fingerprint";
import { KeyRound } from "@barqjs/lucide/icons/key-round";
import { Pencil } from "@barqjs/lucide/icons/pencil";
import { ShieldCheck } from "@barqjs/lucide/icons/shield-check";
import { Trash2 } from "@barqjs/lucide/icons/trash-2";
import { Badge } from "@barqjs/ui/badge";
import { Button } from "@barqjs/ui/button";
import { Field, FieldDescription, FieldLabel } from "@barqjs/ui/field";
import { Input } from "@barqjs/ui/input";

import { arcLayer as arc } from "../layer.ts";
import { type Customisable, parts } from "../lib/parts.ts";
import {
  edge,
  gap,
  glyph,
  layout,
  place,
  plainList,
  rounded,
  space,
  surface,
  type,
} from "../style/index.ts";
import { InlineAlert } from "./alert.tsx";
import { RecoveryCodes } from "./auth.tsx";
import { confirm } from "./confirm.tsx";
import { CopyButton } from "./copy-button.tsx";
import { EmptyState } from "./empty-state.tsx";
import { type Moment, RelativeTime } from "./format.tsx";
import { IconButton } from "./icon-button.tsx";
import { QrCode } from "./qr-code.tsx";
import { Status } from "./status.tsx";

// --- PasskeyManager -----------------------------------------------------------

export interface PasskeyItem {
  id: string;
  name: string;
  createdAt: Moment;
  lastUsedAt?: Moment | null;
  synced?: boolean;
}

export const securitySettingsStyles = variants({
  slots: {
    card: arc(surface.card, layout.column, { overflow: "hidden" }),
    header: arc(layout.row, layout.between, layout.wrap, gap[3], edge.bottom, place.paddedBar, {
      paddingBlock: space.x3,
    }),
    headerText: arc(layout.column, gap[0.5], layout.grow, layout.minZero, { flexBasis: "16rem" }),
    titleRow: arc(layout.row, layout.wrap, gap[2]),
    title: arc(type.subheading, type.strong),
    description: arc(type.meta),
    list: arc(plainList, layout.column),
    row: arc(layout.row, layout.wrap, layout.between, gap[3], place.paddedBar, place.dividedItem),
    rowMain: arc(layout.column, gap[0.5], layout.grow, layout.minZero, { flexBasis: "14rem" }),
    rowTitle: arc(layout.row, layout.wrap, gap[2], type.label, glyph.sm),
    rowMeta: arc(layout.row, layout.wrap, gap[3], type.meta),
    rowActions: arc(layout.row, gap[1], layout.noShrink),
    renameRow: arc(layout.row, layout.wrap, gap[2], layout.grow),
    renameInput: arc({ maxWidth: "16rem" }),
    body: arc(layout.column, gap[4], { padding: space.x4 }),
    setupGrid: arc(layout.row, layout.wrap, gap[6], { alignItems: "flex-start" }),
    setupSteps: arc(layout.column, gap[3], layout.grow, layout.minZero, { flexBasis: "16rem" }),
    secretBox: arc(
      surface.sunken,
      edge.all,
      rounded.md,
      layout.row,
      gap[2],
      place.paddedStrip,
      layout.fitWidth,
    ),
    secretText: arc(type.mono, type.xs, layout.minZero, { overflowWrap: "anywhere" }),
    otpInput: arc(type.mono, { maxWidth: "12rem", letterSpacing: "0.18em" }),
    actions: arc(layout.row, layout.wrap, gap[2]),
    empty: arc({ padding: space.x4 }),
  },
});

export type SecuritySettingsSlots = ReturnType<typeof securitySettingsStyles>;

export interface PasskeyManagerProps extends Customisable<SecuritySettingsSlots> {
  passkeys: readonly PasskeyItem[];
  supported?: boolean;
  onAdd?: () => unknown;
  onRename?: (id: string, name: string) => unknown;
  onRemove?: (id: string) => unknown;
  adding?: boolean;
  title?: string;
  description?: string;
  id?: string;
}

/**
 * Account security card for registering, renaming, and removing WebAuthn
 * passkeys.
 */
export function PasskeyManager(props: PasskeyManagerProps) {
  const [editingId, setEditingId] = createSignal<string | undefined>(undefined, {
    ownedWrite: true,
  });
  const [draftName, setDraftName] = createSignal("", { ownedWrite: true });
  const [busyId, setBusyId] = createSignal<string | undefined>(undefined, { ownedWrite: true });

  function cls(): SecuritySettingsSlots {
    return parts(securitySettingsStyles(), props.classes);
  }

  function startRename(item: PasskeyItem): void {
    setEditingId(item.id);
    setDraftName(item.name);
  }

  async function saveRename(item: PasskeyItem): Promise<void> {
    const trimmed = draftName().trim();
    if (!trimmed || !props.onRename) {
      setEditingId(undefined);
      return;
    }
    setBusyId(item.id);
    try {
      await props.onRename(item.id, trimmed);
      setEditingId(undefined);
    } finally {
      setBusyId(undefined);
    }
  }

  async function removeItem(item: PasskeyItem): Promise<void> {
    if (!props.onRemove) return;
    const ok = await confirm({
      title: `Remove passkey "${item.name}"?`,
      description: "You will no longer be able to sign in with this passkey.",
      confirmLabel: "Remove passkey",
      tone: "danger",
    });
    if (!ok) return;
    setBusyId(item.id);
    try {
      await props.onRemove(item.id);
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <section
      id={props.id}
      class={arc(cls().card, props.class, props.className)}
      data-slot="passkey-manager"
    >
      <header class={cls().header}>
        <div class={cls().headerText}>
          <h3 class={cls().title}>{props.title ?? "Passkeys"}</h3>
          <p class={cls().description}>
            {props.description ??
              "Sign in with fingerprint, face, or device PIN without typing a password."}
          </p>
        </div>
        <Show when={props.supported !== false && props.onAdd !== undefined}>
          <Button
            type="button"
            size="sm"
            disabled={props.adding === true}
            onPress={() => void props.onAdd?.()}
          >
            <Fingerprint aria-hidden="true" />
            Add passkey
          </Button>
        </Show>
      </header>

      <Show
        when={props.passkeys.length > 0}
        fallback={
          <div class={cls().empty}>
            <EmptyState
              placement="section"
              icon={<KeyRound />}
              heading="No passkeys registered"
              description="Add a passkey on each device you sign in from."
            />
          </div>
        }
      >
        <ul class={cls().list} aria-label={props.title ?? "Passkeys"}>
          <For each={props.passkeys}>
            {(item) => (
              <li class={cls().row} data-slot="passkey-row">
                <Show
                  when={editingId() === item.id}
                  fallback={
                    <>
                      <div class={cls().rowMain}>
                        <span class={cls().rowTitle}>
                          <KeyRound aria-hidden="true" />
                          <span>{item.name}</span>
                          <Show when={item.synced === true}>
                            <Badge variant="secondary">Synced</Badge>
                          </Show>
                        </span>
                        <span class={cls().rowMeta}>
                          <span>
                            Added <RelativeTime value={item.createdAt} />
                          </span>
                          <span>
                            <Show
                              when={item.lastUsedAt !== undefined && item.lastUsedAt !== null}
                              fallback="Never used"
                            >
                              Last used <RelativeTime value={item.lastUsedAt ?? item.createdAt} />
                            </Show>
                          </span>
                        </span>
                      </div>
                      <div class={cls().rowActions}>
                        <Show when={props.onRename !== undefined}>
                          <IconButton
                            size="sm"
                            variant="ghost"
                            label={`Rename ${item.name}`}
                            isDisabled={busyId() === item.id}
                            onPress={() => startRename(item)}
                          >
                            <Pencil />
                          </IconButton>
                        </Show>
                        <Show when={props.onRemove !== undefined}>
                          <IconButton
                            size="sm"
                            variant="ghost"
                            label={`Remove ${item.name}`}
                            isDisabled={busyId() === item.id}
                            onPress={() => void removeItem(item)}
                          >
                            <Trash2 />
                          </IconButton>
                        </Show>
                      </div>
                    </>
                  }
                >
                  <div class={cls().renameRow}>
                    <Input
                      class={cls().renameInput}
                      aria-label="Passkey name"
                      value={draftName()}
                      onInput={(e: Event) =>
                        setDraftName((e.currentTarget as HTMLInputElement).value)
                      }
                      onKeyDown={(e: KeyboardEvent) => {
                        if (e.key === "Enter") void saveRename(item);
                        if (e.key === "Escape") setEditingId(undefined);
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={busyId() === item.id || !draftName().trim()}
                      onPress={() => void saveRename(item)}
                    >
                      Save
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onPress={() => setEditingId(undefined)}
                    >
                      Cancel
                    </Button>
                  </div>
                </Show>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </section>
  );
}

// --- TwoFactorSetup -----------------------------------------------------------

export interface TotpEnrollment {
  uri: string;
  secret: string;
}

export interface TwoFactorSetupProps extends Customisable<SecuritySettingsSlots> {
  enabled: boolean;
  /** Active TOTP enrollment challenge (QR URI + manual secret) when setting up. */
  enrollment?: TotpEnrollment;
  /** Newly issued one-time recovery codes to display once. */
  recoveryCodes?: readonly string[];
  error?: string;
  pending?: boolean;
  onStart?: () => unknown;
  onConfirm?: (code: string) => unknown;
  onCancelEnrollment?: () => void;
  onRegenerateCodes?: () => unknown;
  onDisable?: () => unknown;
  title?: string;
  description?: string;
  id?: string;
}

/**
 * Account security card for enrolling, verifying, regenerating recovery codes,
 * and disabling authenticator-app (TOTP) two-factor authentication.
 */
export function TwoFactorSetup(props: TwoFactorSetupProps) {
  const codeId = createUniqueId();
  const [code, setCode] = createSignal("", { ownedWrite: true });

  function cls(): SecuritySettingsSlots {
    return parts(securitySettingsStyles(), props.classes);
  }

  async function handleDisable(): Promise<void> {
    if (!props.onDisable) return;
    const ok = await confirm({
      title: "Disable two-factor authentication?",
      description: "Your account will only be protected by your primary sign-in method.",
      confirmLabel: "Disable 2FA",
      tone: "danger",
    });
    if (ok) await props.onDisable();
  }

  function submitCode(event: SubmitEvent): void {
    event.preventDefault();
    const cleaned = code().replace(/\s+/g, "");
    if (!cleaned) return;
    void props.onConfirm?.(cleaned);
  }

  return (
    <section
      id={props.id}
      class={arc(cls().card, props.class, props.className)}
      data-slot="two-factor-setup"
      data-enabled={props.enabled ? "" : undefined}
    >
      <header class={cls().header}>
        <div class={cls().headerText}>
          <div class={cls().titleRow}>
            <h3 class={cls().title}>{props.title ?? "Two-factor authentication"}</h3>
            <Status tone={props.enabled ? "success" : "neutral"}>
              {props.enabled ? "Enabled" : "Off"}
            </Status>
          </div>
          <p class={cls().description}>
            {props.description ??
              "Require a 6-digit verification code from an authenticator app when signing in."}
          </p>
        </div>

        <Show
          when={!props.enabled && props.enrollment === undefined && props.onStart !== undefined}
        >
          <Button
            type="button"
            size="sm"
            disabled={props.pending === true}
            onPress={() => void props.onStart?.()}
          >
            <ShieldCheck aria-hidden="true" />
            Set up authenticator
          </Button>
        </Show>

        <Show when={props.enabled && props.enrollment === undefined}>
          <div class={cls().actions}>
            <Show when={props.onRegenerateCodes !== undefined}>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={props.pending === true}
                onPress={() => void props.onRegenerateCodes?.()}
              >
                Regenerate codes
              </Button>
            </Show>
            <Show when={props.onDisable !== undefined}>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={props.pending === true}
                onPress={() => void handleDisable()}
              >
                Disable
              </Button>
            </Show>
          </div>
        </Show>
      </header>

      <Show
        when={
          props.error !== undefined ||
          props.enrollment !== undefined ||
          (props.recoveryCodes?.length ?? 0) > 0
        }
      >
        <div class={cls().body}>
          <Show when={props.error !== undefined}>
            <InlineAlert tone="danger" title={props.error ?? ""} />
          </Show>

          <Show when={props.enrollment !== undefined}>
            <div class={cls().setupGrid}>
              <QrCode
                value={props.enrollment?.uri ?? ""}
                size={168}
                label="Authenticator app setup QR code"
              />
              <form class={cls().setupSteps} onSubmit={submitCode}>
                <p class={type.body}>
                  Scan this QR code with your authenticator app, or enter the setup key manually:
                </p>
                <div class={cls().secretBox}>
                  <code class={cls().secretText} dir="ltr">
                    {props.enrollment?.secret ?? ""}
                  </code>
                  <CopyButton value={props.enrollment?.secret ?? ""} label="Copy setup key" />
                </div>
                <Field>
                  <FieldLabel for={codeId}>Verification code</FieldLabel>
                  <Input
                    id={codeId}
                    class={cls().otpInput}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    placeholder="123456"
                    value={code()}
                    onInput={(e: Event) => setCode((e.currentTarget as HTMLInputElement).value)}
                  />
                  <FieldDescription>
                    Enter the 6-digit code shown in your authenticator app to confirm.
                  </FieldDescription>
                </Field>
                <div class={cls().actions}>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={props.pending === true || !code().trim()}
                  >
                    Verify and enable
                  </Button>
                  <Show when={props.onCancelEnrollment !== undefined}>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onPress={() => {
                        setCode("");
                        props.onCancelEnrollment?.();
                      }}
                    >
                      Cancel
                    </Button>
                  </Show>
                </div>
              </form>
            </div>
          </Show>

          <Show when={(props.recoveryCodes?.length ?? 0) > 0}>
            <RecoveryCodes codes={props.recoveryCodes ?? []} />
          </Show>
        </div>
      </Show>
    </section>
  );
}
