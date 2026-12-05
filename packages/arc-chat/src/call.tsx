import {
  type Child,
  For,
  Show,
  createEffect,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import { longPress } from "@barqjs/aria/interactions";
import { announce } from "@barqjs/aria/live";
import { controllable } from "@barqjs/aria/utils";
import { Ellipsis } from "@barqjs/lucide/icons/ellipsis";
import { Maximize } from "@barqjs/lucide/icons/maximize";
import { Minimize } from "@barqjs/lucide/icons/minimize";
import { Pin } from "@barqjs/lucide/icons/pin";
import { PinOff } from "@barqjs/lucide/icons/pin-off";
import { Volume2 } from "@barqjs/lucide/icons/volume-2";
import { VolumeOff } from "@barqjs/lucide/icons/volume-off";
import { Mic } from "@barqjs/lucide/icons/mic";
import { MicOff } from "@barqjs/lucide/icons/mic-off";
import { MonitorUp } from "@barqjs/lucide/icons/monitor-up";
import { Phone } from "@barqjs/lucide/icons/phone";
import { PhoneOff } from "@barqjs/lucide/icons/phone-off";
import { Settings } from "@barqjs/lucide/icons/settings";
import { Video } from "@barqjs/lucide/icons/video";
import { VideoOff } from "@barqjs/lucide/icons/video-off";
import { ref as makeRef } from "@barqjs/primitives/refs";
import { Button } from "@barqjs/ui/button";
import { on } from "@barqjs/ui/conditions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@barqjs/ui/dropdown-menu";
import { type RenderPart, partRender } from "@barqjs/ui/slot";
import { tokens } from "@barqjs/ui/theme/tokens";

import { arcLayer as arc } from "@barqjs/arc/style";
import { type Customisable, Given, parts } from "@barqjs/arc";
import {
  bg,
  edge,
  gap,
  interaction,
  layout,
  place,
  rounded,
  space,
  surface,
  type,
} from "@barqjs/arc/style";
import { AvatarStack, type Person } from "@barqjs/arc";
import { Duration, type Moment } from "@barqjs/arc";
import { IconButton } from "@barqjs/arc";
import { useArcMessages } from "@barqjs/arc";
import { PersonAvatar } from "@barqjs/arc";
import { Status } from "@barqjs/arc";
import { Toolbar } from "@barqjs/arc";
import { time } from "./model.ts";
import * as english from "@barqjs/arc/english";

const WORDS = {
  microphone: english.microphone,
  microphoneOff: english.microphoneOff,
  camera: english.camera,
  cameraOff: english.cameraOff,
  presenting: english.presenting,
  poorConnection: english.poorConnection,
  participantActions: english.participantActions,
  unpinParticipant: english.unpinParticipant,
  pinParticipant: english.pinParticipant,
  unmute: english.unmute,
  unmuteForMe: english.unmuteForMe,
  mute: english.mute,
  muteForMe: english.muteForMe,
  exitFullScreen: english.exitFullScreen,
  enterFullScreen: english.enterFullScreen,
  call: english.call,
  participants: english.participants,
  speaker: english.speaker,
  callControls: english.callControls,
  turnOnCamera: english.turnOnCamera,
  turnOffCamera: english.turnOffCamera,
  stopSharing: english.stopSharing,
  shareScreen: english.shareScreen,
  devices: english.devices,
  leaveCall: english.leaveCall,
  incomingVideoCall: english.incomingVideoCall,
  incomingVoiceCall: english.incomingVoiceCall,
  incomingCall: english.incomingCall,
  decline: english.decline,
  accept: english.accept,
  callInProgress: english.callInProgress,
  returnToCall: english.returnToCall,
  joinCall: english.joinCall,
};

/** Someone in a call, and the media the app hands arc to draw. */
export interface CallParticipant {
  id: string;
  person: Person;
  /** Their camera. WebRTC stays in the app; arc only draws what it is given. */
  stream?: MediaStream | null;
  /** Their shared screen, drawn in place of the camera while it is there. */
  screen?: MediaStream | null;
  muted?: boolean;
  videoOff?: boolean;
  speaking?: boolean;
  /** The reader: their camera is mirrored and their own audio never played. */
  local?: boolean;
  connection?: "good" | "poor";
}

export const callStyles = variants({
  slots: {
    stage: arc(layout.relative, layout.column, layout.container, gap[2], place.fill, bg.sunken, {
      minBlockSize: "0px",
      padding: space.x3,
    }),
    header: arc(layout.row, layout.between, gap[2], type.label),
    grid: arc(layout.grow, layout.minZeroBlock, gap[2], {
      display: "grid",
      gridAutoRows: "minmax(0, 1fr)",
      gridTemplateColumns: {
        default: "repeat(min(2, var(--arc-call-columns)), minmax(0, 1fr))",
        [on.cqLg]: "repeat(var(--arc-call-columns), minmax(0, 1fr))",
      },
    }),
    spotlight: arc(layout.grow, layout.minZeroBlock, layout.column),
    filmstrip: arc(layout.row, gap[2], layout.noShrink, {
      overflowX: "auto",
      blockSize: { default: space.x16, [on.cqMd]: "7rem" },
      "& > *": { aspectRatio: "16 / 9", blockSize: "100%", flexShrink: "0" },
    }),
    self: arc(rounded.md, {
      position: "absolute",
      insetBlockEnd: space.x3,
      insetInlineEnd: space.x3,
      inlineSize: { default: "28%", [on.cqMd]: "20%" },
      aspectRatio: "16 / 9",
    }),
    tile: arc(layout.relative, layout.centre, rounded.lg, layout.clip, bg.muted, place.fill, {
      minBlockSize: "0px",
      minInlineSize: "0px",
      outline: "2px solid transparent",
      outlineOffset: "-2px",
      "&[data-speaking]": { outlineColor: tokens.primary },
    }),
    video: arc(place.cover, place.fill, {
      objectFit: "cover",
      "&[data-pending]": { opacity: "0" },
      "&[data-mirrored]": { scale: "-1 1" },
    }),
    screen: arc(place.cover, place.fill, {
      objectFit: "contain",
      backgroundColor: "black",
      "&[data-pending]": { opacity: "0", backgroundColor: "transparent" },
    }),
    avatar: arc(edge.all, {
      inlineSize: "30%",
      blockSize: "auto",
      aspectRatio: "1",
      maxInlineSize: "6rem",
      maxBlockSize: "65%",
      '& [data-slot="avatar-fallback"]': {
        fontSize: "var(--text-2xl)",
        lineHeight: "1",
      },
    }),
    caption: arc(layout.row, gap[1], type.caption, rounded.sm, {
      position: "absolute",
      insetBlockEnd: space.x1_5,
      insetInlineStart: space.x1_5,
      maxInlineSize: `calc(100% - ${space.x3})`,
      paddingInline: space.x1_5,
      paddingBlock: space.x0_5,
      backgroundColor: "rgba(0, 0, 0, 0.65)",
      color: "white",
      "& svg": {
        flexShrink: "0",
        inlineSize: "0.75rem",
        blockSize: "0.75rem",
      },
    }),
    name: arc(layout.clip, layout.nowrap, layout.minZero),
    // Over the tile's top corner on hover or focus, always under a finger,
    // which also opens it with a long press on the tile.
    menu: arc(rounded.md, surface.onMedia, interaction.reveal, {
      position: "absolute",
      insetBlockStart: space.x1_5,
      insetInlineEnd: space.x1_5,
      opacity: { [on.coarse]: "1" },
    }),
    controls: arc(layout.row, layout.centre),
    leave: arc({
      backgroundColor: tokens.destructive,
      borderColor: "transparent",
      color: "#ffffff",
      [on.hover]: {
        ":hover": {
          backgroundColor: `color-mix(in oklab, ${tokens.destructive} 85%, black)`,
          color: "#ffffff",
        },
      },
    }),
    incoming: arc(surface.elevated, rounded.lg, layout.row, layout.wrap, gap[3], {
      padding: space.x3,
      maxInlineSize: "24rem",
    }),
    incomingText: arc(layout.column, layout.grow, layout.minZero),
    incomingTitle: arc(type.label),
    incomingDescription: arc(type.meta),
    incomingActions: arc(layout.row, gap[2], layout.pushEnd),
    banner: arc(surface.bordered, rounded.md, layout.row, layout.wrap, gap[3], {
      padding: space.x2,
    }),
    bannerAvatar: arc({ boxShadow: `0 0 0 2px ${tokens.card}` }),
    bannerDuration: arc(type.meta, type.numeric),
    bannerAction: arc(layout.pushEnd),
  },
});

type Slots = ReturnType<typeof callStyles>;

export interface ParticipantTileRenders {
  video?: RenderPart<MediaStream>;
}

export interface ParticipantTileProps extends Customisable<Slots> {
  participant: CallParticipant;
  /** Draw the camera even when there is a shared screen. */
  camera?: boolean;
  /** On the stage whoever speaks: the menu offers Unpin. */
  pinned?: boolean;
  /** The menu's Pin and Unpin. Left out, the menu has neither. */
  onPinChange?: (participant: CallParticipant, pinned: boolean) => void;
  /** Their sound silenced here only, for the reader. */
  mutedForMe?: boolean;
  defaultMutedForMe?: boolean;
  onMutedForMeChange?: (participant: CallParticipant, muted: boolean) => void;
  /** The speaker to play them through, a `deviceId` from `useMediaDevices`. */
  audioOutput?: string;
  /** The tile's menu: pin, mute for me and full screen. @default true */
  menu?: boolean;
  /** Another element for the media, handed the attributes and the stream. */
  renders?: ParticipantTileRenders;
}

/**
 * One person in a call: their camera or shared screen, or their avatar while
 * the camera is off, their name, a muted microphone and a poor connection
 * marked, and a ring while they speak.
 *
 * ```tsx
 * <ParticipantTile participant={{ id: "a", person: alex, stream: remote, speaking: true }} />
 * ```
 *
 * A `figure` captioned with the name and the states in words. `renders.video`
 * hands the stream to an element of the app's own.
 */
export function ParticipantTile(props: ParticipantTileProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(callStyles(), props.classes);
  }
  function participant(): CallParticipant {
    return props.participant;
  }
  function sharing(): boolean {
    return props.camera !== true && (participant().screen ?? null) !== null;
  }
  function stream(): MediaStream | null | undefined {
    return sharing()
      ? participant().screen
      : participant().videoOff === true
        ? null
        : participant().stream;
  }
  function states(): string {
    const out: string[] = [];
    if (participant().muted === true) out.push(messages().microphoneOff);
    if (participant().videoOff === true) out.push(messages().cameraOff);
    if (sharing()) out.push(messages().presenting(participant().person.name));
    if (participant().connection === "poor") out.push(messages().poorConnection);
    return out.length === 0 ? "" : `, ${out.join(", ")}`;
  }
  function media(): Child {
    const given = stream();
    if (given === null || given === undefined) return null;
    const attributes = {
      class: sharing() ? cls().screen : cls().video,
      "data-slot": "participant-tile-video",
    };
    if (props.renders?.video !== undefined) {
      return props.renders.video(partRender({ ...attributes }), given);
    }
    return (
      <StreamVideo
        class={attributes.class}
        stream={given}
        muted={participant().local === true || mutedForMe()}
        mirrored={participant().local === true && !sharing()}
        sinkId={props.audioOutput}
      />
    );
  }
  const tile = makeRef<HTMLElement>();
  const [menuOpen, setMenuOpen] = createSignal(false, { ownedWrite: true });
  const [mutedForMe, setMutedForMe] = controllable<boolean>(
    () => props.mutedForMe,
    () => untrack(() => props.defaultMutedForMe) ?? false,
    (next) => props.onMutedForMeChange?.(participant(), next),
  );
  const [full, setFull] = createSignal(false, { ownedWrite: true });
  // Known once in the browser, so a server and a hydrating page agree.
  const [canFullScreen, setCanFullScreen] = createSignal(false, { ownedWrite: true });
  onSettled(() => {
    setCanFullScreen(document.fullscreenEnabled);
    function sync(): void {
      setFull(document.fullscreenElement === tile());
    }
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  });
  function toggleFullScreen(): void {
    const element = tile();
    if (element === null) return;
    if (document.fullscreenElement === element) void document.exitFullscreen();
    else void element.requestFullscreen();
  }
  function hasMenu(): boolean {
    return (
      props.menu !== false &&
      (props.onPinChange !== undefined || participant().local !== true || canFullScreen())
    );
  }
  const { longPressProps } = longPress({
    pointerType: "touch",
    isDisabled: () => !hasMenu(),
    accessibilityDescription: () => messages().participantActions(participant().person.name),
    onLongPress: () => setMenuOpen(true),
  });
  return (
    <figure
      ref={tile.set}
      class={arc(cls().tile, props.class, props.className)}
      data-slot="participant-tile"
      data-pinned={props.pinned === true ? "" : undefined}
      {...longPressProps}
      data-speaking={participant().speaking === true ? "" : undefined}
      data-muted={participant().muted === true ? "" : undefined}
      data-sharing={sharing() ? "" : undefined}
      aria-label={`${participant().person.name}${states()}`}
    >
      <PersonAvatar
        person={participant().person}
        class={cls().avatar}
        slot="participant-tile-avatar"
      />
      <Show when={(stream() ?? null) !== null}>{media()}</Show>
      <figcaption class={cls().caption} data-slot="participant-tile-caption" aria-hidden="true">
        <Show when={participant().muted === true}>
          <MicOff data-slot="participant-tile-muted" />
        </Show>
        <Show when={participant().connection === "poor"}>
          <PoorConnectionIcon />
        </Show>
        <span class={cls().name}>{participant().person.name}</span>
      </figcaption>
      <Show when={hasMenu()}>
        <DropdownMenu isOpen={menuOpen()} onOpenChange={setMenuOpen}>
          <DropdownMenuTrigger>
            <IconButton
              class={cls().menu}
              slot="participant-tile-menu"
              label={messages().participantActions(participant().person.name)}
              size="sm"
              tooltip={false}
            >
              <Ellipsis aria-hidden="true" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            aria-label={messages().participantActions(participant().person.name)}
          >
            <Show when={props.onPinChange !== undefined}>
              <DropdownMenuItem
                textValue={
                  props.pinned === true ? messages().unpinParticipant : messages().pinParticipant
                }
                onAction={() => props.onPinChange?.(participant(), props.pinned !== true)}
              >
                {props.pinned === true ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
                {props.pinned === true ? messages().unpinParticipant : messages().pinParticipant}
              </DropdownMenuItem>
            </Show>
            <Show when={participant().local !== true}>
              <DropdownMenuItem
                textValue={mutedForMe() ? messages().unmuteForMe : messages().muteForMe}
                onAction={() => setMutedForMe(!mutedForMe())}
              >
                {mutedForMe() ? <Volume2 aria-hidden="true" /> : <VolumeOff aria-hidden="true" />}
                {mutedForMe() ? messages().unmuteForMe : messages().muteForMe}
              </DropdownMenuItem>
            </Show>
            <Show when={canFullScreen()}>
              <DropdownMenuItem
                textValue={full() ? messages().exitFullScreen : messages().enterFullScreen}
                onAction={toggleFullScreen}
              >
                {full() ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
                {full() ? messages().exitFullScreen : messages().enterFullScreen}
              </DropdownMenuItem>
            </Show>
          </DropdownMenuContent>
        </DropdownMenu>
      </Show>
    </figure>
  );
}

interface StreamVideoProps {
  class: string;
  stream: MediaStream;
  muted: boolean;
  mirrored: boolean;
  sinkId?: string;
}

function PoorConnectionIcon() {
  return (
    <svg
      data-slot="participant-tile-connection"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M2 8.82a15 15 0 0 1 20 0" opacity="0.3" />
      <path d="M5 12.859a10 10 0 0 1 14 0" opacity="0.3" />
      <path d="M8.5 16.429a5 5 0 0 1 7 0" />
      <path d="M12 20h.01" />
    </svg>
  );
}

type FrameCallbackVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: () => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

/** A `<video>` playing a `MediaStream`, which has no attribute and is set as `srcObject`. */
function StreamVideo(props: StreamVideoProps) {
  const element = makeRef<HTMLVideoElement>();
  const [ready, setReady] = createSignal(false, { ownedWrite: true });
  let frameHandle: number | null = null;

  function effectiveMuted(): boolean {
    if (props.muted) return true;
    return typeof props.stream.getAudioTracks === "function"
      ? props.stream.getAudioTracks().length === 0
      : false;
  }

  function hasFrame(video: HTMLVideoElement): boolean {
    return !video.paused && video.readyState >= 2 && video.videoWidth > 0;
  }

  function cancelFrame(video: FrameCallbackVideo): void {
    if (frameHandle !== null && typeof video.cancelVideoFrameCallback === "function") {
      video.cancelVideoFrameCallback(frameHandle);
    }
    frameHandle = null;
  }

  function syncReady(video: FrameCallbackVideo): void {
    if (untrack(ready)) return;
    if (typeof video.requestVideoFrameCallback === "function") {
      if (frameHandle !== null) return;
      frameHandle = video.requestVideoFrameCallback(() => {
        frameHandle = null;
        if (hasFrame(video)) setReady(true);
      });
      return;
    }
    if (hasFrame(video)) setReady(true);
  }

  createEffect(
    () => [element(), props.stream] as const,
    ([video, stream]) => {
      if (video === null) return undefined;
      const target = video as FrameCallbackVideo;
      cancelFrame(target);
      setReady(false);
      // Mute before attaching srcObject so browsers permit autoplay on
      // video-only streams (such as screen shares and canvas feeds).
      video.muted = untrack(effectiveMuted);
      video.srcObject = stream;
      void video.play()?.catch(() => undefined);
      syncReady(target);
      return () => cancelFrame(target);
    },
  );
  createEffect(
    () => [element(), effectiveMuted()] as const,
    ([video, muted]) => {
      if (video === null) return;
      video.muted = muted;
    },
  );
  // A browser that cannot choose a speaker, or a speaker unplugged since it
  // was chosen, plays through the default one.
  createEffect(
    () => [element(), props.sinkId] as const,
    ([video, sinkId]) => {
      if (video === null || sinkId === undefined || typeof video.setSinkId !== "function") return;
      video.setSinkId(sinkId).catch(() => undefined);
    },
  );
  return (
    <video
      ref={element.set}
      class={props.class}
      data-slot="participant-tile-video"
      data-mirrored={props.mirrored ? "" : undefined}
      data-pending={ready() ? undefined : ""}
      autoplay
      playsinline
      muted={effectiveMuted()}
      onLoadedData={(event: Event) => syncReady(event.currentTarget as FrameCallbackVideo)}
      onPlaying={(event: Event) => syncReady(event.currentTarget as FrameCallbackVideo)}
      onResize={(event: Event) => syncReady(event.currentTarget as FrameCallbackVideo)}
    />
  );
}

export interface CallStageProps extends Customisable<Slots> {
  participants: readonly CallParticipant[];
  /**
   * `grid` gives everyone the same room; `speaker` gives the one speaking or
   * presenting the stage and the rest a strip. @default "speaker" while
   * someone presents, `grid` otherwise
   */
  layout?: "grid" | "speaker";
  /** Who has the stage in `speaker`. @default whoever presents, then whoever speaks */
  activeSpeakerId?: string;
  /** Kept on the stage, whoever speaks: a tile's menu pins and unpins. */
  pinnedId?: string;
  /** A tile's Pin or Unpin; Unpin hands `undefined`. Left out, the menus offer neither. */
  onPinnedChange?: (id: string | undefined) => void;
  /** The speaker everyone plays through, a `deviceId` from `useMediaDevices`. */
  audioOutput?: string;
  /** Above the tiles: the conversation's name. */
  title?: Child;
  /** Below the tiles: `CallControls`. */
  controls?: Child;
  /**
   * For a picture-in-picture window: the one on stage alone with the
   * reader's own camera in a corner.
   */
  compact?: boolean;
  renders?: ParticipantTileProps["renders"];
  "aria-label"?: string;
}

/**
 * A call: everyone in a grid that grows its columns with the room it has,
 * or the one speaking or presenting on stage above a strip of the rest.
 *
 * ```tsx
 * <CallStage
 *   title="#design"
 *   participants={participants()}
 *   activeSpeakerId={speaking()}
 *   controls={<CallControls muted={muted()} onToggleMute={toggleMute} onLeave={leave} />}
 * />
 * ```
 *
 * Its layout follows its own width rather than the window's, through a
 * query container, so a stage in a side panel or a picture-in-picture
 * window lays out for the room it has; `compact` is the smallest of those.
 */
export function CallStage(props: CallStageProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(callStyles(), props.classes);
  }
  function presenter(): CallParticipant | undefined {
    return props.participants.find((one) => (one.screen ?? null) !== null);
  }
  function pinned(): CallParticipant | undefined {
    return props.participants.find((one) => one.id === props.pinnedId);
  }
  function arrangement(): "grid" | "speaker" {
    return props.compact === true || pinned() !== undefined
      ? "speaker"
      : (props.layout ?? (presenter() === undefined ? "grid" : "speaker"));
  }
  function staged(): CallParticipant | undefined {
    return (
      pinned() ??
      presenter() ??
      props.participants.find((one) => one.id === props.activeSpeakerId) ??
      props.participants.find((one) => one.speaking === true && one.local !== true) ??
      props.participants.find((one) => one.local !== true) ??
      props.participants[0]
    );
  }
  function others(): CallParticipant[] {
    return props.participants.filter((one) => one.id !== staged()?.id);
  }
  function self(): CallParticipant | undefined {
    return props.participants.find((one) => one.local === true && one.id !== staged()?.id);
  }
  function columns(): number {
    return Math.max(1, Math.ceil(Math.sqrt(props.participants.length)));
  }
  function tile(participant: CallParticipant, className?: string) {
    return (
      <ParticipantTile
        participant={participant}
        classes={props.classes}
        class={className}
        renders={props.renders}
        pinned={participant.id === props.pinnedId}
        onPinChange={
          props.onPinnedChange === undefined
            ? undefined
            : (one: CallParticipant, pin: boolean) =>
                props.onPinnedChange?.(pin ? one.id : undefined)
        }
        audioOutput={props.audioOutput}
      />
    );
  }
  return (
    <section
      class={arc(cls().stage, props.class, props.className)}
      data-slot="call-stage"
      data-layout={arrangement()}
      data-compact={props.compact === true ? "" : undefined}
      aria-label={props["aria-label"] ?? messages().call}
    >
      <Show when={props.compact !== true}>
        <Given part={props.title}>
          {(title) => (
            <header class={cls().header} data-slot="call-stage-header">
              <span>{title()}</span>
              <span>{messages().participants(props.participants.length)}</span>
            </header>
          )}
        </Given>
      </Show>
      <Show
        when={arrangement() === "speaker"}
        fallback={
          <div
            class={cls().grid}
            data-slot="call-stage-grid"
            style={{ "--arc-call-columns": String(columns()) }}
          >
            <For each={() => props.participants}>{(one: CallParticipant) => tile(one)}</For>
          </div>
        }
      >
        <div class={cls().spotlight} data-slot="call-stage-spotlight">
          <Show when={staged()}>{(one: () => CallParticipant) => tile(one(), place.fill)}</Show>
        </div>
        <Show
          when={props.compact !== true}
          fallback={
            <Show when={self()}>{(one: () => CallParticipant) => tile(one(), cls().self)}</Show>
          }
        >
          <Show when={others().length > 0}>
            <div class={cls().filmstrip} data-slot="call-stage-filmstrip">
              <For each={others}>{(one: CallParticipant) => tile(one)}</For>
            </div>
          </Show>
        </Show>
      </Show>
      <Given part={props.controls}>
        {(controls) => (
          <div class={cls().controls} data-slot="call-stage-controls">
            {controls()}
          </div>
        )}
      </Given>
    </section>
  );
}

/** A device a browser lists, as `enumerateDevices` answers. */
export interface CallDevice {
  deviceId: string;
  label: string;
}

export interface CallDevices {
  audioinput?: readonly CallDevice[];
  videoinput?: readonly CallDevice[];
  audiooutput?: readonly CallDevice[];
}

export interface SelectedDevices {
  audioinput?: string;
  videoinput?: string;
  audiooutput?: string;
}

export interface CallControlsProps extends Customisable<Slots> {
  muted?: boolean;
  videoOff?: boolean;
  sharing?: boolean;
  onToggleMute?: () => void;
  onToggleVideo?: () => void;
  /** Left out, there is no screen share button: a phone's browser cannot share. */
  onToggleScreen?: () => void;
  onLeave: () => void;
  devices?: CallDevices;
  /** The device in use for each kind. */
  selected?: SelectedDevices;
  onDeviceChange?: (kind: keyof CallDevices, deviceId: string) => void;
}

/**
 * The call's controls: the microphone, the camera, the screen, the devices
 * and Leave, as a toolbar Tab enters once.
 *
 * ```tsx
 * <CallControls
 *   muted={muted()}
 *   onToggleMute={() => setMuted(!muted())}
 *   devices={devices()}
 *   selected={{ audioinput: mic() }}
 *   onDeviceChange={(kind, id) => switchDevice(kind, id)}
 *   onLeave={hangUp}
 * />
 * ```
 */
export function CallControls(props: CallControlsProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(callStyles(), props.classes);
  }
  function kinds(): (keyof CallDevices)[] {
    return (["audioinput", "videoinput", "audiooutput"] as const).filter(
      (kind) => (props.devices?.[kind]?.length ?? 0) > 0,
    );
  }
  function kindLabel(kind: keyof CallDevices): string {
    return kind === "audioinput"
      ? messages().microphone
      : kind === "videoinput"
        ? messages().camera
        : messages().speaker;
  }
  return (
    <Toolbar
      class={arc(cls().controls, props.class, props.className)}
      aria-label={messages().callControls}
      variant="floating"
    >
      <Show when={props.onToggleMute !== undefined}>
        <IconButton
          label={props.muted === true ? messages().unmute : messages().mute}
          variant={props.muted === true ? "secondary" : "ghost"}
          tooltip={false}
          onPress={() => props.onToggleMute?.()}
        >
          {props.muted === true ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
        </IconButton>
      </Show>
      <Show when={props.onToggleVideo !== undefined}>
        <IconButton
          label={props.videoOff === true ? messages().turnOnCamera : messages().turnOffCamera}
          variant={props.videoOff === true ? "secondary" : "ghost"}
          tooltip={false}
          onPress={() => props.onToggleVideo?.()}
        >
          {props.videoOff === true ? <VideoOff aria-hidden="true" /> : <Video aria-hidden="true" />}
        </IconButton>
      </Show>
      <Show when={props.onToggleScreen !== undefined}>
        <IconButton
          label={props.sharing === true ? messages().stopSharing : messages().shareScreen}
          variant={props.sharing === true ? "secondary" : "ghost"}
          tooltip={false}
          onPress={() => props.onToggleScreen?.()}
        >
          <MonitorUp aria-hidden="true" />
        </IconButton>
      </Show>
      <Show when={kinds().length > 0}>
        <DropdownMenu>
          <DropdownMenuTrigger>
            <IconButton label={messages().devices} variant="ghost" tooltip={false}>
              <Settings aria-hidden="true" />
            </IconButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent aria-label={messages().devices}>
            <For each={kinds}>
              {(kind: keyof CallDevices, at: () => number) => (
                <>
                  <Show when={at() > 0}>
                    <DropdownMenuSeparator />
                  </Show>
                  <DropdownMenuLabel>{kindLabel(kind)}</DropdownMenuLabel>
                  <DropdownMenuRadioGroup
                    aria-label={kindLabel(kind)}
                    value={props.selected?.[kind] ?? ""}
                    onValueChange={(value: string) => props.onDeviceChange?.(kind, value)}
                  >
                    <For each={props.devices?.[kind] ?? []}>
                      {(device: CallDevice) => (
                        <DropdownMenuRadioItem value={device.deviceId} textValue={device.label}>
                          {device.label}
                        </DropdownMenuRadioItem>
                      )}
                    </For>
                  </DropdownMenuRadioGroup>
                </>
              )}
            </For>
          </DropdownMenuContent>
        </DropdownMenu>
      </Show>
      <IconButton
        class={cls().leave}
        label={messages().leaveCall}
        variant="destructive"
        tooltip={false}
        onPress={() => props.onLeave()}
      >
        <PhoneOff aria-hidden="true" />
      </IconButton>
    </Toolbar>
  );
}

export interface IncomingCallProps extends Customisable<Slots> {
  caller: Person;
  /** A video call rather than a voice one. */
  video?: boolean;
  onAccept: () => void;
  onDecline: () => void;
}

/**
 * A call coming in: who, whether it is video, Accept and Decline. The app
 * places it, in a toast or a corner; it says so aloud when it appears.
 *
 * ```tsx
 * <Show when={ringing()}>
 *   <IncomingCall caller={ringing().from} video onAccept={answer} onDecline={reject} />
 * </Show>
 * ```
 */
export function IncomingCall(props: IncomingCallProps) {
  const messages = useArcMessages(WORDS);
  const titleId = createUniqueId();
  function cls(): Slots {
    return parts(callStyles(), props.classes);
  }
  function kind(): string {
    return props.video === true ? messages().incomingVideoCall : messages().incomingVoiceCall;
  }
  onSettled(() => {
    const withdraw = announce(`${messages().incomingCall(props.caller.name)}. ${kind()}`);
    return withdraw;
  });
  return (
    <section
      class={arc(cls().incoming, props.class, props.className)}
      data-slot="incoming-call"
      aria-labelledby={titleId}
    >
      <PersonAvatar person={props.caller} size="lg" />
      <div class={cls().incomingText}>
        <p id={titleId} class={cls().incomingTitle} data-slot="incoming-call-title">
          {messages().incomingCall(props.caller.name)}
        </p>
        <p class={cls().incomingDescription} data-slot="incoming-call-description">
          {kind()}
        </p>
      </div>
      <div class={cls().incomingActions}>
        <Button variant="destructive" size="sm" onPress={() => props.onDecline()}>
          <PhoneOff aria-hidden="true" />
          {messages().decline}
        </Button>
        <Button size="sm" onPress={() => props.onAccept()}>
          {props.video === true ? <Video aria-hidden="true" /> : <Phone aria-hidden="true" />}
          {messages().accept}
        </Button>
      </div>
    </section>
  );
}

export interface CallBannerProps extends Customisable<Slots> {
  participants: readonly Person[];
  /** When the call started, for its running time. */
  startedAt?: Moment;
  /** The reader is in it: the button returns rather than joins. */
  joined?: boolean;
  /** The moment the running time is measured from on the server and while hydrating. */
  now?: Moment;
  onJoin: () => void;
}

/**
 * A call going on in a conversation, at the top of it: a pulsing status,
 * how long, who is in it, and Join or Return to call.
 */
export function CallBanner(props: CallBannerProps) {
  const messages = useArcMessages(WORDS);
  function cls(): Slots {
    return parts(callStyles(), props.classes);
  }
  const [now, setNow] = createSignal(props.now === undefined ? Date.now() : time(props.now), {
    ownedWrite: true,
  });
  onSettled(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  });
  return (
    <div
      class={arc(cls().banner, props.class, props.className)}
      data-slot="call-banner"
      role="region"
      aria-label={messages().callInProgress}
    >
      <Status tone="success" pulse>
        {messages().callInProgress}
      </Status>
      <Show when={props.startedAt !== undefined}>
        <span class={cls().bannerDuration} data-slot="call-banner-duration">
          <Duration value={Math.max(0, now() - time(props.startedAt ?? 0))} length="digital" />
        </span>
      </Show>
      <AvatarStack
        people={props.participants}
        max={4}
        size="sm"
        classes={{ avatar: cls().bannerAvatar }}
      />
      <Button class={cls().bannerAction} size="sm" onPress={() => props.onJoin()}>
        {props.joined === true ? messages().returnToCall : messages().joinCall}
      </Button>
    </div>
  );
}
