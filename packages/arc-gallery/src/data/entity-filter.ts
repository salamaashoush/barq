import { MEMBERS, PROJECTS } from "./people.ts";

export interface EntityHit {
  readonly id: string;
  readonly label: string;
  readonly description: string;
}

export interface EntityPage {
  readonly results: readonly EntityHit[];
  readonly next?: number;
}

export interface EntityQuery {
  query: string;
  cursor?: number;
  kind?: "people" | "projects";
}

const PAGE = 8;

export function normalizeEntityQuery(input: EntityQuery) {
  return {
    query: input.query.trim().toLowerCase(),
    cursor: input.cursor ?? 0,
    kind: input.kind === "projects" ? ("projects" as const) : ("people" as const),
  };
}

export function filterEntities(input: EntityQuery): EntityPage {
  const data = normalizeEntityQuery(input);
  const all: EntityHit[] =
    data.kind === "projects"
      ? PROJECTS.map((project) => ({
          id: project.id,
          label: project.name,
          description: project.key,
        }))
      : MEMBERS.map((member) => ({
          id: member.id,
          label: member.name,
          description: `${member.role}, ${member.team} · ${member.email}`,
        }));
  const hits = all.filter(
    (hit) =>
      hit.label.toLowerCase().includes(data.query) ||
      hit.description.toLowerCase().includes(data.query),
  );
  const page = hits.slice(data.cursor, data.cursor + PAGE);
  const next = data.cursor + PAGE < hits.length ? data.cursor + PAGE : undefined;
  return next === undefined ? { results: page } : { results: page, next };
}
