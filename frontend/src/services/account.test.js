import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountRequestError, logoutSession, updateProfile } from "./api";

const TOKEN = "b".repeat(64);

describe("Sprint 6 Account Management - account API", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("updateProfile", () => {
    it("sends only the changed fields to PATCH /api/session/me with the bearer token", async () => {
      const body = { user: { id: "7", username: "newname", email: "a@example.com" } };
      fetchMock.mockResolvedValue({ ok: true, json: async () => body });

      await expect(updateProfile(TOKEN, { username: "newname" })).resolves.toEqual(body);

      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe("http://localhost:4000/api/session/me");
      expect(options.method).toBe("PATCH");
      expect(options.headers.Authorization).toBe(`Bearer ${TOKEN}`);
      expect(JSON.parse(options.body)).toEqual({ username: "newname" });
    });

    it("refuses to call the API without a valid session token", async () => {
      await expect(updateProfile(null, { username: "x" })).rejects.toBeInstanceOf(AccountRequestError);
      await expect(updateProfile("not-a-token", { username: "x" })).rejects.toThrow("session has expired");
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      [400, "Check your profile information"],
      [401, "session has expired"],
      [404, "no longer exists"],
      [409, "already in use"],
      [500, "Profile update failed"],
    ])("maps HTTP %i to a safe message", async (status, message) => {
      fetchMock.mockResolvedValue({ ok: false, status, json: async () => ({ error: "db detail" }) });

      const error = await updateProfile(TOKEN, { email: "a@example.com" }).catch((caught) => caught);
      expect(error).toBeInstanceOf(AccountRequestError);
      expect(error.status).toBe(status);
      expect(error.message).toContain(message);
      expect(error.message).not.toContain("db detail");
    });

    it("hides raw network errors", async () => {
      fetchMock.mockRejectedValue(new Error("ECONNREFUSED 10.0.0.5:4000"));

      const error = await updateProfile(TOKEN, { username: "x" }).catch((caught) => caught);
      expect(error.message).toBe("Cannot reach the server. Please try again.");
    });
  });

  describe("logoutSession", () => {
    it("revokes the session with POST /api/session/logout", async () => {
      fetchMock.mockResolvedValue({ ok: true, status: 204 });

      await expect(logoutSession(TOKEN)).resolves.toBeUndefined();

      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe("http://localhost:4000/api/session/logout");
      expect(options.method).toBe("POST");
      expect(options.headers.Authorization).toBe(`Bearer ${TOKEN}`);
    });

    it("treats an already-expired session (401) as signed out", async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 401 });

      await expect(logoutSession(TOKEN)).resolves.toBeUndefined();
    });

    it("reports a server failure", async () => {
      fetchMock.mockResolvedValue({ ok: false, status: 500 });

      await expect(logoutSession(TOKEN)).rejects.toBeInstanceOf(AccountRequestError);
    });
  });
});
