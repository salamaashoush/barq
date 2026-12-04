import { describe, expect, test } from "bun:test";
import { type Child, createContext, createSignal, flush, useContext } from "@barqjs/core";
import { render } from "@barqjs/testing";

import { Given } from "./given.tsx";

const Place = createContext("outside", "Place");

interface CardProps {
  header?: Child;
  footer?: Child;
}

function Reader() {
  const place = useContext(Place);
  return <em>{place()}</em>;
}

describe("Given", () => {
  test("draws its wrapper only while a part given conditionally draws something", () => {
    const [shown, setShown] = createSignal(false);
    function Card(props: CardProps) {
      return (
        <section>
          <Given part={props.header}>{(header) => <header>{header()}</header>}</Given>
        </section>
      );
    }
    const { container } = render(() => (
      <Card header={shown() ? <b>Signing as alice</b> : undefined} />
    ));
    flush();
    expect(container.querySelector("header")).toBeNull();
    setShown(true);
    flush();
    expect(container.querySelector("header")?.textContent).toBe("Signing as alice");
    setShown(false);
    flush();
    expect(container.querySelector("header")).toBeNull();
  });

  test("builds the part where it is drawn, under the providers around that spot", () => {
    function Card(props: CardProps) {
      return (
        <Place value="inside">
          <Given part={props.footer}>{(footer) => <footer>{footer()}</footer>}</Given>
        </Place>
      );
    }
    const { container } = render(() => <Card footer={<Reader />} />);
    flush();
    expect(container.querySelector("footer")?.textContent).toBe("inside");
  });
});
