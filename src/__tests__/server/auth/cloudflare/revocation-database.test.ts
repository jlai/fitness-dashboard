/**
 * @jest-environment node
 */
import { CloudflareKVRevocationDatabase } from "@/server/auth/revocation-database";
import {
  createAuthMiniflare,
  type AuthMiniflare,
} from "@/__tests__/helpers/cloudflare-miniflare";

function token(overrides?: { jti?: string; sub?: string; iat?: number }) {
  return {
    jti: overrides?.jti ?? "jti-1",
    sub: overrides?.sub ?? "user-1",
    iat: overrides?.iat ?? Math.floor(Date.now() / 1000),
  };
}

describe("CloudflareKVRevocationDatabase (Miniflare)", () => {
  let authMf: AuthMiniflare;

  beforeEach(async () => {
    authMf = await createAuthMiniflare();
  }, 30_000);

  afterEach(async () => {
    await authMf.dispose();
  });

  it("stores revoked token ids in KV and treats them as revoked", async () => {
    const kv = await authMf.getKv();
    const db = new CloudflareKVRevocationDatabase(kv);
    const expiresAt = Math.floor(Date.now() / 1000) + 120;

    await db.add("jti-1", expiresAt);

    await expect(kv.get("jti-1")).resolves.toBe("1");
    await expect(db.isRevoked(token({ jti: "jti-1" }))).resolves.toBe(true);
    await expect(db.isRevoked(token({ jti: "jti-2" }))).resolves.toBe(false);
  });

  it("uses Cloudflare KV's minimum lifetime when less than 60 seconds remain", async () => {
    const kv = await authMf.getKv();
    const db = new CloudflareKVRevocationDatabase(kv);
    const now = Math.floor(Date.now() / 1000);

    await db.add("jti-1", now + 10);

    await expect(kv.get("jti-1")).resolves.toBe("1");
    await expect(db.isRevoked(token({ jti: "jti-1" }))).resolves.toBe(true);
  });

  it("does not store an already-expired token id", async () => {
    const kv = await authMf.getKv();
    const db = new CloudflareKVRevocationDatabase(kv);

    await db.add("jti-1", Math.floor(Date.now() / 1000) - 1);

    await expect(kv.get("jti-1")).resolves.toBeNull();
    await expect(db.isRevoked(token({ jti: "jti-1" }))).resolves.toBe(false);
  });

  it("stores issued-before watermarks under a before: key", async () => {
    const kv = await authMf.getKv();
    const db = new CloudflareKVRevocationDatabase(kv);
    const cutoff = Math.floor(Date.now() / 1000);

    await db.invalidateIssuedBeforeNow("user-1");

    await expect(kv.get("before:user-1")).resolves.toBe(String(cutoff));
    await expect(
      db.isRevoked(token({ sub: "user-1", iat: cutoff - 1 })),
    ).resolves.toBe(true);
    await expect(
      db.isRevoked(token({ sub: "user-1", iat: cutoff })),
    ).resolves.toBe(false);
  });

  it("writes the current timestamp without reading an existing watermark", async () => {
    const kv = await authMf.getKv();
    const db = new CloudflareKVRevocationDatabase(kv);

    await kv.put("before:user-1", "1");
    await db.invalidateIssuedBeforeNow("user-1");

    const stored = await kv.get("before:user-1");
    expect(stored).toBe(String(Math.floor(Date.now() / 1000)));
    expect(stored).not.toBe("1");
  });
});
