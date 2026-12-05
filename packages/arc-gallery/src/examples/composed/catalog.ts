import type { GroupCatalog } from "../../gallery/types.ts";

export const catalog: GroupCatalog = {
  slug: "composed",
  title: "Composed playground",
  description:
    "A whole playground from createPlayground: a toy language's REPL and test runner as adapters, and everything else barq's.",
  examples: [
    {
      id: "toy-playground",
      title: "Calc playground",
      description:
        "Calc, a toy language of lets, prints and checks, given to createPlayground as a REPL, a test provider, a build task (Mod+Shift+B checks every .calc file into Problems) and a grammar. The rest is the composition: the Explorer, Search and Tests views, the editor, the REPL, Console, Problems and Output, projects kept in this browser (new from a template, open, rename, duplicate, delete, a ZIP out and back in with its PNG, a share link), and the Rates app previewed on its own origin, whose TypeScript tests run in a worker there with a failure traced to its line.",
      covers: [
        "createPlayground",
        "PlaygroundBuild",
        "ProjectsDialog",
        "projectStore",
        "projectZip",
        "readProjectZip",
        "previewTests",
        "workspaceTests",
        "discoverTests",
      ],
    },
  ],
};
