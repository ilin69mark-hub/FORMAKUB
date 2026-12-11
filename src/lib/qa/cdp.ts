/**
 * Минимальный клиент Chrome DevTools Protocol для визуальных проверок QA.
 *
 * Используется как fallback, когда Playwright не установлен, но в окружении
 * есть Chrome с `--remote-debugging-port` (тот же подход, что в
 * scripts/browser-smoke.mjs). Внешних зависимостей нет: глобальный WebSocket.
 */

export interface CdpMetrics {
  svg: boolean;
  groups: { label: string; x: number; y: number; width: number; height: number }[];
}

export interface CdpPage {
  evaluate: <T>(expression: string) => Promise<T>;
  metrics: () => Promise<CdpMetrics>;
  screenshot: () => Promise<Buffer>;
  consoleErrors: () => string[];
  close: () => Promise<void>;
}

export async function openCdpPage(
  cdpBaseUrl: string,
  url: string,
  options: { viewport?: { width: number; height: number }; timeoutMs?: number } = {},
): Promise<CdpPage> {
  const timeoutMs = options.timeoutMs ?? 60_000;
  const target = (await fetch(`${cdpBaseUrl}/json/new?about:blank`, { method: "PUT" }).then(
    (response) => response.json(),
  )) as { id: string; webSocketDebuggerUrl: string };
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("CDP: timeout открытия WebSocket")), 10_000);
    ws.addEventListener("open", () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
    ws.addEventListener("error", (event) => {
      clearTimeout(timer);
      reject(new Error(`CDP: ошибка WebSocket ${String(event)}`));
    }, { once: true });
  });

  let nextId = 1;
  const pending = new Map<number, { resolve: (value: unknown) => void; reject: (error: Error) => void }>();
  const consoleErrors: string[] = [];

  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String((event as MessageEvent).data)) as {
      id?: number;
      method?: string;
      params?: Record<string, unknown>;
      result?: unknown;
      error?: { message: string };
    };
    if (message.id && pending.has(message.id)) {
      const waiter = pending.get(message.id)!;
      pending.delete(message.id);
      if (message.error) waiter.reject(new Error(message.error.message));
      else waiter.resolve(message.result);
    }
    if (message.method === "Runtime.exceptionThrown") {
      const details = message.params?.exceptionDetails as { text?: string } | undefined;
      consoleErrors.push(details?.text ?? "JS exception");
    }
    if (message.method === "Log.entryAdded") {
      const entry = message.params?.entry as { level?: string; text?: string } | undefined;
      if (entry?.level === "error" && !/401|403|Failed to load resource/.test(entry.text ?? "")) {
        consoleErrors.push(entry.text ?? "console error");
      }
    }
  });

  const send = <T>(method: string, params: Record<string, unknown> = {}): Promise<T> => {
    const id = nextId++;
    return new Promise<T>((resolve, reject) => {
      pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  };

  const deadline = Date.now() + timeoutMs;
  try {
    await send("Page.enable");
    await send("Runtime.enable");
    await send("Log.enable");
    if (options.viewport) {
      await send("Emulation.setDeviceMetricsOverride", {
        width: options.viewport.width,
        height: options.viewport.height,
        deviceScaleFactor: 1,
        mobile: false,
      });
    }
    await send("Page.navigate", { url });
    // Ждём готовности документа и появления SVG сцены.
    let ready = false;
    while (Date.now() < deadline) {
      const state = await send<{ result?: { value?: string } }>("Runtime.evaluate", {
        expression: "document.readyState",
        returnByValue: true,
      }).catch(() => null);
      if (state?.result?.value === "complete") {
        const hasSvg = await send<{ result?: { value?: boolean } }>("Runtime.evaluate", {
          expression: "Boolean(document.querySelector('svg'))",
          returnByValue: true,
        }).catch(() => null);
        if (hasSvg?.result?.value) {
          ready = true;
          break;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!ready) throw new Error("CDP: страница не отрисовала SVG за отведённое время");
  } catch (error) {
    ws.close();
    throw error;
  }

  const evaluate = async <T>(expression: string): Promise<T> => {
    const result = await send<{ result?: { value?: T } }>("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    return result.result?.value as T;
  };

  const metrics = () =>
    evaluate<CdpMetrics>(`(() => {
      const svg = document.querySelector('svg');
      const nodes = Array.from(document.querySelectorAll('[aria-label]'));
      const groups = nodes
        .filter((node) => (node.getAttribute('aria-label') || '').includes('ширина'))
        .map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            label: node.getAttribute('aria-label') || '',
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
          };
        });
      return { svg: Boolean(svg), groups };
    })()`);

  const screenshot = async (): Promise<Buffer> => {
    const shot = await send<{ data: string }>("Page.captureScreenshot", { format: "png" });
    return Buffer.from(shot.data, "base64");
  };

  const close = async () => {
    ws.close();
    await fetch(`${cdpBaseUrl}/json/close/${target.id}`).catch(() => undefined);
  };

  return {
    evaluate,
    metrics,
    screenshot,
    consoleErrors: () => [...consoleErrors],
    close,
  };
}
