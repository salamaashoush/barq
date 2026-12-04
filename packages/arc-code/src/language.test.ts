import { describe, expect, test } from "bun:test";

import { defineLanguage } from "./define-language.ts";
import { languageLabel, languageOfPath, registerLanguageFiles } from "./language.ts";

describe("languageOfPath and languageLabel", () => {
  test("name the languages built in by a file's ending", () => {
    expect(languageOfPath("src/app.tsx")).toBe("tsx");
    expect(languageOfPath("types/env.d.ts")).toBe("typescript");
    expect(languageOfPath("pact.toml")).toBe("toml");
    expect(languageOfPath("README.MD")).toBe("markdown");
    expect(languageOfPath(".gitignore")).toBeUndefined();
    expect(languageLabel("toml")).toBe("TOML");
    expect(languageLabel(undefined)).toBe("Plain text");
    expect(languageLabel("plaintext")).toBe("Plain text");
  });

  test("learn a defined language's files and label", () => {
    defineLanguage({ name: "toy-files", label: "Toy", extensions: [".toy", ".toy.test"] });
    expect(languageOfPath("lib/main.toy")).toBe("toy-files");
    expect(languageOfPath("lib/main.toy.test")).toBe("toy-files");
    expect(languageLabel("toy-files")).toBe("Toy");
  });

  test("a file's whole name wins over its ending", () => {
    registerLanguageFiles({ name: "dockerfile", label: "Dockerfile", filenames: ["Dockerfile"] });
    expect(languageOfPath("deploy/Dockerfile")).toBe("dockerfile");
    expect(languageLabel("unknown-language")).toBe("unknown-language");
  });
});
