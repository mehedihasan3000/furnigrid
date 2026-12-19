import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  DEFAULT_DEV_TRUST_PROXY_HOPS,
  DEFAULT_PRODUCTION_TRUST_PROXY_HOPS,
  resolveTrustProxyHops,
} from "./lib/trust-proxy.js";

describe("reverse-proxy hop resolution (SRS 12.1 rate limiting)", () => {
  it("defaults to one hop outside production and two in production", () => {
    assert.equal(resolveTrustProxyHops(undefined, "development"), DEFAULT_DEV_TRUST_PROXY_HOPS);
    assert.equal(resolveTrustProxyHops(undefined, "test"), DEFAULT_DEV_TRUST_PROXY_HOPS);
    assert.equal(
      resolveTrustProxyHops(undefined, "production"),
      DEFAULT_PRODUCTION_TRUST_PROXY_HOPS,
    );
    assert.equal(DEFAULT_DEV_TRUST_PROXY_HOPS, 1);
    assert.equal(DEFAULT_PRODUCTION_TRUST_PROXY_HOPS, 2);
  });

  it("honours an explicit hop count, including zero for direct exposure", () => {
    assert.equal(resolveTrustProxyHops("3", "production"), 3);
    assert.equal(resolveTrustProxyHops(" 0 ", "production"), 0);
    assert.equal(resolveTrustProxyHops("1", "production"), 1);
  });

  it("falls back to the environment default for malformed or out-of-range values", () => {
    for (const raw of ["", "  ", "two", "1.5", "-1", "11", "true", "1,2"]) {
      assert.equal(
        resolveTrustProxyHops(raw, "production"),
        DEFAULT_PRODUCTION_TRUST_PROXY_HOPS,
        `production fallback for ${JSON.stringify(raw)}`,
      );
      assert.equal(
        resolveTrustProxyHops(raw, "development"),
        DEFAULT_DEV_TRUST_PROXY_HOPS,
        `development fallback for ${JSON.stringify(raw)}`,
      );
    }
  });
});
