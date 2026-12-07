import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "./api";

const credentials = { username: " listener ", email: " listener@example.test ", password: "synthetic-password" };
afterEach(() => vi.unstubAllGlobals());

describe("Registration API", () => {
  it("posts the registration payload and returns the created user", async () => {
    const data = { user: { id: "1", username: "listener" } };
    const fetchMock = vi.fn().mockResolvedValue({ status: 201, json: async () => data });
    vi.stubGlobal("fetch", fetchMock);
    expect(await register(credentials)).toEqual(data);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/register$/), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: "listener", email: "listener@example.test", password: "synthetic-password" }),
    });
  });
  it.each([[400, /Check your registration/], [409, /already in use/], [429, /Too many/], [500, /Registration failed/]])("maps HTTP %s to a safe error", async (status, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status }));
    await expect(register(credentials)).rejects.toMatchObject({ status, message: expect.stringMatching(message) });
  });
  it("rejects malformed success responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 201, json: async () => ({}) }));
    await expect(register(credentials)).rejects.toThrow("invalid response");
  });
  it("handles network failures safely", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("private detail")));
    await expect(register(credentials)).rejects.toThrow("Cannot reach the authentication server");
  });
});
