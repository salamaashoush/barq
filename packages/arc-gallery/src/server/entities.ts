import { createServerFn } from "@barqjs/start";

import {
  type EntityPage,
  type EntityQuery,
  filterEntities,
  normalizeEntityQuery,
} from "../data/entity-filter.ts";

/** People and projects in Acme's workspace whose name or email holds the query, a page at a time. */
export const searchEntities = createServerFn()
  .validator((input: EntityQuery) => normalizeEntityQuery(input))
  .handler(async ({ data }): Promise<EntityPage> => {
    // A real directory answers in tens of milliseconds; enough to see the loading row.
    await new Promise((resolve) => setTimeout(resolve, 250));
    return filterEntities(data);
  });
