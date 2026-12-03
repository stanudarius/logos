import { READING_TRAILS } from "@/src/data/trailsData";

export function findTrailForThinker(name: string) {
  const query = name.trim().toLowerCase();
  if (!query) return undefined;
  return READING_TRAILS.find(trail =>
    trail.thinkerIds.some(id => {
      const thinker = id.toLowerCase();
      return query.includes(thinker) || thinker.includes(query);
    }),
  );
}
