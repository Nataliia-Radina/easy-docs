import type { Generator } from "./types.ts";
import { v1 } from "./v1.ts";

// Register new experiments here: v2 (smart file selection), v3 (plan -> text), ...
export const GENERATORS: Record<string, Generator> = {
  [v1.id]: v1,
};

export function getGenerator(id: string): Generator {
  const gen = GENERATORS[id];
  if (!gen) {
    throw new Error(`Unknown generator "${id}". Available: ${Object.keys(GENERATORS).join(", ")}`);
  }
  return gen;
}
