/**
 * @jest-environment node
 */
import { getCloudflareContext } from "@opennextjs/cloudflare";

import {
  getRevocationDatabase,
  MemoryRevocationDatabase,
  resetRevocationDatabase,
} from "@/server/auth/revocation-database";
jest.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: jest.fn(),
}));

const getCloudflareContextMock = getCloudflareContext as unknown as jest.Mock;

describe("getRevocationDatabase", () => {
  const originalBackend = process.env.SESSION_REVOCATION_DATABASE;

  afterEach(() => {
    process.env.SESSION_REVOCATION_DATABASE = originalBackend;
    resetRevocationDatabase();
    getCloudflareContextMock.mockReset();
  });

  it("uses the memory store by default", async () => {
    delete process.env.SESSION_REVOCATION_DATABASE;

    await expect(getRevocationDatabase()).resolves.toBeInstanceOf(
      MemoryRevocationDatabase,
    );
    expect(getCloudflareContextMock).not.toHaveBeenCalled();
  });
});
