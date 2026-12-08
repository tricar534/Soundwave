import { useState } from "react";
import Sidebar from "./components/Sidebar";
import PlaybackBar from "./components/PlaybackBar";
import HomePage from "./pages/HomePage";
import SearchPage from "./pages/SearchPage";
import LibraryPage from "./pages/LibraryPage";
import AccountPage from "./pages/AccountPage";
import { login, register, getCurrentUser, logoutSession, LoginRequestError } from "./services/api";
import { extractAuthenticatedUser } from "./auth/authUser";
import LoginPage from "./pages/LoginPage";
import RegistrationPage from "./pages/RegistrationPage";
import "./styles/app.css";

// Pages that require a signed-in user, and the message shown on the Sign in
// page when a guest tries to open one.
const PROTECTED_PAGES = {
  library: "Sign in to access your Library.",
  account: "Sign in to view your account.",
};

function App() {
  const [currentPage, setCurrentPage] = useState("home");
  const [registrationMessage, setRegistrationMessage] = useState("");
  const [currentTrack, setCurrentTrack] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [homeQuery, setHomeQuery] = useState("");
  const [authenticatedUser, setAuthenticatedUser] = useState(null);
  // Sprint 6 Account Management: the session token is kept in memory only
  // (never localStorage/sessionStorage) so protected API calls such as
  // PATCH /api/session/me and POST /api/session/logout can authenticate.
  // It is lost on reload, matching the existing "no persisted auth" rule.
  const [sessionToken, setSessionToken] = useState(null);
  // Library and Account are protected views. Home and Search remain public,
  // and no React Router is used in this app.
  const [intendedPage, setIntendedPage] = useState(null);

  function handleNavigate(page) {
    setRegistrationMessage("");
    if (PROTECTED_PAGES[page] && !authenticatedUser) {
      setIntendedPage(page);
      setCurrentPage("login");
      return;
    }

    setIntendedPage(null);
    setCurrentPage(page);
  }

  async function handleRegister(credentials) {
    const response = await register(credentials);
    setRegistrationMessage("Account created successfully. You can now sign in.");
    setCurrentPage((page) => page === "registration" ? "login" : page);
    return response;
  }

  function openRegistration() {
    setRegistrationMessage("");
    setCurrentPage("registration");
  }

  async function handleLogin(credentials) {
    const response = await login(credentials);
    if (typeof response?.token !== "string" || !/^[0-9a-f]{64}$/.test(response.token)) {
      throw new LoginRequestError("The authentication server returned an invalid session.");
    }
    const sessionResponse = await getCurrentUser(response.token);
    const user = extractAuthenticatedUser(sessionResponse);
    setSessionToken(response.token);
    setAuthenticatedUser(user);
    setCurrentPage(PROTECTED_PAGES[intendedPage] ? intendedPage : "home");
    setIntendedPage(null);
    return response;
  }

  function handleLogout() {
    const token = sessionToken;
    // Sign out locally right away so the UI never waits on the network.
    setSessionToken(null);
    setAuthenticatedUser(null);
    setIntendedPage(null);
    setCurrentPage("login");

    // Then revoke the session on the server (POST /api/session/logout) so the
    // token cannot be reused. A failure here must not keep the user signed in.
    if (token) {
      logoutSession(token).catch(() => {});
    }
  }

  function handleProfileUpdated(user) {
    // Keep the sidebar's "Signed in as" label in sync with a new username.
    if (typeof user?.username === "string" && user.username.trim()) {
      setAuthenticatedUser((current) =>
        current ? { ...current, displayName: user.username.trim() } : current
      );
    }
  }

  function handleHomeSearch(query) {
    setSearchQuery(query);
    setCurrentPage("search");
  }

  function renderPage() {
    switch (currentPage) {
      case "search":
        return (<SearchPage
          onSelectTrack={setCurrentTrack}
          token={sessionToken}
          initialQuery={searchQuery}
          onQueryChange={setSearchQuery}
        />);

      case "library":
        return authenticatedUser ? <LibraryPage token={sessionToken} /> : (
          <LoginPage onLogin={handleLogin} accessMessage="Sign in to access your Library." />
        );

      case "account":
        return authenticatedUser ? (
          <AccountPage
            token={sessionToken}
            onProfileUpdated={handleProfileUpdated}
            onLogout={handleLogout}
          />
        ) : (
          <LoginPage onLogin={handleLogin} accessMessage={PROTECTED_PAGES.account} />
        );

      case "registration":
        return <RegistrationPage onRegister={handleRegister} onSignIn={() => setCurrentPage("login")} />;

      case "login":
        return <LoginPage
          onLogin={handleLogin}
          onCreateAccount={openRegistration}
          registrationMessage={registrationMessage}
          accessMessage={!registrationMessage ? PROTECTED_PAGES[intendedPage] ?? "" : ""}
        />;

      case "home":
      default:
        return (
          <HomePage
            onSelectTrack={setCurrentTrack}
            onOpenSearch={handleHomeSearch}
            homeQuery={homeQuery}
            onHomeQueryChange={setHomeQuery}
          />
        );
    }
  }

  return (
    <div className="app">
      <Sidebar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        authenticatedUser={authenticatedUser}
        onLogout={handleLogout}
      />

      <main className="main-content">
        {renderPage()}
      </main>

      <PlaybackBar currentTrack={currentTrack} />
    </div>
  );
}

export default App;
