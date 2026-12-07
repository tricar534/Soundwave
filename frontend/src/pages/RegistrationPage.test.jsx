import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import RegistrationPage from "./RegistrationPage";
import { RegistrationRequestError } from "../services/api";

function fillForm(confirm = "synthetic-password") {
  for (const [label, value] of Object.entries({ Username: " listener ", Email: "listener@example.test", Password: "synthetic-password", "Confirm password": confirm })) {
    fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
  }
}
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Create account" }));

describe("RegistrationPage", () => {
  it("requires all four fields", () => {
    const onRegister = vi.fn();
    render(<RegistrationPage onRegister={onRegister} />);
    submit();
    expect(screen.getAllByRole("alert")).toHaveLength(4);
    expect(onRegister).not.toHaveBeenCalled();
  });
  it("rejects mismatched passwords", () => {
    const onRegister = vi.fn();
    render(<RegistrationPage onRegister={onRegister} />);
    fillForm("different"); submit();
    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(onRegister).not.toHaveBeenCalled();
  });
  it("rejects invalid email and short passwords", () => {
    const onRegister = vi.fn();
    render(<RegistrationPage onRegister={onRegister} />);
    fillForm();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "invalid" } });
    fireEvent.change(screen.getByLabelText("Password", { exact: true }), { target: { value: "short" } });
    submit();
    expect(screen.getByText("Enter a valid email address.")).toBeInTheDocument();
    expect(screen.getByLabelText("Password", { exact: true })).toHaveAttribute("aria-invalid", "true");
    expect(onRegister).not.toHaveBeenCalled();
  });
  it("toggles each password independently", () => {
    render(<RegistrationPage />);
    const password = screen.getByLabelText("Password", { exact: true });
    const confirm = screen.getByLabelText("Confirm password", { exact: true });
    expect(password).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password", exact: true }));
    expect(password).toHaveAttribute("type", "text");
    expect(confirm).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show confirm password" }));
    expect(confirm).toHaveAttribute("type", "text");
    fireEvent.click(screen.getByRole("button", { name: "Hide password", exact: true }));
    expect(password).toHaveAttribute("type", "password");
  });
  it("submits only backend fields and prevents duplicate submission", async () => {
    let resolve;
    const onRegister = vi.fn(() => new Promise((done) => { resolve = done; }));
    const { container } = render(<RegistrationPage onRegister={onRegister} />);
    fillForm(); submit();
    expect(screen.getByRole("button", { name: "Creating account..." })).toBeDisabled();
    fireEvent.submit(container.querySelector("form"));
    expect(onRegister).toHaveBeenCalledTimes(1);
    expect(onRegister).toHaveBeenCalledWith({ username: "listener", email: "listener@example.test", password: "synthetic-password" });
    resolve({ user: { id: "1", username: "listener" } });
    expect(await screen.findByRole("status")).toHaveTextContent("Account created successfully");
    expect(screen.getByLabelText("Password", { exact: true })).toHaveValue("");
  });
  it("displays safe conflict errors and permits retry", async () => {
    const onRegister = vi.fn().mockRejectedValueOnce(new RegistrationRequestError("Username or email already in use.", 409)).mockResolvedValueOnce({});
    render(<RegistrationPage onRegister={onRegister} />);
    fillForm(); submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Username or email already in use.");
    expect(screen.getByLabelText("Confirm password", { exact: true })).toHaveValue("");
    fillForm(); submit();
    expect(await screen.findByRole("status")).toHaveTextContent("Account created successfully");
  });
  it("hides unexpected internal errors", async () => {
    render(<RegistrationPage onRegister={vi.fn().mockRejectedValue(new Error("private detail"))} />);
    fillForm(); submit();
    expect(await screen.findByRole("alert")).toHaveTextContent("Registration unavailable");
    expect(screen.queryByText("private detail")).not.toBeInTheDocument();
  });
  it("allows returning to sign in", () => {
    const onSignIn = vi.fn();
    render(<RegistrationPage onSignIn={onSignIn} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onSignIn).toHaveBeenCalledOnce();
  });
});
