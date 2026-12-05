import type { Demos } from "../../gallery/types.ts";
import ToyPlayground from "./toy-playground.tsx";
import toyPlayground from "./toy-playground.tsx?raw";

export const demos: Demos = {
  "toy-playground": { component: ToyPlayground, code: toyPlayground, fill: true },
};
