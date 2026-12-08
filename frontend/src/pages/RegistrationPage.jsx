import { useRef, useState } from "react";
import PageHeader from "../components/PageHeader";
import { RegistrationRequestError } from "../services/api";
import "../styles/login.css";
import "../styles/registration.css";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const fields = [
  { name: "username", label: "Username", autoComplete: "username", maxLength: 50 },
  { name: "email", label: "Email", type: "email", autoComplete: "email", maxLength: 255 },
  { name: "password", label: "Password", secret: true, autoComplete: "new-password", maxLength: 128 },
  { name: "confirmPassword", label: "Confirm password", secret: true, autoComplete: "new-password", maxLength: 128 },
];

function Eye({ visible }) {
  return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
    {visible && <path d="m3 3 18 18" />}
  </svg>;
}

function RegistrationPage({ onRegister, onSignIn }) {
  const [values, setValues] = useState({ username: "", email: "", password: "", confirmPassword: "" });
  const [visible, setVisible] = useState({});
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const pending = useRef(false);

  function updateField(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "", form: "", ...(name === "password" ? { confirmPassword: "" } : {}) }));
    setNotice("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending.current) return;
    setNotice("");
    const { password, confirmPassword } = values;
    const username = values.username.trim();
    const email = values.email.trim();
    const nextErrors = {};
    if (!username) nextErrors.username = "Enter a username.";
    else if (username.length > 50) nextErrors.username = "Use no more than 50 characters.";
    if (!email) nextErrors.email = "Enter your email.";
    else if (email.length > 255 || !EMAIL_PATTERN.test(email)) nextErrors.email = "Enter a valid email address.";
    if (password.length < 8 || password.length > 128) nextErrors.password = "Use 8–128 characters for your password.";
    if (!confirmPassword) nextErrors.confirmPassword = "Confirm your password.";
    else if (password !== confirmPassword) nextErrors.confirmPassword = "Passwords do not match.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    if (!onRegister) {
      setErrors({ form: "Registration is not available. Please try again later." });
      return;
    }
    pending.current = true;
    setIsSubmitting(true);
    try {
      await onRegister({ username, email, password });
      setNotice("Account created successfully. You can now sign in.");
    } catch (error) {
      setErrors({ form: error instanceof RegistrationRequestError ? error.message : "Registration unavailable. Please try again." });
    } finally {
      setValues((current) => ({ ...current, password: "", confirmPassword: "" }));
      setVisible({});
      pending.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <section className="page login-page registration-page" aria-labelledby="registration-heading">
      <PageHeader title={<span id="registration-heading">Create an account</span>} description="Create your Soundwave account to get started." />
      <div className="login-panel">
        <form className="login-form" onSubmit={handleSubmit} noValidate aria-busy={isSubmitting}>
          {fields.map(({ name, label, type, secret, autoComplete, maxLength }) => {
            const id = `registration-${name}`;
            return <div className="login-field" key={name}>
              <label htmlFor={id}>{label}</label>
              <div className={secret ? "registration-password" : undefined}>
                <input id={id} name={name} type={secret ? (visible[name] ? "text" : "password") : type || "text"}
                  autoComplete={autoComplete} maxLength={maxLength} value={values[name]}
                  onChange={(event) => updateField(name, event.target.value)} required disabled={isSubmitting}
                  aria-invalid={Boolean(errors[name])}
                  aria-describedby={[name === "password" ? "registration-password-hint" : "", errors[name] ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined} />
                {secret && <button className="registration-eye" type="button" disabled={isSubmitting}
                  aria-label={`${visible[name] ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-controls={id}
                  onClick={() => setVisible((current) => ({ ...current, [name]: !current[name] }))}>
                  <Eye visible={visible[name]} />
                </button>}
              </div>
              {name === "password" && <p className="registration-hint" id="registration-password-hint">Use 8–128 characters.</p>}
              {errors[name] && <p className="login-error" id={`${id}-error`} role="alert">{errors[name]}</p>}
            </div>;
          })}
          {errors.form && <p className="login-error" role="alert">{errors.form}</p>}
          <button className="login-submit" type="submit" disabled={isSubmitting || Boolean(notice)}>{isSubmitting ? "Creating account..." : "Create account"}</button>
        </form>
        {notice && <p className="login-notice" role="status">{notice}</p>}
        {onSignIn && <p className="login-notice auth-navigation">Already have an account? <button type="button" className="auth-link" onClick={onSignIn} disabled={isSubmitting}>Sign in</button></p>}
      </div>
    </section>
  );
}

export default RegistrationPage;
