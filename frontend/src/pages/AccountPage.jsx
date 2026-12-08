import { useCallback, useEffect, useState } from "react";
import PageHeader from "../components/PageHeader";
import {
  AccountRequestError,
  LoginRequestError,
  getCurrentUser,
  updateProfile,
} from "../services/api";
import "../styles/login.css";
import "../styles/account.css";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_USERNAME_LENGTH = 50;

/**
 * Sprint 6 Account Management: View Profile -> Update Information -> Logout.
 * The session token is passed in from App's in-memory state and is never
 * written to browser storage or rendered.
 */
function formatMemberSince(createdAt) {
  const date = new Date(createdAt);
  if (!createdAt || Number.isNaN(date.getTime())) return "Not available";
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function safeMessage(error, fallback) {
  return error instanceof AccountRequestError || error instanceof LoginRequestError
    ? error.message
    : fallback;
}

function validate({ username, email }) {
  const errors = {};
  const trimmedUsername = username.trim();
  const trimmedEmail = email.trim();

  if (!trimmedUsername) {
    errors.username = "Enter a username.";
  } else if (trimmedUsername.length > MAX_USERNAME_LENGTH) {
    errors.username = `Usernames can be at most ${MAX_USERNAME_LENGTH} characters.`;
  }

  if (!trimmedEmail) {
    errors.email = "Enter an email address.";
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = "Enter a valid email address.";
  }

  return errors;
}

function AccountPage({ token, onProfileUpdated, onLogout }) {
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState({ username: "", email: "" });
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const loadProfile = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const response = await getCurrentUser(token);
      if (!response?.user || typeof response.user !== "object") {
        throw new AccountRequestError("The server returned an invalid profile.");
      }
      setProfile(response.user);
    } catch (error) {
      setLoadError(safeMessage(error, "Your profile could not be loaded."));
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  function startEditing() {
    setForm({ username: profile.username ?? "", email: profile.email ?? "" });
    setErrors({});
    setNotice("");
    setIsEditing(true);
  }

  function cancelEditing() {
    setErrors({});
    setIsEditing(false);
  }

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: "", form: "" }));
  }

  async function handleSave(event) {
    event.preventDefault();
    if (isSaving) return;
    setNotice("");

    const nextErrors = validate(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    // Send only the fields that actually changed.
    const changes = {};
    const username = form.username.trim();
    const email = form.email.trim();
    if (username !== profile.username) changes.username = username;
    if (email !== (profile.email ?? "")) changes.email = email;

    if (Object.keys(changes).length === 0) {
      setIsEditing(false);
      setNotice("No changes to save.");
      return;
    }

    setIsSaving(true);
    try {
      const response = await updateProfile(token, changes);
      const updated = response?.user ?? { ...profile, ...changes };
      setProfile(updated);
      setIsEditing(false);
      setNotice("Profile updated.");
      onProfileUpdated?.(updated);
    } catch (error) {
      setErrors({ form: safeMessage(error, "Profile update failed. Please try again later.") });
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="page account-page" aria-labelledby="account-heading">
      <PageHeader
        title={<span id="account-heading">Your Account</span>}
        description="View and update your Soundwave profile."
      />

      <div className="login-panel account-panel">
        {isLoading && <p role="status">Loading your profile...</p>}

        {!isLoading && loadError && (
          <div>
            <p className="login-error" role="alert">{loadError}</p>
            <button type="button" className="account-secondary" onClick={loadProfile}>
              Try again
            </button>
          </div>
        )}

        {!isLoading && !loadError && profile && !isEditing && (
          <>
            <dl className="account-details">
              <div>
                <dt>Username</dt>
                <dd>{profile.username}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{profile.email || "Not available"}</dd>
              </div>
              <div>
                <dt>Member since</dt>
                <dd>{formatMemberSince(profile.createdAt)}</dd>
              </div>
            </dl>
            <button type="button" className="login-submit" onClick={startEditing}>
              Edit profile
            </button>
          </>
        )}

        {!isLoading && !loadError && profile && isEditing && (
          <form className="login-form" onSubmit={handleSave} noValidate aria-busy={isSaving}>
            <div className="login-field">
              <label htmlFor="account-username">Username</label>
              <input
                id="account-username"
                name="username"
                type="text"
                autoComplete="username"
                value={form.username}
                onChange={(event) => updateField("username", event.target.value)}
                aria-invalid={Boolean(errors.username)}
                aria-describedby={errors.username ? "account-username-error" : undefined}
                disabled={isSaving}
              />
              {errors.username && (
                <p className="login-error" id="account-username-error" role="alert">
                  {errors.username}
                </p>
              )}
            </div>

            <div className="login-field">
              <label htmlFor="account-email">Email</label>
              <input
                id="account-email"
                name="email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(event) => updateField("email", event.target.value)}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? "account-email-error" : undefined}
                disabled={isSaving}
              />
              {errors.email && (
                <p className="login-error" id="account-email-error" role="alert">
                  {errors.email}
                </p>
              )}
            </div>

            {errors.form && <p className="login-error" role="alert">{errors.form}</p>}

            <div className="account-actions">
              <button className="login-submit" type="submit" disabled={isSaving}>
                {isSaving ? "Saving..." : "Save changes"}
              </button>
              <button
                type="button"
                className="account-secondary"
                onClick={cancelEditing}
                disabled={isSaving}
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {notice && <p className="login-notice" role="status">{notice}</p>}
      </div>

      <div className="account-signout">
        <button type="button" className="account-secondary" onClick={onLogout}>
          Sign out
        </button>
      </div>
    </section>
  );
}

export default AccountPage;
