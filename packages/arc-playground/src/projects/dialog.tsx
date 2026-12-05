import {
  type Child,
  For,
  Show,
  createEffect,
  createSignal,
  createUniqueId,
  untrack,
} from "@barqjs/core";
import { variants } from "@barqjs/css";
import {
  ActionMenu,
  Badge,
  Button,
  type Customisable,
  EmptyState,
  FileDropZone,
  InlineAlert,
  List,
  ListItem,
  RelativeTime,
  ResponsiveOverlay,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  SlugField,
  confirm,
  parts,
} from "@barqjs/arc";
import {
  arcLayer as arc,
  gap,
  layout,
  rhythm,
  rounded,
  space,
  truncate,
  type,
} from "@barqjs/arc/style";
import type { VirtualFsTree } from "@barqjs/arc-workbench";
import { Copy } from "@barqjs/lucide/icons/copy";
import { Download } from "@barqjs/lucide/icons/download";
import { FolderInput } from "@barqjs/lucide/icons/folder-input";
import { FolderOpen } from "@barqjs/lucide/icons/folder-open";
import { Pencil } from "@barqjs/lucide/icons/pencil";
import { Share2 } from "@barqjs/lucide/icons/share-2";
import { Trash2 } from "@barqjs/lucide/icons/trash-2";
import { RadioGroup, RadioGroupItem } from "@barqjs/ui/radio-group";

import type { ProjectStore, ProjectSummary } from "./store.ts";
import { readProjectFiles } from "./zip.ts";

/** A way to start a project: a template the app scaffolds, or an example it ships. */
export interface ProjectTemplate {
  /** Unique among its own kind: a template and an example may share one. */
  id: string;
  label: string;
  description?: string;
}

/** One row of the New tab: a template or an example, keyed apart by its kind. */
interface TemplateRow {
  key: string;
  kind: "templates" | "examples";
  id: string;
  name: string;
  description?: string;
}

export type ProjectsTab = "new" | "projects" | "import";

export interface ProjectsMessages {
  heading: string;
  description: string;
  newTab: string;
  projectsTab: (count: number) => string;
  importTab: string;
  name: string;
  nameHint: string;
  templates: string;
  examples: string;
  create: string;
  openExample: string;
  open: string;
  openNow: string;
  files: (count: number) => string;
  rename: string;
  renameTitle: (name: string) => string;
  duplicate: string;
  download: string;
  remove: string;
  removeTitle: (name: string) => string;
  removeDescription: string;
  noProjects: string;
  noProjectsHint: string;
  current: string;
  downloadCurrent: string;
  share: string;
  importTitle: string;
  importHint: string;
  chooseFolder: string;
  chooseArchive: string;
}

export const PROJECTS_ENGLISH: ProjectsMessages = {
  heading: "Projects",
  description:
    "Start one from a template or an example, open one saved in this browser, or bring one in.",
  newTab: "New",
  projectsTab: (count) => `Saved (${String(count)})`,
  importTab: "Import",
  name: "Name",
  nameHint: "Letters, digits, dashes and underscores, starting with a letter.",
  templates: "Templates",
  examples: "Examples",
  create: "Create project",
  openExample: "Open example",
  open: "Open",
  openNow: "Open now",
  files: (count) => (count === 1 ? "1 file" : `${String(count)} files`),
  rename: "Rename",
  renameTitle: (name) => `Rename ${name}`,
  duplicate: "Duplicate",
  download: "Download .zip",
  remove: "Delete",
  removeTitle: (name) => `Delete ${name}?`,
  removeDescription: "Its files and what is kept with it are removed from this browser.",
  noProjects: "No saved projects",
  noProjectsHint: "A project made from a template, or saved with Mod+S, is kept here.",
  current: "This project",
  downloadCurrent: "Download .zip",
  share: "Share link",
  importTitle: "Drop a .zip, a folder's files or loose files",
  importHint: "Text files open in the editor; images, fonts and .wasm are kept as they are.",
  chooseFolder: "Choose a folder",
  chooseArchive: "Choose files",
};

export const projectsDialogStyles = variants({
  slots: {
    body: arc(layout.column, gap[3], { minBlockSize: "20rem" }),
    panel: arc(layout.column, gap[3], { paddingBlockStart: space.x3 }),
    // The ways to start, as rows: a name and what it is on one line each, so
    // a dozen fit the dialog and none wraps into a card.
    templates: arc(layout.column, gap[2]),
    group: arc(layout.column),
    groupLabel: arc(type.section, layout.row, { minBlockSize: rhythm.row }),
    template: arc(layout.row, gap[2], rounded.sm, {
      minBlockSize: rhythm.row,
      paddingInline: space.x2,
      marginInline: `calc(${space.x2} * -1)`,
      cursor: "pointer",
      "@media (hover: hover)": {
        ":hover": { backgroundColor: "color-mix(in oklab, var(--muted) 50%, transparent)" },
      },
      "&:has([data-selected])": { backgroundColor: "var(--muted)" },
    }),
    templateName: arc(type.sm, layout.noShrink, layout.nowrap),
    templateDescription: arc(type.meta, truncate, layout.minZero, layout.grow),
    foot: arc(layout.row, layout.end, gap[2]),
    row: arc(layout.row, layout.wrap, gap[2]),
    meta: arc(type.meta),
  },
});

type Slots = ReturnType<typeof projectsDialogStyles>;

export interface ProjectsDialogProps extends Customisable<Slots> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab?: ProjectsTab;
  onTabChange?: (tab: ProjectsTab) => void;
  store: ProjectStore;
  /** The project open now, when it is saved. */
  current?: string;
  /** What `onCreate` scaffolds, named in the New tab. */
  templates?: readonly ProjectTemplate[];
  /** What `onOpenExample` opens as it is, unsaved, listed under Examples. */
  examples?: readonly ProjectTemplate[];
  /** Makes a project from a template and opens it; a rejection is shown in the dialog. */
  onCreate: (template: string, name: string) => unknown;
  /** Opens an example as it is. */
  onOpenExample?: (example: string) => void;
  onOpen: (id: string) => unknown;
  /** Renames a saved project; a rejection is shown in the rename dialog. @default the store's `rename` */
  onRename?: (id: string, name: string) => unknown;
  /** Opens imported files as a new project. */
  onImport: (name: string, files: VirtualFsTree) => unknown;
  /** Downloads the project open now. */
  onDownload?: () => void;
  /** Opens the share dialog for the project open now. */
  onShare?: () => void;
  /** Downloads a saved project. */
  onDownloadSaved?: (id: string) => unknown;
  /** Checks a name; returns why it will not do. @default anything not blank */
  validateName?: (name: string) => string | undefined;
  /** What the name field starts as. @default "my-project" */
  defaultName?: string;
  messages?: Partial<ProjectsMessages>;
}

interface TemplateProps {
  row: TemplateRow;
  classes: Slots;
}

/** One way to start: a radio, its name, and what it is, the whole row its press target. */
function Template(props: TemplateProps) {
  const id = createUniqueId();
  return (
    <label class={props.classes.template} for={id} data-slot="projects-template">
      <RadioGroupItem
        id={id}
        value={props.row.key}
        aria-labelledby={`${id}-name`}
        aria-describedby={props.row.description === undefined ? undefined : `${id}-description`}
      />
      <span class={props.classes.templateName} id={`${id}-name`}>
        {props.row.name}
      </span>
      <Show when={props.row.description}>
        {(description: () => string) => (
          <span
            class={props.classes.templateDescription}
            id={`${id}-description`}
            title={description()}
          >
            {description()}
          </span>
        )}
      </Show>
    </label>
  );
}

function why(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Where a playground's projects are made, found and brought in: New from a
 * template or an example, the projects saved in this browser to open,
 * rename, duplicate, download or delete, and Import from a ZIP archive, a
 * folder or loose files, binary files kept. The project open now downloads
 * or shares from the Saved tab.
 */
export function ProjectsDialog(props: ProjectsDialogProps) {
  function messages(): ProjectsMessages {
    return { ...PROJECTS_ENGLISH, ...props.messages };
  }
  function cls(): Slots {
    return parts(projectsDialogStyles(), props.classes);
  }
  const [tab, setTab] = createSignal<ProjectsTab>(untrack(() => props.tab) ?? "new");
  const [name, setName] = createSignal(untrack(() => props.defaultName) ?? "my-project");
  const [error, setError] = createSignal<string | undefined>(undefined);
  const [busy, setBusy] = createSignal(false);
  const [chosen, setChosen] = createSignal<string | null>(null);
  let folder: HTMLInputElement | undefined;

  // The store is read with the rest: a prop read in the callback evaluates the caller's spreads there.
  createEffect(
    () => [props.open, props.tab, props.store] as const,
    ([open, asked, store]) => {
      if (!open) return;
      setError(undefined);
      if (asked !== undefined) setTab(asked);
      void store.refresh();
    },
  );

  function choose(next: ProjectsTab): void {
    setTab(next);
    props.onTabChange?.(next);
  }

  async function attempt(work: () => unknown): Promise<void> {
    setBusy(true);
    setError(undefined);
    try {
      await work();
      props.onOpenChange(false);
    } catch (failure) {
      setError(why(failure));
    } finally {
      setBusy(false);
    }
  }

  function nameProblem(given: string): string | undefined {
    if (props.validateName !== undefined) return props.validateName(given);
    return given.trim() === "" ? messages().nameHint : undefined;
  }

  // Each kind keys its rows apart, so a template and an example of one id stay two rows.
  function templates(kind: "templates" | "examples"): TemplateRow[] {
    return ((kind === "templates" ? props.templates : props.examples) ?? []).map((one) => ({
      key: `${kind}/${one.id}`,
      kind,
      id: one.id,
      name: one.label,
      ...(one.description === undefined ? {} : { description: one.description }),
    }));
  }

  function chosenRow(): TemplateRow | undefined {
    const key = chosen();
    return [...templates("templates"), ...templates("examples")].find((one) => one.key === key);
  }

  function start(template: TemplateRow | undefined): void {
    if (template === undefined) return;
    if (template.kind === "examples") {
      props.onOpenExample?.(template.id);
      props.onOpenChange(false);
      return;
    }
    const given = name().trim();
    const problem = nameProblem(given);
    if (problem !== undefined) {
      setError(problem);
      return;
    }
    void attempt(() => props.onCreate(template.id, given));
  }

  async function bring(list: FileList | readonly File[]): Promise<void> {
    const files = Array.from(list);
    const first = files[0];
    if (first === undefined) return;
    const relative = first.webkitRelativePath;
    const named =
      files.length === 1 && /\.zip$/i.test(first.name)
        ? first.name.replace(/\.zip$/i, "")
        : relative.includes("/")
          ? (relative.split("/")[0] ?? "imported")
          : "imported";
    await attempt(async () => props.onImport(named, await readProjectFiles(files)));
  }

  function rename(project: ProjectSummary): Promise<unknown> {
    return confirm({
      title: messages().renameTitle(project.name),
      confirmLabel: messages().rename,
      field: { kind: "text", label: messages().name, defaultValue: project.name },
      action: async (value) => {
        const next = value.trim();
        const problem = nameProblem(next);
        if (problem !== undefined) throw new Error(problem);
        if (props.onRename === undefined) await props.store.rename(project.id, next);
        else await props.onRename(project.id, next);
      },
    });
  }

  function row(project: ProjectSummary): Child {
    function open(): boolean {
      return project.id === props.current;
    }
    return (
      <ListItem
        title={project.name}
        description={
          <span class={cls().meta}>
            {`${messages().files(project.files)} · `}
            <RelativeTime value={project.updated} />
          </span>
        }
        meta={
          open() ? (
            <Badge variant="secondary">{messages().openNow}</Badge>
          ) : project.template === undefined ? undefined : (
            <Badge variant="outline">
              {[...(props.templates ?? []), ...(props.examples ?? [])].find(
                (one) => one.id === project.template,
              )?.label ?? project.template}
            </Badge>
          )
        }
        actions={
          <>
            <Button
              size="xs"
              variant="outline"
              isDisabled={busy() || open()}
              onPress={() => void attempt(() => props.onOpen(project.id))}
            >
              <FolderOpen aria-hidden="true" />
              {messages().open}
            </Button>
            <ActionMenu
              size="xs"
              label={`${project.name}: more`}
              actions={[
                {
                  id: "rename",
                  label: messages().rename,
                  icon: <Pencil aria-hidden="true" />,
                  onAction: () => rename(project),
                },
                {
                  id: "duplicate",
                  label: messages().duplicate,
                  icon: <Copy aria-hidden="true" />,
                  onAction: () => props.store.duplicate(project.id),
                },
                ...(props.onDownloadSaved === undefined
                  ? []
                  : [
                      {
                        id: "download",
                        label: messages().download,
                        icon: <Download aria-hidden="true" />,
                        onAction: () => props.onDownloadSaved?.(project.id),
                      },
                    ]),
                {
                  id: "remove",
                  label: messages().remove,
                  icon: <Trash2 aria-hidden="true" />,
                  tone: "danger" as const,
                  isDisabled: open(),
                  confirm: {
                    title: messages().removeTitle(project.name),
                    description: messages().removeDescription,
                    confirmLabel: messages().remove,
                  },
                  onAction: () => props.store.remove(project.id),
                },
              ]}
            />
          </>
        }
      />
    );
  }

  return (
    <ResponsiveOverlay
      open={props.open}
      onOpenChange={props.onOpenChange}
      heading={messages().heading}
      description={messages().description}
      size="lg"
      class={arc(props.class, props.className)}
    >
      <div class={cls().body} data-slot="projects-dialog">
        <Show when={error()}>
          {(text: () => string) => (
            <InlineAlert tone="danger" title={text()} onDismiss={() => setError(undefined)} />
          )}
        </Show>
        <Tabs value={tab()} onValueChange={(next: string) => choose(next as ProjectsTab)}>
          <TabsList variant="line">
            <TabsTrigger value="new">{messages().newTab}</TabsTrigger>
            <TabsTrigger value="projects">
              {messages().projectsTab(props.store.list().length)}
            </TabsTrigger>
            <TabsTrigger value="import">{messages().importTab}</TabsTrigger>
          </TabsList>
          <TabsContent value="new" class={cls().panel}>
            <SlugField
              label={messages().name}
              description={messages().nameHint}
              value={name()}
              onChange={setName}
              taken={props.store.list().map((one) => one.name)}
              errorMessage={
                error() !== undefined && error() === nameProblem(name()) ? error() : undefined
              }
            />
            <RadioGroup
              class={cls().templates}
              aria-label={messages().templates}
              value={chosen() ?? ""}
              onChange={(key: string) => setChosen(key)}
            >
              <For each={["templates", "examples"] as const}>
                {(kind: "templates" | "examples") => (
                  <Show when={templates(kind).length > 0}>
                    <div class={cls().group} data-slot="projects-templates" data-kind={kind}>
                      <div class={cls().groupLabel}>{messages()[kind]}</div>
                      <For each={templates(kind)} keyed={(one: TemplateRow) => one.key}>
                        {(one: () => TemplateRow) => <Template row={one()} classes={cls()} />}
                      </For>
                    </div>
                  </Show>
                )}
              </For>
            </RadioGroup>
            <div class={cls().foot}>
              <Button
                size="sm"
                isDisabled={chosenRow() === undefined || busy()}
                onPress={() => start(chosenRow())}
              >
                {chosenRow()?.kind === "examples" ? messages().openExample : messages().create}
              </Button>
            </div>
          </TabsContent>
          <TabsContent value="projects" class={cls().panel}>
            <Show when={props.onDownload !== undefined || props.onShare !== undefined}>
              <div class={cls().row} aria-label={messages().current} role="group">
                <Show when={props.onDownload !== undefined}>
                  {() => (
                    <Button size="sm" variant="outline" onPress={() => props.onDownload?.()}>
                      <Download aria-hidden="true" />
                      {messages().downloadCurrent}
                    </Button>
                  )}
                </Show>
                <Show when={props.onShare !== undefined}>
                  {() => (
                    <Button
                      size="sm"
                      variant="outline"
                      onPress={() => {
                        props.onOpenChange(false);
                        props.onShare?.();
                      }}
                    >
                      <Share2 aria-hidden="true" />
                      {messages().share}
                    </Button>
                  )}
                </Show>
              </div>
            </Show>
            <Show
              when={props.store.list().length > 0}
              fallback={
                <EmptyState
                  placement="section"
                  icon={<FolderOpen />}
                  heading={messages().noProjects}
                  description={messages().noProjectsHint}
                />
              }
            >
              <List
                aria-label={messages().heading}
                items={props.store.list()}
                getKey={(project) => project.id}
                getTextValue={(project) => project.name}
              >
                {row}
              </List>
            </Show>
          </TabsContent>
          <TabsContent value="import" class={cls().panel}>
            <FileDropZone
              title={messages().importTitle}
              hint={messages().importHint}
              browseLabel={messages().chooseArchive}
              isDisabled={busy()}
              onFiles={(files) => void bring(files)}
            />
            <div class={cls().row}>
              <Button
                size="sm"
                variant="outline"
                isDisabled={busy()}
                onPress={() => folder?.click()}
              >
                <FolderInput aria-hidden="true" />
                {messages().chooseFolder}
              </Button>
            </div>
            <input
              ref={(element: HTMLInputElement) => {
                folder = element;
                element.setAttribute("webkitdirectory", "");
              }}
              type="file"
              hidden
              multiple
              onChange={(event: Event) => {
                const input = event.currentTarget as HTMLInputElement;
                if (input.files !== null && input.files.length > 0) void bring(input.files);
                input.value = "";
              }}
            />
          </TabsContent>
        </Tabs>
      </div>
    </ResponsiveOverlay>
  );
}
