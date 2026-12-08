import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AccountPage from "./AccountPage";
import * as api from "../services/api";

vi.mock("../services/api", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getCurrentUser: vi.fn(),
    updateProfile: vi.fn(),
  };
});

const TOKEN = "c".repeat(64);
const PROFILE = {
  id: "7",
  username: "listener",
  email: "listener@example.com",
  createdAt: "2026-11-01T18:30:00.000Z",
};

function renderPage(props = {}) {
  return render(
    <AccountPage token={TOKEN} onProfileUpdated={vi.fn()} onLogout={vi.fn()} {...props} />
  );
}

async function openEditForm() {
  fireEvent.click(await screen.findByRole("button", { name: "Edit profile" }));
}

beforeEach(() => {
  vi.mocked(api.getCurrentUser).mockReset();
  vi.mocked(api.updateProfile).mockReset();
  vi.mocked(api.getCurrentUser).mockResolvedValue({ user: PROFILE });
});

describe("AccountPage - View Profile", () => {
  it("loads the profile with the session token and shows username, email and member-since", async () => {
    renderPage();

    expect(screen.getByRole("status")).toHaveTextContent("Loading your profile");
    expect(await screen.findByText("listener")).toBeInTheDocument();
    expect(screen.getByText("listener@example.com")).toBeInTheDocument();
    expect(screen.getByText("November 1, 2026")).toBeInTheDocument();
    expect(api.getCurrentUser).toHaveBeenCalledWith(TOKEN);
  });

  it("never renders the session token", async () => {
    renderPage();
    await screen.findByText("listener");

    expect(document.body.textContent).not.toContain(TOKEN);
  });

  it("shows a safe error and lets the user retry when loading fails", async () => {
    vi.mocked(api.getCurrentUser)
      .mockRejectedValueOnce(new Error("pg: relation users does not exist"))
      .mockResolvedValueOnce({ user: PROFILE });
    renderPage();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Your profile could not be loaded.");
    expect(alert).not.toHaveTextContent("pg:");

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("listener")).toBeInTheDocument();
  });

  it("handles a profile without email or created date", async () => {
    vi.mocked(api.getCurrentUser).mockResolvedValue({ user: { id: "7", username: "listener" } });
    renderPage();

    expect(await screen.findByText("listener")).toBeInTheDocument();
    expect(screen.getAllByText("Not available")).toHaveLength(2);
  });
});

describe("AccountPage - Update Information", () => {
  it("prefills the form and saves only the fields that changed", async () => {
    const onProfileUpdated = vi.fn();
    const updated = { ...PROFILE, username: "new-name" };
    vi.mocked(api.updateProfile).mockResolvedValue({ user: updated });
    renderPage({ onProfileUpdated });

    await openEditForm();
    const username = screen.getByLabelText("Username");
    expect(username).toHaveValue("listener");
    expect(screen.getByLabelText("Email")).toHaveValue("listener@example.com");

    fireEvent.change(username, { target: { value: "  new-name  " } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Profile updated.");
    expect(api.updateProfile).toHaveBeenCalledWith(TOKEN, { username: "new-name" });
    expect(screen.getByText("new-name")).toBeInTheDocument();
    expect(onProfileUpdated).toHaveBeenCalledWith(updated);
  });

  it("validates fields before calling the API", async () => {
    renderPage();
    await openEditForm();

    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "   " } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByText("Enter a username.")).toBeInTheDocument();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toHaveAttribute("aria-invalid", "true");
    expect(api.updateProfile).not.toHaveBeenCalled();
  });

  it("rejects usernames over 50 characters", async () => {
    renderPage();
    await openEditForm();

    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "a".repeat(51) } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByText(/at most 50 characters/)).toBeInTheDocument();
    expect(api.updateProfile).not.toHaveBeenCalled();
  });

  it("does not call the API when nothing changed", async () => {
    renderPage();
    await openEditForm();

    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("status")).toHaveTextContent("No changes to save.");
    expect(api.updateProfile).not.toHaveBeenCalled();
  });

  it("keeps the form open and shows the server's safe message on conflict", async () => {
    vi.mocked(api.updateProfile).mockRejectedValue(
      new api.AccountRequestError("That username or email is already in use.", 409)
    );
    renderPage();
    await openEditForm();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "taken@example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("already in use");
    expect(screen.getByLabelText("Email")).toHaveValue("taken@example.com");
  });

  it("hides unexpected error details", async () => {
    vi.mocked(api.updateProfile).mockRejectedValue(new Error("stack trace at db.ts:42"));
    renderPage();
    await openEditForm();

    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "other" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Profile update failed");
    expect(alert).not.toHaveTextContent("db.ts");
  });

  it("disables the form while saving", async () => {
    let resolveSave;
    vi.mocked(api.updateProfile).mockReturnValue(new Promise((resolve) => { resolveSave = resolve; }));
    renderPage();
    await openEditForm();

    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "slow" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    expect(screen.getByLabelText("Username")).toBeDisabled();

    resolveSave({ user: { ...PROFILE, username: "slow" } });
    await waitFor(() => expect(screen.getByText("slow")).toBeInTheDocument());
  });

  it("cancel discards edits", async () => {
    renderPage();
    await openEditForm();

    fireEvent.change(screen.getByLabelText("Username"), { target: { value: "discarded" } });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByText("listener")).toBeInTheDocument();
    expect(screen.queryByText("discarded")).not.toBeInTheDocument();
  });
});

describe("AccountPage - Logout", () => {
  it("calls onLogout from the Sign out button", async () => {
    const onLogout = vi.fn();
    renderPage({ onLogout });
    await screen.findByText("listener");

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
