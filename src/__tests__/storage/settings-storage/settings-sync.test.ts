import {
  createAppDataFile,
  downloadAppDataFile,
  listAppDataFiles,
  updateAppDataFile,
} from "@/api/google-drive";
import {
  DRIVE_SETTINGS_WRITE_DEBOUNCE_MS,
  GoogleDriveSettingsStorage,
  MemorySettingsStorage,
} from "@/storage/settings-storage";
import {
  handleSettingsSyncMessage,
  onRemoteSettingsChange,
  parseSettingsSyncMessage,
  registerSettingsSyncTarget,
  resetSettingsSyncForTests,
} from "@/storage/settings-storage/settings-sync";

jest.mock("@/api/google-drive", () => ({
  createAppDataFile: jest.fn(),
  deleteAppDataFile: jest.fn(),
  downloadAppDataFile: jest.fn(),
  listAppDataFiles: jest.fn(),
  updateAppDataFile: jest.fn(),
}));

const mockedList = jest.mocked(listAppDataFiles);
const mockedDownload = jest.mocked(downloadAppDataFile);
const mockedCreate = jest.mocked(createAppDataFile);
const mockedUpdate = jest.mocked(updateAppDataFile);

const OLD = "2026-01-01T00:00:00.000Z";
const NEW = "2026-06-01T00:00:00.000Z";

describe("settings sync", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    resetSettingsSyncForTests();
    mockedList.mockResolvedValue([{ id: "file-meals", name: "meals.json" }]);
    mockedDownload.mockResolvedValue(
      JSON.stringify({
        data: { meals: ["drive"] },
        version: 1,
        updateTime: OLD,
      }),
    );
    mockedUpdate.mockResolvedValue(undefined as never);
  });

  afterEach(() => {
    jest.useRealTimers();
    resetSettingsSyncForTests();
  });

  it("rejects malformed messages", () => {
    expect(parseSettingsSyncMessage(null)).toBeNull();
    expect(
      parseSettingsSyncMessage({
        type: "set",
        backend: "drive",
        key: "../evil",
        stored: { data: 1, version: 1, updateTime: NEW },
      }),
    ).toBeNull();
    expect(
      parseSettingsSyncMessage({
        type: "file-id",
        backend: "drive",
        key: "meals",
        fileId: "a/b",
      }),
    ).toBeNull();
    expect(
      parseSettingsSyncMessage({ type: "set", backend: "other", key: "meals" }),
    ).toBeNull();
  });

  it("adopts a newer remote Drive write and drops the stale local persist", async () => {
    const drive = new GoogleDriveSettingsStorage();
    registerSettingsSyncTarget("drive", () => drive);
    const listener = jest.fn();
    onRemoteSettingsChange("meals", listener);

    await drive.get("meals");
    // Local write is pending (debounced) with an older timestamp.
    jest.setSystemTime(new Date(OLD));
    await drive.set("meals", { meals: ["stale"] });

    const remote = { data: { meals: ["remote"] }, version: 1, updateTime: NEW };
    handleSettingsSyncMessage({
      type: "set",
      backend: "drive",
      key: "meals",
      stored: remote,
    });

    await jest.advanceTimersByTimeAsync(DRIVE_SETTINGS_WRITE_DEBOUNCE_MS * 2);

    expect(mockedUpdate).not.toHaveBeenCalled();
    await expect(drive.get("meals")).resolves.toEqual(remote);
    expect(listener).toHaveBeenCalledWith(drive, remote);
  });

  it("ignores remote Drive writes older than the local value", async () => {
    const drive = new GoogleDriveSettingsStorage();
    registerSettingsSyncTarget("drive", () => drive);
    const listener = jest.fn();
    onRemoteSettingsChange("meals", listener);

    jest.setSystemTime(new Date(NEW));
    await drive.set("meals", { meals: ["local"] });

    handleSettingsSyncMessage({
      type: "set",
      backend: "drive",
      key: "meals",
      stored: { data: { meals: ["old"] }, version: 1, updateTime: OLD },
    });

    expect(listener).not.toHaveBeenCalled();
    await expect(drive.get("meals")).resolves.toMatchObject({
      data: { meals: ["local"] },
    });
  });

  it("uses a file id created by another tab instead of creating a duplicate", async () => {
    mockedList.mockResolvedValue([]);
    const drive = new GoogleDriveSettingsStorage();
    registerSettingsSyncTarget("drive", () => drive);

    await drive.get("goals");
    handleSettingsSyncMessage({
      type: "file-id",
      backend: "drive",
      key: "goals",
      fileId: "file-goals",
    });
    await drive.set("goals", { goals: [] });
    await drive.flush();

    expect(mockedCreate).not.toHaveBeenCalled();
    expect(mockedUpdate).toHaveBeenCalledWith("file-goals", expect.any(String));
  });

  it("applies remote Memory writes and answers snapshot requests", async () => {
    const memory = new MemorySettingsStorage();
    registerSettingsSyncTarget("memory", () => memory);

    handleSettingsSyncMessage({
      type: "set",
      backend: "memory",
      key: "settings",
      stored: { data: { settings: {} }, version: 1, updateTime: NEW },
    });
    await expect(memory.get("settings")).resolves.toMatchObject({
      updateTime: NEW,
    });
    expect(memory.getSnapshotEntries()).toEqual([
      {
        key: "settings",
        stored: { data: { settings: {} }, version: 1, updateTime: NEW },
      },
    ]);

    handleSettingsSyncMessage({
      type: "delete",
      backend: "memory",
      key: "settings",
    });
    await expect(memory.get("settings")).resolves.toBeNull();
  });
});
