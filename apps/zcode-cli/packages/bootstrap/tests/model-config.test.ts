import { describe, expect, it } from "vitest";
import {
  resolveClientLanguageForHeaders,
  createRuntimeAiSdkModelExecutionConfig,
} from "../src/model-config.js";
import { createModelAdapter, type CreateModelAdapterOptions } from "../src/model-factory.js";

describe("createModelAdapter", () => {
  it("缺少执行基础设施配置时拒绝创建 Adapter", () => {
    expect(() => createModelAdapter({ env: {} } as CreateModelAdapterOptions)).toThrow(
      "requires executionConfig",
    );
  });
});

describe("createRuntimeAiSdkModelExecutionConfig", () => {
  it("只装配网络和路由，不注入客户端身份", () => {
    const endpointRoutingPort = {
      async resolve(url: string) {
        return { routed: false, url };
      },
    };
    const config = createRuntimeAiSdkModelExecutionConfig(
      { ZCODE_APP_VERSION: "3.9.0", ZCODE_ENV: "test" },
      {
        endpointRoutingPort,
        network: {
          caCertFile: "/tmp/test-ca.pem",
          httpProxy: "http://proxy.example.com",
          noProxy: "localhost",
        },
      },
    );
    expect(config).not.toHaveProperty("defaultHeaders");
    expect(config).toMatchObject({
      endpointRoutingPort,
      network: {
        caCertFile: "/tmp/test-ca.pem",
        httpProxy: "http://proxy.example.com",
        noProxy: "localhost",
      },
    });
  });

  it("过滤空网络配置", () => {
    expect(createRuntimeAiSdkModelExecutionConfig({}, { network: {} })).not.toHaveProperty(
      "network",
    );
  });
});

describe("resolveClientLanguageForHeaders", () => {
  it("路由配置仍优先使用桌面下发的界面语言，非法值回落 Intl", () => {
    expect(resolveClientLanguageForHeaders({ ZCODE_CLIENT_LANGUAGE: " ja-JP " })).toBe("ja-JP");
    for (const value of ["", "  ", "ko\u0001KR"]) {
      expect(resolveClientLanguageForHeaders({ ZCODE_CLIENT_LANGUAGE: value })).toBe(
        Intl.DateTimeFormat().resolvedOptions().locale,
      );
    }
  });
});
