/**
 * @jest-environment node
 */
import { ENCRYPTED_REFRESH_TOKEN_EXPIRATION_SECONDS } from "@/config/encrypted-token";
import { MemoryRevocationDatabase } from "@/server/auth/revocation-database";

function token(overrides?: { jti?: string; sub?: string; iat?: number }) {
  return {
    jti: overrides?.jti ?? "jti-1",
    sub: overrides?.sub ?? "user-1",
    iat: overrides?.iat ?? Math.floor(Date.now() / 1000),
  };
}

describe("MemoryRevocationDatabase", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("revokes a token id until it expires", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00Z"));

    const db = new MemoryRevocationDatabase();
    const expiresAt = Math.floor(Date.now() / 1000) + 60;

    await db.add("jti-1", expiresAt);

    await expect(db.isRevoked(token({ jti: "jti-1" }))).resolves.toBe(true);
    await expect(db.isRevoked(token({ jti: "jti-2" }))).resolves.toBe(false);

    jest.setSystemTime(new Date("2026-01-01T00:01:01Z"));

    await expect(db.isRevoked(token({ jti: "jti-1" }))).resolves.toBe(false);
  });

  it("does not store an already-expired token id", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00Z"));

    const db = new MemoryRevocationDatabase();
    await db.add("jti-1", Math.floor(Date.now() / 1000) - 1);

    await expect(db.isRevoked(token({ jti: "jti-1" }))).resolves.toBe(false);
  });

  it("invalidates tokens issued before now for a sub", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00Z"));

    const db = new MemoryRevocationDatabase();
    const cutoff = Math.floor(Date.now() / 1000);

    await db.invalidateIssuedBeforeNow("user-1");

    await expect(
      db.isRevoked(token({ sub: "user-1", iat: cutoff - 1 })),
    ).resolves.toBe(true);
    await expect(
      db.isRevoked(token({ sub: "user-1", iat: cutoff })),
    ).resolves.toBe(false);
    await expect(
      db.isRevoked(token({ sub: "user-2", iat: cutoff - 1 })),
    ).resolves.toBe(false);
  });

  it("overwrites the previous issued-before watermark", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00Z"));

    const db = new MemoryRevocationDatabase();
    const earlier = Math.floor(Date.now() / 1000);

    await db.invalidateIssuedBeforeNow("user-1");

    jest.setSystemTime(new Date("2026-01-01T00:00:30Z"));
    const later = Math.floor(Date.now() / 1000);

    await db.invalidateIssuedBeforeNow("user-1");

    await expect(
      db.isRevoked(token({ sub: "user-1", iat: later - 1 })),
    ).resolves.toBe(true);
    await expect(
      db.isRevoked(token({ sub: "user-1", iat: later })),
    ).resolves.toBe(false);
    await expect(
      db.isRevoked(token({ sub: "user-1", iat: earlier })),
    ).resolves.toBe(true);
  });

  it("drops an expired issued-before watermark", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-01-01T00:00:00Z"));

    const db = new MemoryRevocationDatabase();
    const cutoff = Math.floor(Date.now() / 1000);

    await db.invalidateIssuedBeforeNow("user-1");

    jest.setSystemTime(
      new Date(
        (cutoff + ENCRYPTED_REFRESH_TOKEN_EXPIRATION_SECONDS + 1) * 1000,
      ),
    );

    await expect(
      db.isRevoked(token({ sub: "user-1", iat: cutoff - 1 })),
    ).resolves.toBe(false);
  });
});
