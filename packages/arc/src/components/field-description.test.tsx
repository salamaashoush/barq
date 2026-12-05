import { describe, expect, test } from "bun:test";
import { createSignal } from "@barqjs/core";
import { render } from "@barqjs/testing";

import { hydrates, settle } from "../test-arc.ts";
import { DateRangeField } from "./date-range-field.tsx";
import { PhoneField } from "./phone-field.tsx";
import { RangeSlider } from "./range-slider.tsx";
import { SegmentedField } from "./segmented-control.tsx";
import { TagInput } from "./tag-input.tsx";
import { TimeField } from "./time-field.tsx";

const ITEMS = [
  { value: "low", label: "Low" },
  { value: "high", label: "High" },
];

/** Every id an `aria-describedby` names, and whether the page has it. */
function described(root: Element): [string, boolean][] {
  return [...root.querySelectorAll("[aria-describedby]")].flatMap((element) =>
    (element.getAttribute("aria-describedby") ?? "")
      .split(" ")
      .filter((id) => id !== "")
      .map((id): [string, boolean] => [id, document.getElementById(id) !== null]),
  );
}

describe("a field's description given only sometimes", () => {
  test("is named by aria-describedby only while it is drawn", async () => {
    const [shown, setShown] = createSignal(false);
    const { container } = render(() => (
      <div>
        <TimeField label="Opens" description={shown() ? <b>Shown to the team.</b> : undefined} />
        <PhoneField
          label="Mobile"
          defaultCountry="EG"
          description={shown() ? <b>Shown to the team.</b> : undefined}
        />
        <TagInput label="Hosts" description={shown() ? <b>Shown to the team.</b> : undefined} />
        <SegmentedField
          label="Severity"
          items={ITEMS}
          description={shown() ? <b>Shown to the team.</b> : undefined}
        />
        <DateRangeField
          label="Period"
          description={shown() ? <b>Shown to the team.</b> : undefined}
        />
        <RangeSlider
          label="Price"
          defaultValue={[20, 60]}
          description={shown() ? <b>Shown to the team.</b> : undefined}
        />
      </div>
    ));
    await settle();
    expect(described(container).filter(([, found]) => !found)).toEqual([]);
    setShown(true);
    await settle();
    expect(container.querySelectorAll("b").length).toBe(6);
    expect(described(container).filter(([, found]) => !found)).toEqual([]);
  });

  test("hydrates in place with every description present", async () => {
    const result = await hydrates(`
      import { PhoneField, RangeSlider, SegmentedField, TagInput, TimeField } from "<arc>";
      const items = [{ value: "low", label: "Low" }, { value: "high", label: "High" }];
      export function Page() {
        return (
          <div>
            <TimeField label="Opens" description={true ? <b>Local time.</b> : undefined} />
            <PhoneField label="Mobile" defaultCountry="EG" description={true ? <b>For codes.</b> : undefined} />
            <TagInput label="Hosts" description={true ? <b>Comma between.</b> : undefined} />
            <SegmentedField label="Severity" items={items} description={true ? <b>Who is paged.</b> : undefined} />
            <RangeSlider label="Price" defaultValue={[20, 60]} description={true ? <b>In dollars.</b> : undefined} />
          </div>
        );
      }
    `);
    expect(result.container.querySelectorAll("b").length).toBe(5);
    result.unmount();
  });
});
