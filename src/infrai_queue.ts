const BASE_URL = "https://api.infrai.cc";
const QUEUE_NAME = "shipment-notifications";
const MAX_ATTEMPTS = 4;

type InfraiErrorBody = {
  code?: string;
  message?: string;
  hint?: string;
  [key: string]: unknown;
};

type Envelope<T> = {
  ok: boolean;
  data?: T;
  error?: InfraiErrorBody;
  metadata?: unknown;
};

export class InfraiError extends Error {
  readonly code: string;
  readonly details: InfraiErrorBody;
  readonly status: number;

  constructor(
    code: string,
    details: InfraiErrorBody,
    status: number,
  ) {
    super(details.message ?? details.hint ?? code);
    this.name = "InfraiError";
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

function retryDelay(response: Response, attempt: number): number {
  const retryAfter = response.headers.get("retry-after");
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
    const dateDelay = Date.parse(retryAfter) - Date.now();
    if (Number.isFinite(dateDelay)) return Math.max(0, dateDelay);
  }
  return 250 * 2 ** attempt;
}

const sleep = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

export class InfraiQueue {
  private readonly apiKey: string;
  private readonly fetcher: typeof fetch;

  constructor(
    apiKey = process.env.INFRAI_API_KEY,
    fetcher: typeof fetch = fetch,
  ) {
    if (!apiKey) throw new Error("INFRAI_API_KEY is required");
    this.apiKey = apiKey;
    this.fetcher = fetcher;
  }

  async publish(payload: unknown, idempotencyKey: string): Promise<unknown> {
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      const response = await this.fetcher(`${BASE_URL}/v1/queue/publish`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          queue: QUEUE_NAME,
          payload,
          idempotency_key: idempotencyKey,
        }),
      });

      const envelope = (await response.json()) as Envelope<unknown>;
      if (!envelope.ok) {
        if (response.status === 429 && attempt < MAX_ATTEMPTS - 1) {
          await sleep(retryDelay(response, attempt));
          continue;
        }
        const details = envelope.error ?? {};
        throw new InfraiError(details.code ?? "INFRAI_REQUEST_REJECTED", details, response.status);
      }
      if (response.status >= 500) {
        throw new Error(`Infrai transport response ${response.status}`);
      }
      return envelope.data;
    }
    throw new Error("Publish attempts exhausted");
  }
}

// Canonical call-site idiom used by the service: infrai.queue.publish(payload, idempotencyKey).
export const infrai = {
  queue: {
    publish: (payload: unknown, idempotencyKey: string) =>
      new InfraiQueue().publish(payload, idempotencyKey),
  },
};
