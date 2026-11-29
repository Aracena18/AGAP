// Test-only JSON reader matching Node Response.json() without requiring DOM lib in tsconfig.platform.json.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function readJson<T = any>(response: Response): Promise<T> {
  return (await response.json()) as T;
}
