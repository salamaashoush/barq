import { describe, expect, test } from "bun:test";

import { serverProcess } from "./ssr-harness.ts";

function routed(names: string[], jsx: string, path: string): string {
  return `
    import { Outlet } from "@barqjs/router";
    import { createPageHandler, renderRoutes } from "@barqjs/router/server";
    import { ${names.join(", ")} } from "<arc>";

    const routeTree = [
      {
        path: "/",
        component: () => (${jsx}),
        children: [{ path: "", component: () => <p>overview</p> }],
      },
    ];

    export async function page() {
      const handler = createPageHandler({
        routeTree,
        app: (state) => renderRoutes(state),
        stream: false,
        document: (parts) => parts.body,
      });
      const response = await handler(new Request("http://localhost${path}"));
      return await response.text();
    }
  `;
}

describe("the charts on the server", () => {
  test("every chart writes its drawing and its table with no DOM", async () => {
    const jsx = `
      <main>
        <DonutChart label="Checks" data={[{ key: "up", label: "Up", value: 4, tone: "success" }]} />
        <ComboChart
          label="Runs"
          data={[{ day: "Mon", runs: 3, rate: 0.1 }]}
          x="day"
          bars={[{ key: "runs", label: "Runs" }]}
          lines={[{ key: "rate", label: "Rate" }]}
          dualAxis
        />
        <ScatterChart label="Requests" data={[{ a: 1, b: 2, c: 3 }]} x="a" y="b" size="c" />
        <FunnelChart label="Sign-ups" data={[{ key: "a", label: "Visited", value: 10 }]} />
        <Gauge label="Storage" value={72} thresholds={[{ value: 70, tone: "warning" }]} />
        <Heatmap label="Load" data={[{ d: "Mon", h: "09", v: 2 }]} x="h" y="d" value="v" />
      </main>
    `;
    const names = ["DonutChart", "ComboChart", "ScatterChart", "FunnelChart", "Gauge", "Heatmap"];
    const { code, html, errors } = await serverProcess(routed(names, jsx, "/"));
    expect(errors).toBe("");
    expect(code).toBe(0);
    for (const label of ["Checks", "Runs", "Requests", "Sign-ups", "Load"]) {
      expect(html).toContain(`aria-label="${label}"`);
      expect(html).toContain(`>${label}</caption>`);
    }
    expect(html).toContain('role="meter progressbar"');
    expect(html).toContain('aria-valuetext="72"');
    expect(html).toContain("var(--success)");
  });
});
