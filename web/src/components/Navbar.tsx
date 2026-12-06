"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface NavbarUser {
  fullName: string | null;
  email: string | null;
  isAdmin?: boolean;
}

interface NavbarProps {
  user: NavbarUser | null;
}

function getInitials(user: NavbarUser): string {
  const source = (user.fullName || user.email || "ET").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function Navbar({ user }: NavbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuPath, setMenuPath] = useState<string | null>(null);
  const [profilePath, setProfilePath] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const menuOpen = menuPath === pathname;
  const profileOpen = profilePath === pathname;

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setProfilePath(null);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setProfilePath(null);
        setMenuPath(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      setProfilePath(null);
      setMenuPath(null);
      router.push("/");
      router.refresh();
    } finally {
      setSigningOut(false);
    }
  }

  const initials = user ? getInitials(user) : "";
  const displayName = user?.fullName?.trim() || "ExamTithi Member";

  return (
    <header className="site-header">
      <div className="container navbar">
        <Link className="brand-lockup" href="/">
          <svg
            className="brand-logo"
            viewBox="0 0 64 64"
            fill="none"
            aria-hidden="true"
          >
            <rect width="64" height="64" rx="14" fill="#1F5C3A" />
            <rect
              x="14"
              y="16"
              width="36"
              height="34"
              rx="6"
              stroke="#FCFBF7"
              strokeWidth="3"
            />
            <path d="M14 26H50" stroke="#FCFBF7" strokeWidth="3" />
            <path
              d="M24 12V20M40 12V20"
              stroke="#FCFBF7"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d="M23 36L29 42L42 31"
              stroke="#F6E9CE"
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="brand-name">ExamTithi</span>
        </Link>

        <nav className="nav-links-desktop" aria-label="Primary">
          <Link href="/#latest-notices">Latest Notices</Link>
          <Link href="/#closing-soon">Closing Soon</Link>
          <Link href="/exams">Exams &amp; Boards</Link>
          <Link href="/eligibility">Eligibility</Link>
          <Link href="/about#telegram">Telegram</Link>
          <Link href="/about">About</Link>
        </nav>

        <div className="nav-actions">
          {user ? (
            <div className="profile-menu-wrap" ref={profileRef}>
              <button
                type="button"
                className="avatar-trigger"
                aria-haspopup="menu"
                aria-expanded={profileOpen}
                aria-label="Open profile menu"
                onClick={() =>
                  setProfilePath((prev) => (prev === pathname ? null : pathname))
                }
              >
                <span className="avatar-circle">{initials}</span>
                <span className="avatar-chevron" aria-hidden="true">
                  ▾
                </span>
              </button>

              {profileOpen ? (
                <div className="profile-dropdown" role="menu">
                  <div className="profile-dropdown-header">
                    <div className="profile-dropdown-name">{displayName}</div>
                    {user.email ? (
                      <div className="profile-dropdown-email">{user.email}</div>
                    ) : null}
                  </div>
                  <div className="profile-dropdown-links">
                    <Link
                      href="/account"
                      role="menuitem"
                      onClick={() => setProfilePath(null)}
                    >
                      Profile &amp; Preferences
                    </Link>
                    <Link
                      href="/account#telegram"
                      role="menuitem"
                      onClick={() => setProfilePath(null)}
                    >
                      Link Telegram Alerts
                    </Link>
                    {user.isAdmin ? (
                      <Link
                        href="/admin"
                        role="menuitem"
                        onClick={() => setProfilePath(null)}
                      >
                        Admin Dashboard
                      </Link>
                    ) : null}
                  </div>
                  <div className="profile-dropdown-footer">
                    <button
                      type="button"
                      className="profile-signout-btn"
                      disabled={signingOut}
                      onClick={handleSignOut}
                    >
                      {signingOut ? "Signing out..." : "Sign out"}
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <>
              <Link className="nav-signin-desktop" href="/login">
                Sign in
              </Link>
              <Link className="nav-cta-btn" href="/signup">
                Get Started
              </Link>
            </>
          )}

          <button
            type="button"
            className="hamburger-btn"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            onClick={() =>
              setMenuPath((prev) => (prev === pathname ? null : pathname))
            }
          >
            {menuOpen ? (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M6 6L18 18M6 18L18 6"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 7H20M4 12H20M4 17H20"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </button>
        </div>
      </div>

      {menuOpen ? (
        <div className="mobile-drawer" role="dialog" aria-label="Mobile navigation">
          <div className="container mobile-drawer-inner">
            <nav className="mobile-nav-links" aria-label="Mobile">
              <Link href="/#latest-notices" onClick={() => setMenuPath(null)}>
                Latest Notices
              </Link>
              <Link href="/#closing-soon" onClick={() => setMenuPath(null)}>
                Closing Soon
              </Link>
              <Link href="/exams" onClick={() => setMenuPath(null)}>
                Exams &amp; Boards
              </Link>
              <Link href="/eligibility" onClick={() => setMenuPath(null)}>
                Eligibility Checker
              </Link>
              <Link href="/about#telegram" onClick={() => setMenuPath(null)}>
                Telegram Alerts
              </Link>
              <Link href="/about" onClick={() => setMenuPath(null)}>
                About &amp; Disclaimer
              </Link>
            </nav>

            <div className="mobile-drawer-auth">
              {user ? (
                <>
                  <div className="mobile-user-summary">
                    <strong>{displayName}</strong>
                    {user.email ? <span>{user.email}</span> : null}
                  </div>
                  <Link
                    className="btn-secondary"
                    href="/account"
                    onClick={() => setMenuPath(null)}
                  >
                    Profile &amp; Preferences
                  </Link>
                  {user.isAdmin ? (
                    <Link
                      className="btn-secondary"
                      href="/admin"
                      onClick={() => setMenuPath(null)}
                    >
                      Admin Dashboard
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={signingOut}
                    onClick={handleSignOut}
                  >
                    {signingOut ? "Signing out..." : "Sign out"}
                  </button>
                </>
              ) : (
                <>
                  <Link
                    className="btn-primary"
                    href="/signup"
                    onClick={() => setMenuPath(null)}
                  >
                    Get Started
                  </Link>
                  <Link
                    className="btn-secondary"
                    href="/login"
                    onClick={() => setMenuPath(null)}
                  >
                    Sign in
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </header>
  );
}
