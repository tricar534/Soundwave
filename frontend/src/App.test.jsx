import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import * as api from "./services/api";
import { mockTracks } from "./test/apiMocks";

vi.mock("./services/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    login: vi.fn(),
    getCurrentUser: vi.fn(),
    getHealth: vi.fn(),
    getTracks: vi.fn(),
    searchTracks: vi.fn(),
    listPlaylists: vi.fn(),
    logoutSession: vi.fn(),
    updateProfile: vi.fn(),
  };
});

const TEST_TOKEN = "a".repeat(64);

beforeEach(() => {
  mockTracks.success();
  vi.mocked(api.listPlaylists).mockResolvedValue({ playlists: [] });
  vi.mocked(api.getHealth).mockResolvedValue({ status: "ok" });
  vi.mocked(api.login).mockReset();
  vi.mocked(api.getCurrentUser).mockReset();
  vi.mocked(api.getCurrentUser).mockResolvedValue({ user: { id: "u-123", username: "listener" } });
  vi.mocked(api.logoutSession).mockReset();
  vi.mocked(api.logoutSession).mockResolvedValue(undefined);
  vi.mocked(api.updateProfile).mockReset();

  vi.mocked(api.searchTracks).mockImplementation(async (query) => {
    const haystack = "real track";
    const tracks = haystack.includes(query.toLowerCase())
      ? [
          {
            id: "101",
            albumId: "1",
            title: "Real Track",
            trackNumber: 1,
            durationMs: 200000,
            isAvailable: true,
          },
        ]
      : [];

    return { tracks, count: tracks.length };
  });
});

describe("App search navigation", () => {
  it("preserves Home search input after visiting Search", () => {
    render(<App />);

    const homeInput = screen.getByRole("searchbox", {
      name: "Search music",
    });

    fireEvent.change(homeInput, {
      target: { value: "hello" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    fireEvent.click(screen.getByRole("button", { name: "Home" }));

    expect(
      screen.getByRole("searchbox", { name: "Search music" })
    ).toHaveValue("hello");
  });

  it("submits Home search and preserves Search input", async () => {
    render(<App />);

    const homeInput = screen.getByRole("searchbox", {
      name: "Search music",
    });

    fireEvent.change(homeInput, {
      target: { value: "Real" },
    });

    fireEvent.submit(homeInput.closest("form"));

    const searchInput = screen.getByPlaceholderText("Search Soundwave");
    expect(searchInput).toHaveValue("Real");

    expect(await screen.findByText("Real Track")).toBeInTheDocument();

    fireEvent.change(searchInput, {
      target: { value: "unknown" },
    });

    expect(
      await screen.findByText("No songs, artists, or playlists found.")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    expect(
      screen.getByPlaceholderText("Search Soundwave")
    ).toHaveValue("unknown");

    fireEvent.click(screen.getByRole("button", { name: "Home" }));

    const restoredHomeInput = screen.getByRole("searchbox", {
      name: "Search music",
    });

    fireEvent.change(restoredHomeInput, {
      target: { value: "Real" },
    });

    fireEvent.submit(restoredHomeInput.closest("form"));

    expect(
      screen.getByPlaceholderText("Search Soundwave")
    ).toHaveValue("Real");

    expect(await screen.findByText("Real Track")).toBeInTheDocument();
  });
});


describe("Sprint 4 Task 2 - App login API wiring", () => {
  it("submits the login page to the centralized auth API service", async () => {
    vi.mocked(api.login).mockResolvedValue({ token: TEST_TOKEN });
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    const main = screen.getByRole("main");

    fireEvent.change(within(main).getByRole("textbox", { name: "Email or username" }), {
      target: { value: "listener" },
    });
    fireEvent.change(within(main).getByLabelText("Password"), {
      target: { value: "synthetic-only" },
    });
    fireEvent.click(within(main).getByRole("button", { name: "Sign in" }));

    expect(api.login).toHaveBeenCalledWith({ identifier: "listener", password: "synthetic-only" });
    expect(await screen.findByText("Signed in as listener")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
  });
});


describe("Sprint 4 Task 3 - authentication state and UI logout", () => {
  function submitLogin() {
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    const main = screen.getByRole("main");
    fireEvent.change(within(main).getByRole("textbox", { name: "Email or username" }), {
      target: { value: "listener" },
    });
    fireEvent.change(within(main).getByLabelText("Password"), {
      target: { value: "synthetic-only" },
    });
    fireEvent.click(within(main).getByRole("button", { name: "Sign in" }));
  }

  it("starts signed out and signs in only after the API returns a valid user", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue({ user: { id: "u-123", name: "Alice" } });
    vi.mocked(api.login).mockResolvedValue({ token: TEST_TOKEN });
    render(<App />);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();

    submitLogin();
    expect(await screen.findByText("Signed in as Alice")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign out" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign in" })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("private-token");
    expect(screen.getByRole("searchbox", { name: "Search music" })).toBeInTheDocument();
  });

  it("retains the signed-in label during ordinary page navigation", async () => {
    vi.mocked(api.login).mockResolvedValue({ token: TEST_TOKEN });
    render(<App />);
    submitLogin();
    expect(await screen.findByText("Signed in as listener")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    expect(screen.getByText("Signed in as listener")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(screen.getByText("Signed in as listener")).toBeInTheDocument();
  });

  it("signs out locally and returns to the login page", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue({ user: { id: "u-123", name: "Alice" } });
    vi.mocked(api.login).mockResolvedValue({ token: TEST_TOKEN });
    render(<App />);
    submitLogin();
    expect(await screen.findByText("Signed in as Alice")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(screen.queryByText("Signed in as Alice")).not.toBeInTheDocument();
    expect(within(screen.getByRole("complementary")).getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });

  it("does not mark malformed successful responses as authenticated", async () => {
    vi.mocked(api.login).mockResolvedValue({ token: "not-a-user" });
    render(<App />);
    submitLogin();
    expect(await screen.findByRole("alert")).toHaveTextContent("invalid session");
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
  });

  it("remains signed out on API failure", async () => {
    vi.mocked(api.login).mockRejectedValue(new Error("backend details should not leak"));
    render(<App />);
    submitLogin();
    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in unavailable");
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
  });

  it("does not persist frontend authentication state across an App remount", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue({ user: { id: "u-123", name: "Alice" } });
    vi.mocked(api.login).mockResolvedValue({ token: TEST_TOKEN });
    const view = render(<App />);
    submitLogin();
    expect(await screen.findByText("Signed in as Alice")).toBeInTheDocument();
    view.unmount();
    render(<App />);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
  });
});


describe("Sprint 4 Task 4 - protected navigation and authentication errors", () => {
  function openLibraryAsGuest() {
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
  }

  function submitLogin() {
    const main = screen.getByRole("main");
    fireEvent.change(within(main).getByRole("textbox", { name: "Email or username" }), {
      target: { value: "listener" },
    });
    fireEvent.change(within(main).getByLabelText("Password"), {
      target: { value: "synthetic-only" },
    });
    fireEvent.click(within(main).getByRole("button", { name: "Sign in" }));
  }

  it("redirects a signed-out visitor away from Library and explains why", () => {
    render(<App />);
    openLibraryAsGuest();

    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Sign in to access your Library.");
    expect(screen.queryByRole("heading", { name: "Your Library" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
  });

  it("returns to Library after successful login from the protected destination", async () => {
    vi.mocked(api.login).mockResolvedValue({ token: TEST_TOKEN });
    render(<App />);
    openLibraryAsGuest();
    submitLogin();

    expect(await screen.findByRole("heading", { name: "Your Library" })).toBeInTheDocument();
    expect(screen.getByText("Signed in as listener")).toBeInTheDocument();
    expect(screen.queryByText("Sign in to access your Library.")).not.toBeInTheDocument();
  });

  it("keeps Library inaccessible and displays a safe message on invalid credentials", async () => {
    vi.mocked(api.login).mockRejectedValue(new api.LoginRequestError("Incorrect email/username or password.", 401));
    render(<App />);
    openLibraryAsGuest();
    submitLogin();

    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect email/username or password.");
    expect(screen.getByRole("status")).toHaveTextContent("Sign in to access your Library.");
    expect(screen.queryByRole("heading", { name: "Your Library" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
  });

  it("does not leak backend details when authentication fails", async () => {
    vi.mocked(api.login).mockRejectedValue(new Error("secret backend stack trace"));
    render(<App />);
    openLibraryAsGuest();
    submitLogin();

    expect(await screen.findByRole("alert")).toHaveTextContent("Sign-in unavailable. Please try again.");
    expect(document.body.textContent).not.toContain("secret backend stack trace");
    expect(screen.queryByRole("heading", { name: "Your Library" })).not.toBeInTheDocument();
  });

  it("cancels the Library redirect when the guest navigates to public pages", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue({ user: { id: "u-123", name: "Alice" } });
    vi.mocked(api.login).mockResolvedValue({ token: TEST_TOKEN });
    render(<App />);
    openLibraryAsGuest();
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(screen.getByPlaceholderText("Search Soundwave")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(screen.getByRole("searchbox", { name: "Search music" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.queryByText("Sign in to access your Library.")).not.toBeInTheDocument();
    submitLogin();
    expect(await screen.findByText("Signed in as Alice")).toBeInTheDocument();
    expect(screen.getByRole("searchbox", { name: "Search music" })).toBeInTheDocument();
  });

  it("blocks Library access again after local logout", async () => {
    vi.mocked(api.login).mockResolvedValue({ token: TEST_TOKEN });
    render(<App />);
    openLibraryAsGuest();
    submitLogin();
    expect(await screen.findByRole("heading", { name: "Your Library" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(screen.queryByRole("heading", { name: "Your Library" })).not.toBeInTheDocument();
    openLibraryAsGuest();
    expect(screen.getByRole("status")).toHaveTextContent("Sign in to access your Library.");
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
  });
});

describe("Sprint 4 - authentication workflow regression coverage", () => {
  function requestLibraryAndSubmit(password = "synthetic-first") {
    fireEvent.click(screen.getByRole("button", { name: "Library" }));
    const main = screen.getByRole("main");
    fireEvent.change(within(main).getByRole("textbox", { name: "Email or username" }), {
      target: { value: "listener" },
    });
    fireEvent.change(within(main).getByLabelText("Password"), {
      target: { value: password },
    });
    fireEvent.click(within(main).getByRole("button", { name: "Sign in" }));
    return main;
  }

  it("keeps Library protected after invalid credentials, then opens it after a corrected retry", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue({ user: { id: "u-123", name: "Alice" } });
    vi.mocked(api.login)
      .mockRejectedValueOnce(new api.LoginRequestError("Incorrect email/username or password.", 401))
      .mockResolvedValueOnce({ token: TEST_TOKEN });
    render(<App />);
    const main = requestLibraryAndSubmit();

    expect(await within(main).findByRole("alert")).toHaveTextContent("Incorrect email/username or password.");
    expect(within(main).getByRole("status")).toHaveTextContent("Sign in to access your Library.");
    expect(screen.queryByRole("heading", { name: "Your Library" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();

    fireEvent.change(within(main).getByLabelText("Password"), {
      target: { value: "synthetic-second" },
    });
    fireEvent.click(within(main).getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Your Library" })).toBeInTheDocument();
    expect(screen.getByText("Signed in as Alice")).toBeInTheDocument();
    expect(api.login).toHaveBeenCalledTimes(2);
    expect(api.login).toHaveBeenNthCalledWith(2, { identifier: "listener", password: "synthetic-second" });
  });

  it("never opens protected content while the login request is still pending", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue({ user: { id: "u-456", username: "late-listener" } });
    let resolveLogin;
    vi.mocked(api.login).mockImplementation(() => new Promise((resolve) => {
      resolveLogin = resolve;
    }));
    render(<App />);
    const main = requestLibraryAndSubmit();

    expect(within(main).getByRole("button", { name: "Signing in..." })).toBeDisabled();
    expect(screen.queryByRole("heading", { name: "Your Library" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();

    await act(async () => {
      resolveLogin({ token: TEST_TOKEN });
    });
    expect(screen.getByRole("heading", { name: "Your Library" })).toBeInTheDocument();
    expect(screen.getByText("Signed in as late-listener")).toBeInTheDocument();
  });

  it("rejects a success-shaped API payload without a user and keeps public pages usable", async () => {
    vi.mocked(api.login).mockResolvedValue({ ok: true, token: "synthetic-token" });
    render(<App />);
    requestLibraryAndSubmit();

    expect(await screen.findByRole("alert")).toHaveTextContent("invalid session");
    expect(screen.queryByRole("heading", { name: "Your Library" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain("synthetic-token");

    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    expect(screen.getByPlaceholderText("Search Soundwave")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Home" }));
    expect(screen.getByRole("searchbox", { name: "Search music" })).toBeInTheDocument();
  });
});

describe("Sprint 6 Account Management - profile, update and logout", () => {
  function submitLoginOnPage() {
    const main = screen.getByRole("main");
    fireEvent.change(within(main).getByRole("textbox", { name: "Email or username" }), {
      target: { value: "listener" },
    });
    fireEvent.change(within(main).getByLabelText("Password"), {
      target: { value: "synthetic-only" },
    });
    fireEvent.click(within(main).getByRole("button", { name: "Sign in" }));
  }

  async function signIn() {
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    submitLoginOnPage();
    await screen.findByText("Signed in as listener");
  }

  beforeEach(() => {
    vi.mocked(api.login).mockResolvedValue({ token: TEST_TOKEN });
    vi.mocked(api.getCurrentUser).mockResolvedValue({
      user: { id: "u-123", username: "listener", email: "listener@example.com", createdAt: "2026-11-01T00:00:00Z" },
    });
  });

  it("hides the profile link from signed-out visitors", () => {
    render(<App />);
    expect(screen.queryByRole("button", { name: "Your profile" })).not.toBeInTheDocument();
  });

  it("opens the Account page from the sidebar and shows the profile", async () => {
    render(<App />);
    await signIn();

    fireEvent.click(screen.getByRole("button", { name: "Your profile" }));

    expect(screen.getByRole("heading", { name: "Your Account" })).toBeInTheDocument();
    expect(await screen.findByText("listener@example.com")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Your profile" })).toHaveAttribute("aria-current", "page");
  });

  it("updates the sidebar name after the username changes", async () => {
    vi.mocked(api.updateProfile).mockResolvedValue({
      user: { id: "u-123", username: "renamed", email: "listener@example.com" },
    });
    render(<App />);
    await signIn();
    fireEvent.click(screen.getByRole("button", { name: "Your profile" }));

    fireEvent.click(await screen.findByRole("button", { name: "Edit profile" }));
    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "renamed" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText("Signed in as renamed")).toBeInTheDocument();
    expect(api.updateProfile).toHaveBeenCalledWith(TEST_TOKEN, { username: "renamed" });
  });

  it("revokes the session on the server when signing out", async () => {
    render(<App />);
    await signIn();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(api.logoutSession).toHaveBeenCalledWith(TEST_TOKEN);
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });

  it("signs out from the Account page and blocks the page afterwards", async () => {
    render(<App />);
    await signIn();
    fireEvent.click(screen.getByRole("button", { name: "Your profile" }));
    await screen.findByText("listener@example.com");

    fireEvent.click(within(screen.getByRole("main")).getByRole("button", { name: "Sign out" }));

    expect(api.logoutSession).toHaveBeenCalledWith(TEST_TOKEN);
    expect(screen.getByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Your Account" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Your profile" })).not.toBeInTheDocument();
  });

  it("still signs out locally if the server cannot be reached", async () => {
    vi.mocked(api.logoutSession).mockRejectedValue(new Error("network down"));
    render(<App />);
    await signIn();

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument();
    await act(async () => {});
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("does not store the session token in browser storage", async () => {
    render(<App />);
    await signIn();

    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage });
    expect(stored).not.toContain(TEST_TOKEN);
  });
});
