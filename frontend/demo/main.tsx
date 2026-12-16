import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider } from "../src/contexts/ThemeContext.tsx";
import { AuthContext } from "../src/auth/authContext";
import "../src/index.css";
import "../src/i18n";
import App from "../src/App.tsx";

// The demo page lives at /demo/index.html; the router wants to start at "/" (or ?path=/items).
const start = new URLSearchParams(location.search).get("path") || "/";
history.replaceState(null, "", start);

const auth = { isLoaded: true, isSignedIn: true, signIn: async () => {}, signOut: async () => {} };

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthContext.Provider value={auth}>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </AuthContext.Provider>
  </StrictMode>,
);
