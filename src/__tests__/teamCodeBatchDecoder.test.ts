import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createTeamCodeBatchDecoder,
  fetchTeamCodeImportSource,
} from "@/utils/teamCodeService";

const productionUrl = "https://api.fireschain.org/onmyoji/v1/team-code/decode";
const source = { formation: { members: [] } };
const success = () => Response.json({ data: source });

describe("batch team code decoder", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("paces a ten-code production batch with room for a preflight", async () => {
    const startedAt = Date.now();
    const requestTimes: number[] = [];
    const fetch = vi.fn(async () => {
      requestTimes.push(Date.now() - startedAt);
      return success();
    });
    vi.stubGlobal("fetch", fetch);
    const decode = createTeamCodeBatchDecoder();
    const previews = Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        decode(`code-${index}`, { serviceUrl: productionUrl }),
      ),
    );

    await vi.runAllTimersAsync();

    await expect(previews).resolves.toEqual(Array(10).fill(source));
    expect(requestTimes).toEqual(
      Array.from({ length: 10 }, (_, index) => index * 2_600),
    );
  });

  it("leaves local batches and single-code imports immediate", async () => {
    const startedAt = Date.now();
    const fetch = vi.fn(async () => success());
    vi.stubGlobal("fetch", fetch);
    const decode = createTeamCodeBatchDecoder();
    const serviceUrl = "http://127.0.0.1:8787/onmyoji/v1/team-code/decode";

    await Promise.all([
      decode("local-1", { serviceUrl }),
      decode("local-2", { serviceUrl }),
      fetchTeamCodeImportSource("single-1", { serviceUrl: productionUrl }),
      fetchTeamCodeImportSource("single-2", { serviceUrl: productionUrl }),
    ]);

    expect(fetch).toHaveBeenCalledTimes(4);
    expect(Date.now()).toBe(startedAt);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("honors Retry-After before retrying a non-JSON 429", async () => {
    const startedAt = Date.now();
    const fetch = vi
      .fn(async () => success())
      .mockResolvedValueOnce(
        new Response("<html>Slow down</html>", {
          status: 429,
          headers: { "Retry-After": "60" },
        }),
      );
    vi.stubGlobal("fetch", fetch);
    const onRateLimit = vi.fn();
    const decode = createTeamCodeBatchDecoder();
    const result = decode("code", {
      serviceUrl: productionUrl,
      onRateLimit,
      formationValidation: true,
    });

    await vi.advanceTimersByTimeAsync(59_999);
    expect(onRateLimit).toHaveBeenCalledWith(startedAt + 60_000);
    expect(fetch).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual(source);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch).toHaveBeenLastCalledWith(
      productionUrl,
      expect.objectContaining({
        body: JSON.stringify({ teamCode: "code", formationValidation: true }),
      }),
    );
  });

  it("cancels a pending retry while retaining cooldown when a new batch starts", async () => {
    const fetch = vi
      .fn(async () => success())
      .mockResolvedValueOnce(new Response("Rate limited", { status: 429 }));
    vi.stubGlobal("fetch", fetch);
    const controller = new AbortController();
    const decode = createTeamCodeBatchDecoder();
    const canceled = expect(
      decode("canceled", {
        serviceUrl: productionUrl,
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });

    await vi.advanceTimersByTimeAsync(1);
    controller.abort();
    await canceled;

    const restarted = decode("restarted", { serviceUrl: productionUrl });
    await vi.advanceTimersByTimeAsync(10_398);
    expect(fetch).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await expect(restarted).resolves.toEqual(source);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("reports repeated rate limiting after one retry", async () => {
    const fetch = vi.fn(async () => new Response("Limited", { status: 429 }));
    vi.stubGlobal("fetch", fetch);
    const decode = createTeamCodeBatchDecoder();
    const result = expect(
      decode("code", { serviceUrl: productionUrl }),
    ).rejects.toThrow("阵容码请求过于频繁");

    await vi.runAllTimersAsync();

    await result;
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
