const DEFAULT_RETRIES = 2;

export function isRateLimitError(error: unknown): boolean {
  const value = error instanceof Error ? error.message : String(error);
  return /429|rate.?limit|quota|resource.?exhausted/i.test(value);
}

export async function retryRateLimited<T>(
  operationName: string,
  operation: () => Promise<T>,
  sleep: (milliseconds: number) => Promise<void> = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  maxRetries = DEFAULT_RETRIES,
): Promise<T> {
  const allowedRetries = operationName === 'place_order' || operationName === 'add_to_cart' ? 0 : maxRetries;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isRateLimitError(error) || attempt >= allowedRetries) throw error;
      await sleep(250 * 2 ** attempt);
    }
  }
}
