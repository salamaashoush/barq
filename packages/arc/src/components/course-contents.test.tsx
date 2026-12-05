import { describe, expect, test } from "bun:test";

import { hydrates } from "../test-arc.ts";

describe("CourseContents on the server", () => {
  test("an empty section's own line is hydrated in place", async () => {
    const result = await hydrates(`
      import { CourseContents } from "<arc>";
      export function Page() {
        return (
          <CourseContents
            label="Course"
            groups={[{ id: "week-1", title: "Week 1", items: [] }]}
            emptyText={true ? <span>Lessons land on Monday.</span> : undefined}
          />
        );
      }
    `);
    expect(result.container.textContent).toContain("Lessons land on Monday.");
    result.unmount();
  });
});
