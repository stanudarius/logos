export function feedStorage(userId: string) {
  const key = (name: string) => `logos:${userId}:${name}`;
  function read(name: string): unknown {
    try { return JSON.parse(localStorage.getItem(key(name)) ?? "null"); }
    catch { return null; }
  }
  return {
    seen(): string[] {
      const value = read("seenCards");
      return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
    },
    interests(): Record<string, number> {
      const value = read("sessionInterests");
      return value && typeof value === "object" && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).filter(([,v]) => Number.isFinite(v))) : {};
    },
    seeded: () => read("quizSeeded") === true,
    write(name: string, value: unknown) {
      try { localStorage.setItem(key(name), JSON.stringify(value)); }
      catch { /* The in-memory feed also works when storage is unavailable. */ }
    },
  };
}
