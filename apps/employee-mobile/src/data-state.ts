export type LoadState<T> = { scope: string; data: T | null; error: string | null; pending: boolean };

export function visibleState<T>(state: LoadState<T>, scope: string): Omit<LoadState<T>, "scope"> {
  return state.scope === scope
    ? { data: state.data, error: state.error, pending: state.pending }
    : { data: null, error: null, pending: true };
}

export type SectionResult<T> = { data: T | null; error: string | null };
export function settledSection<T>(result: PromiseSettledResult<T>): SectionResult<T> {
  return result.status === "fulfilled"
    ? { data: result.value, error: null }
    : { data: null, error: result.reason instanceof Error ? result.reason.message : "This section is unavailable." };
}

export async function loadSection<T>(load: () => Promise<T>): Promise<SectionResult<T>> {
  try { return { data: await load(), error: null }; }
  catch (cause) { return { data: null, error: cause instanceof Error ? cause.message : "This section is unavailable." }; }
}
