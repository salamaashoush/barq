import { describe, expect, test } from "bun:test";
import { type ParentProps, createSignal } from "@barqjs/core";
import { provideLocale } from "@barqjs/aria/i18n";
import { type AnyRouteDefinition, Outlet } from "@barqjs/router";
import { ariaViolations, render, screen, user, waitFor } from "@barqjs/testing";
import { renderRoute } from "@barqjs/testing/router";

import { hydrates, settle } from "../test-arc.ts";
import { ConfirmHost } from "./confirm.tsx";
import { ErrorSummary, FormActionBar, RecordFormPage } from "./form-page.tsx";
import { useArcForm } from "./form.tsx";

interface Checked {
  value: string;
}

function required({ value }: Checked): string | undefined {
  return value.trim() === "" ? "Enter this" : undefined;
}

interface Submitted {
  value: Record<string, string>;
  intent: string | undefined;
}

interface Intent {
  intent?: string;
}

const LONG = ["first", "last", "email", "phone", "street", "city"] as const;

interface StudentProps {
  saved: Submitted[];
  fields?: readonly string[];
  onCancel?: () => void;
}

function Student(props: StudentProps) {
  const names = props.fields ?? LONG;
  const form = useArcForm(() => ({
    defaultValues: Object.fromEntries(names.map((name) => [name, ""])) as Record<string, string>,
    onSubmitMeta: {} as Intent,
    onSubmit: ({ value, meta }) => {
      props.saved.push({ value, intent: meta.intent });
    },
  }));
  return (
    <RecordFormPage
      form={form}
      secondary={{ label: "Save and add another", intent: "another" }}
      onCancel={props.onCancel}
      danger={<p>Danger zone</p>}
    >
      {names.map((name) => (
        <form.AppField name={name} validators={{ onSubmit: required }}>
          {(field) => <field.TextField label={name[0]?.toUpperCase() + name.slice(1)} />}
        </form.AppField>
      ))}
    </RecordFormPage>
  );
}

describe("RecordFormPage", () => {
  test("a long form's failed submit opens with a summary that takes focus and links each field", async () => {
    render(() => <Student saved={[]} />);
    await settle();
    await user.type(screen.getByRole("textbox", { name: "First" }), "Salama");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const summary = await waitFor(() => screen.getByRole("alert", { name: "There is a problem" }));
    await waitFor(() => expect(document.activeElement === summary).toBe(true));
    const links = [...summary.querySelectorAll("a")];
    expect(links.map((link) => link.textContent)).toEqual([
      "Last: Enter this",
      "Email: Enter this",
      "Phone: Enter this",
      "Street: Enter this",
      "City: Enter this",
    ]);
    await user.click(links[1] as HTMLElement);
    expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Email" }));
    expect(await ariaViolations(document.body)).toEqual([]);
  });

  test("editing fields after an onSubmit validation failure clears stale errors and re-enables Save", async () => {
    const saved: StudentProps["saved"] = [];
    render(() => <Student saved={saved} fields={["first", "last"]} />);
    await settle();
    const save = screen.getByRole("button", { name: "Save" });
    await user.click(save);
    await waitFor(() => expect(save.hasAttribute("disabled")).toBe(true));

    await user.type(screen.getByRole("textbox", { name: "First" }), "Salama");
    await user.type(screen.getByRole("textbox", { name: "Last" }), "Ashoush");
    await waitFor(() => expect(save.hasAttribute("disabled")).toBe(false));

    await user.click(save);
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]?.value).toEqual({ first: "Salama", last: "Ashoush" });
  });

  test("a short form's failed submit puts focus on the first field marked", async () => {
    render(() => <Student saved={[]} fields={["title", "code"]} />);
    await settle();
    await user.click(screen.getByRole("button", { name: "Save" }));
    const title = screen.getByRole("textbox", { name: "Title" });
    await waitFor(() => expect(document.activeElement === title).toBe(true));
    expect(screen.queryByRole("alert", { name: "There is a problem" })).toBeNull();
  });

  test("the second submit hands its intent to onSubmit", async () => {
    const saved: StudentProps["saved"] = [];
    render(() => <Student saved={saved} fields={["title"]} />);
    await settle();
    await user.type(screen.getByRole("textbox", { name: "Title" }), "Algebra");
    await user.click(screen.getByRole("button", { name: "Save and add another" }));
    await waitFor(() => expect(saved).toHaveLength(1));
    expect(saved[0]?.intent).toBe("another");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saved).toHaveLength(2));
    expect(saved[1]?.intent).toBeUndefined();
  });

  test("the bar says what is unsaved; Cancel goes where it is told", async () => {
    const cancelled: number[] = [];
    function Rtl(props: ParentProps) {
      provideLocale("ar-EG");
      return <div dir="rtl">{props.children}</div>;
    }
    render(() => (
      <Rtl>
        <Student saved={[]} fields={["title"]} onCancel={() => cancelled.push(1)} />
      </Rtl>
    ));
    await settle();
    const bar = document.querySelector('[data-slot="form-action-bar"]') as HTMLElement;
    expect(bar.hasAttribute("data-dirty")).toBe(false);
    await user.type(screen.getByRole("textbox", { name: "Title" }), "A");
    await settle();
    expect(bar.hasAttribute("data-dirty")).toBe(true);
    expect(bar.querySelector('[role="status"]')?.textContent).toContain("Unsaved changes");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(cancelled).toEqual([1]);
    expect(document.body.textContent).toContain("Danger zone");
  });

  test("leaving asks while it has changes, but a save that navigates is not stopped", async () => {
    const tree = [
      {
        path: "/",
        component: () => (
          <>
            <ConfirmHost />
            <Outlet />
          </>
        ),
        children: [
          { path: "", component: () => <h1>Students</h1> },
          {
            path: "new",
            component: () => {
              const form = useArcForm(() => ({
                defaultValues: { title: "" },
                onSubmit: async () => {
                  await view.state.navigate({ to: "/" });
                },
              }));
              return (
                <RecordFormPage form={form}>
                  <form.AppField name="title">
                    {(field) => <field.TextField label="Title" />}
                  </form.AppField>
                  <a href="/">Back</a>
                </RecordFormPage>
              );
            },
          },
        ],
      },
    ] as unknown as AnyRouteDefinition[];
    const view = await renderRoute({ routeTree: tree, path: "/new" });
    await user.type(screen.getByRole("textbox", { name: "Title" }), "Algebra");
    await settle();
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(view.state.location().pathname).toBe("/"));
    expect(screen.queryByRole("alertdialog") === null).toBe(true);
    view.unmount();
  });

  test("a server's form is hydrated in place", async () => {
    const result = await hydrates(`
      import { RecordFormPage, useArcForm } from "<arc>";
      export function Page() {
        const form = useArcForm(() => ({ defaultValues: { title: "Algebra" } }));
        return <RecordFormPage form={form}>
          <form.AppField name="title">{(field) => <field.TextField label="Title" />}</form.AppField>
        </RecordFormPage>;
      }
    `);
    expect(result.container.textContent).toContain("Save");
    result.unmount();
  });
});

describe("FormActionBar", () => {
  test("inside any arc form: Discard puts the fields back, and shows only while there is something to discard", async () => {
    render(() => {
      const form = useArcForm(() => ({ defaultValues: { name: "Acme" } }));
      return (
        <form.AppForm>
          <form>
            <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
            <FormActionBar note={undefined} submitLabel="Save window" />
          </form>
        </form.AppForm>
      );
    });
    await settle();
    expect(screen.queryByRole("button", { name: "Discard changes" })).toBeNull();
    const name = screen.getByRole<HTMLInputElement>("textbox", { name: "Name" });
    await user.type(name, " Ltd");
    await settle();
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    await settle();
    expect(name.value).toBe("Acme");
    expect(screen.getByRole("button", { name: "Save window" }).getAttribute("type")).toBe("submit");
  });
});

describe("FormActionBar's parts given only sometimes", () => {
  test("a note or label left out says what is unsaved and falls back to arc's words", async () => {
    const [own, setOwn] = createSignal(false);
    render(() => {
      const form = useArcForm(() => ({ defaultValues: { name: "Acme" } }));
      return (
        <form.AppForm>
          <form>
            <form.AppField name="name">{(field) => <field.TextField label="Name" />}</form.AppField>
            <FormActionBar
              note={own() ? <span>Draft kept</span> : undefined}
              submitLabel={own() ? <span>Publish</span> : undefined}
              cancelLabel={own() ? <span>Back</span> : undefined}
              onCancel={() => {}}
            />
          </form>
        </form.AppForm>
      );
    });
    await settle();
    await user.type(screen.getByRole("textbox", { name: "Name" }), " Ltd");
    await settle();
    const note = document.querySelector('[data-slot="form-action-bar-note"]') as HTMLElement;
    expect(note.textContent).toBe("Unsaved changes");
    expect(screen.getByRole("button", { name: "Save" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDefined();

    setOwn(true);
    await settle();
    expect(note.textContent).toBe("Draft kept");
    expect(screen.getByRole("button", { name: "Publish" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Back" })).toBeDefined();
  });

  test("a server's bar with its parts given conditionally is hydrated in place", async () => {
    const result = await hydrates(`
      import { FormActionBar, useArcForm } from "<arc>";
      export function Page() {
        const form = useArcForm(() => ({ defaultValues: { name: "Acme" } }));
        return (
          <form.AppForm>
            <form>
              <FormActionBar
                note={true ? <span>Draft kept</span> : undefined}
                submitLabel={true ? <span>Publish</span> : undefined}
                cancelLabel={true ? <span>Back</span> : undefined}
                onCancel={() => {}}
              />
            </form>
          </form.AppForm>
        );
      }
    `);
    const bar = result.container.querySelector('[data-slot="form-action-bar"]');
    expect(bar?.querySelector('[data-slot="form-action-bar-note"]')?.textContent).toBe(
      "Draft kept",
    );
    expect(bar?.textContent).toContain("Publish");
    expect(bar?.textContent).toContain("Back");
    result.unmount();
  });
});

describe("ErrorSummary's parts given only sometimes", () => {
  test("a heading or failure left out keeps arc's heading and draws no failure line", async () => {
    const [said, setSaid] = createSignal<string | undefined>(undefined);
    render(() => (
      <ErrorSummary
        problems={[]}
        heading={said() === undefined ? undefined : <span>Fix these</span>}
        failure={said() === undefined ? undefined : <span>{said()}</span>}
      />
    ));
    await settle();
    const summary = screen.getByRole("alert", { name: "There is a problem" });
    expect(summary.querySelector("p")).toBeNull();

    setSaid("The server refused the change.");
    await settle();
    expect(screen.getByRole("alert", { name: "Fix these" })).toBe(summary);
    expect(summary.querySelector("p")?.textContent).toBe("The server refused the change.");
  });

  test("a server's summary with its parts given conditionally is hydrated in place", async () => {
    const result = await hydrates(`
      import { ErrorSummary } from "<arc>";
      export function Page() {
        return (
          <ErrorSummary
            problems={[{ id: "email-control", label: "Email", message: "Enter an email" }]}
            heading={true ? <span>Fix these</span> : undefined}
            failure={true ? <span>The server refused the change.</span> : undefined}
          />
        );
      }
    `);
    const summary = result.container.querySelector('[data-slot="error-summary"]');
    expect(summary?.querySelector("h2")?.textContent).toBe("Fix these");
    expect(summary?.querySelector("p")?.textContent).toBe("The server refused the change.");
    result.unmount();
  });
});

describe("ErrorSummary", () => {
  test("names the problems and the server's word, and takes a class per part", () => {
    render(() => (
      <>
        <input id="email-control" aria-label="Email" />
        <ErrorSummary
          problems={[{ id: "email-control", label: "Email", message: "Enter an email" }]}
          failure="The server refused the change."
          heading="Fix these"
          classes={{ summary: "mine" }}
        />
      </>
    ));
    const summary = screen.getByRole("alert", { name: "Fix these" });
    expect(summary.classList.contains("mine")).toBe(true);
    expect(summary.textContent).toContain("The server refused the change.");
    expect(screen.getByRole("link", { name: "Email: Enter an email" }).getAttribute("href")).toBe(
      "#email-control",
    );
  });
});
