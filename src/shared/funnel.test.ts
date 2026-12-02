import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { createFunnel, FUNNEL_URL, type FunnelReporter, type FunnelStep } from "./funnel";

function memoryReporter(accept: (step: FunnelStep) => boolean = () => true) {
  const state = { stored: [] as FunnelStep[], sent: [] as FunnelStep[] };
  const reporter: FunnelReporter = {
    readSentSteps: async () => [...state.stored],
    writeSentSteps: async (steps) => {
      state.stored = [...steps];
    },
    send: async (step) => {
      state.sent.push(step);
      return accept(step);
    },
  };
  return { state, reporter };
}

describe("createFunnel", () => {
  test("sends each step once per install", async () => {
    const { state, reporter } = memoryReporter();
    const report = createFunnel(reporter);
    await report("extension_recorded");
    await report("extension_recorded");
    await report("extension_exported_watermarked");
    expect(state.sent).toEqual(["extension_recorded", "extension_exported_watermarked"]);
    expect(state.stored).toEqual(["extension_recorded", "extension_exported_watermarked"]);
  });

  test("sends a step once when it is reported many times at the same moment", async () => {
    const { state, reporter } = memoryReporter();
    const report = createFunnel(reporter);
    await Promise.all([report("extension_upgrade_clicked"), report("extension_upgrade_clicked"), report("extension_upgrade_clicked")]);
    expect(state.sent).toEqual(["extension_upgrade_clicked"]);
  });

  test("retries a step whose request failed", async () => {
    let online = false;
    const { state, reporter } = memoryReporter(() => online);
    const report = createFunnel(reporter);
    await report("extension_installed");
    expect(state.stored).toEqual([]);
    online = true;
    await report("extension_installed");
    await report("extension_installed");
    expect(state.sent).toEqual(["extension_installed", "extension_installed"]);
    expect(state.stored).toEqual(["extension_installed"]);
  });

  test("keeps working after the storage throws", async () => {
    const { state, reporter } = memoryReporter();
    let broken = true;
    const report = createFunnel({
      ...reporter,
      readSentSteps: () => (broken ? Promise.reject(new Error("storage")) : reporter.readSentSteps()),
    });
    await report("extension_recorded");
    broken = false;
    await report("extension_recorded");
    expect(state.sent).toEqual(["extension_recorded"]);
  });
});

describe("reportFunnelStep", () => {
  const storage: Record<string, unknown> = {};
  const requests: { url: string; init: RequestInit }[] = [];
  const originalFetch = globalThis.fetch;
  const testGlobal = globalThis as unknown as { chrome?: unknown };

  testGlobal.chrome = {
    storage: {
      local: {
        get: async (key: string) => (key in storage ? { [key]: storage[key] } : {}),
        set: async (values: Record<string, unknown>) => Object.assign(storage, values),
      },
    },
  };
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    requests.push({ url, init });
    return new Response(JSON.stringify({ ok: true }));
  }) as unknown as typeof fetch;

  afterAll(() => {
    globalThis.fetch = originalFetch;
    delete testGlobal.chrome;
  });

  beforeEach(() => {
    requests.length = 0;
    for (const key of Object.keys(storage)) delete storage[key];
  });

  test("posts only the step name to the website, without cookies", async () => {
    const { reportExportSaved, reportFunnelStep } = await import("./funnel");
    await reportFunnelStep("extension_recorded");
    await reportExportSaved(true);
    await reportExportSaved(false);
    await reportFunnelStep("extension_recorded");

    expect(requests.map(({ url }) => url)).toEqual([FUNNEL_URL, FUNNEL_URL, FUNNEL_URL]);
    expect(FUNNEL_URL).toBe("https://screenix.studio/api/funnel");
    expect(requests.map(({ init }) => JSON.parse(String(init.body)))).toEqual([
      { name: "extension_recorded" },
      { name: "extension_exported_watermarked" },
      { name: "extension_exported_clean" },
    ]);
    for (const { init } of requests) {
      expect(init.method).toBe("POST");
      expect(init.credentials).toBe("omit");
    }
    expect(storage.funnelStepsSent).toEqual(["extension_recorded", "extension_exported_watermarked", "extension_exported_clean"]);
  });
});
