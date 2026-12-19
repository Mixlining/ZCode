import { describe, expect, it } from "vitest";
import type { ModelAnomalyGuardMarker } from "@zcode/contracts";
import {
  captureLocalModelRequests,
  TestAiSdkModelAdapter,
  TestProviderConfigFixture,
} from "./test-provider-config.js";
import { executeAdapterGenerateText, executeAdapterStreamText } from "./test-adapter-model.js";

// 规格：docs/design/v2/model/README.md「x-zcode-anomaly-guard」与 loop/model-anomaly-fallbacks.md §4.3、§5。
// 校验 SDK 组装后的本地归因，并在实际出口确认已剔除。
const ANOMALY_GUARD_HEADER = "x-zcode-anomaly-guard";

describe("x-zcode-anomaly-guard HTTP header", () => {
  it.each([false, true])(
    "只在兜底触发的请求上生成，去重排序，静态同名 header 被剔除，streaming=%s",
    async (streaming) => {
      const { adapter, requests } = createCapture();
      await captureCall(adapter, streaming, "sess_resend", ["repetition_loop_resend"]);
      await captureCall(adapter, streaming, "sess_both", [
        "repetition_loop_resend",
        "repeated_tool_result_reminder",
        "repetition_loop_resend",
      ]);
      await captureCall(adapter, streaming, "sess_none", undefined);

      expect(requests.map((request) => request.headers.get(ANOMALY_GUARD_HEADER))).toEqual([
        "repetition_loop_resend",
        "repeated_tool_result_reminder,repetition_loop_resend",
        null,
      ]);
      for (const request of requests) {
        expect(request.headers.get("x-static-marker")).toBe("preserved");
        expect(await request.text()).not.toContain("repetition_loop_resend");
      }
    },
  );

  it("出现未知标记时整头省略", async () => {
    const { adapter, requests } = createCapture();
    await captureCall(adapter, false, "sess_unknown", [
      "repetition_loop_resend",
      "unknown_marker" as ModelAnomalyGuardMarker,
    ]);

    expect(requests[0]?.headers.get(ANOMALY_GUARD_HEADER)).toBeNull();
  });
});

function createCapture() {
  const requests: Request[] = [];
  const registry = new TestProviderConfigFixture({
    env: {},
    defaultHeaders: { "X-ZCode-Anomaly-Guard": "stale_default" },
    providers: {
      fixture: {
        kind: "openai-compatible",
        apiKey: "fake-key",
        baseURL: "https://provider.example.test/v1",
        headers: {
          "x-zcode-anomaly-guard": "stale_provider",
          "x-static-marker": "preserved",
        },
      },
    },
  });
  const adapter = new TestAiSdkModelAdapter({
    registry,
    ...captureLocalModelRequests(requests),
    retry: { baseDelayMs: 0, maxDelayMs: 0, jitter: false, maxAttempts: 1 },
  });
  return { adapter, requests };
}

async function captureCall(
  adapter: TestAiSdkModelAdapter,
  streaming: boolean,
  sessionId: string,
  markers: readonly ModelAnomalyGuardMarker[] | undefined,
) {
  const request = {
    providerId: "fixture" as never,
    modelId: "model-a" as never,
    modelRequestSessionType: "main" as const,
    ...(markers ? { anomalyGuardMarkers: markers } : {}),
    messages: [{ role: "user" as const, content: "header capture" }],
    metadata: { querySource: "main_turn", sessionId },
  };
  const send = async () => {
    if (streaming) {
      for await (const _event of executeAdapterStreamText(adapter, request)) {
        // 消费到 transport 返回的预期捕获错误。
      }
    } else {
      await executeAdapterGenerateText(adapter, request);
    }
  };
  await expect(send()).rejects.toThrow("Provider rejected the model request.");
}
