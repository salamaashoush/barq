import { IS_STATIC } from "../gallery/asset.ts";
import { searchEntities } from "../server/entities.ts";
import {
  type EntityHit,
  type EntityPage,
  type EntityQuery,
  filterEntities,
} from "./entity-filter.ts";

export type { EntityHit, EntityPage, EntityQuery };

export interface EntitySearchRequest {
  data: EntityQuery;
  signal?: AbortSignal;
}

/**
 * Search people and projects. Calls the server function in live deployments, or
 * filters the workspace directory directly in the browser on static builds.
 */
export async function queryEntities(options: EntitySearchRequest): Promise<EntityPage> {
  if (IS_STATIC) {
    await new Promise<void>((resolve, reject) => {
      if (options.signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      const timer = setTimeout(resolve, 180);
      options.signal?.addEventListener(
        "abort",
        () => {
          clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        },
        { once: true },
      );
    });
    return filterEntities(options.data);
  }
  return searchEntities(options);
}
