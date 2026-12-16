import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/authContext";
import { doSignInWithEmailAndPassword, doSignOut } from "../../firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { db, firebaseConfigured } from "../../firebase/firebase";
import styles from "./LoginPage.module.css";

const AdminLogin = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [attempts, setAttempts] = useState(0);
  const isLocked = attempts >= 5;
  const { userLoggedIn, userRole } = useAuth();

  const navigate = useNavigate();

  useEffect(() => {
    if (userLoggedIn && userRole) {
      navigate("/home");
    }
  }, [userLoggedIn, userRole, navigate]);

  useEffect(() => {
    if (attempts >= 5) {
      const timer = setTimeout(() => {
        setAttempts(0);
        setError("");
      }, 30000);
      return () => clearTimeout(timer);
    }
  }, [attempts]);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Please fill all fields.");
      return;
    }

    if (!firebaseConfigured || !db) {
      setError(
        "Firebase is not configured. Create client/.env from client/.env.example, then restart Vite."
      );
      return;
    }

    setLoading(true);

    try {
      const userCredential = await doSignInWithEmailAndPassword(
        trimmedEmail,
        password
      );
      const user = userCredential.user;

      const adminSnap = await getDoc(doc(db, "adminaccounts", user.uid));
      if (adminSnap.exists()) {
        if ((adminSnap.data().status || "active").toLowerCase() === "inactive") {
          await doSignOut();
          setError("This account has been deactivated.");
          setLoading(false);
          return;
        }
        navigate("/home");
        return;
      }

      const teacherSnap = await getDoc(doc(db, "teacheraccounts", user.uid));
      if (teacherSnap.exists()) {
        if (
          (teacherSnap.data().status || "active").toLowerCase() === "inactive"
        ) {
          await doSignOut();
          setError("This account has been deactivated. Contact an admin.");
          setLoading(false);
          return;
        }
        navigate("/home");
        return;
      }

      await doSignOut();
      setError("Access denied. This account does not have portal access.");
      setLoading(false);
    } catch (err) {
      console.error("Login error:", err);

      if (err?.code?.startsWith("auth/")) {
        const newAttempts = attempts + 1;
        setAttempts(newAttempts);
        if (newAttempts >= 5) {
          setError("Too many failed attempts. Please wait 30 seconds.");
          setLoading(false);
          return;
        }
        setError(getErrorMessage(err.code));
      } else {
        setError(
          err?.code === "permission-denied"
            ? "Permission denied reading account role in Firestore."
            : "Login failed. Please try again."
        );
      }
      setLoading(false);
    }
  };

  function getErrorMessage(code) {
    switch (code) {
      case "auth/invalid-credential":
        return "Invalid email or password. Please try again.";
      case "auth/too-many-requests":
        return "Too many failed attempts. Try again later.";
      case "auth/network-request-failed":
        return "Network error. Check your connection.";
      default:
        return "Login failed. Please try again.";
    }
  }

  return (
    <div className={styles.container}>
      <div className={styles.topBar}>
        <div className={styles.brand}>
          <span className={styles.brandTitle}>CalKulit</span>
        </div>
      </div>

      <div className={styles.page}>
        <div className={styles.card}>
          <div className={styles.header}>
            <div className={styles.logoWrap}>
              <img src="/cal.png" alt="Logo" className={styles.logoImg} />
            </div>
            <h1 className={styles.title}>ADMIN PORTAL</h1>
          </div>

          <form className={styles.form} onSubmit={handleSubmit} noValidate>
            <div className={styles.fieldGroup}>
              <div className={styles.inputWrap}>
                <input
                  type="email"
                  placeholder="Email Address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={styles.input}
                  autoComplete="email"
                />
              </div>
            </div>

            <div className={styles.fieldGroup}>
              <div className={styles.inputWrap}>
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${styles.input} ${styles.passwordInput}`}
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className={styles.eyeBtn}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                  ) : (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className={styles.errorBox}>
                <i className="ti ti-alert-circle" aria-hidden="true" />
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || isLocked}
              className={`${styles.submitBtn} ${
                loading ? styles.submitBtnLoading : ""
              }`}
            >
              {loading ? (
                <span className={styles.spinner} />
              ) : (
                "Login to Dashboard"
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default AdminLogin;