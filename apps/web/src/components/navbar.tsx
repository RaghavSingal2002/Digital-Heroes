
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";

export default function Navbar() {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const navLinkClass = (href: string) =>
    `text-sm font-medium transition-colors hover:text-blue-700 ${
      pathname === href
        ? "font-bold text-blue-700"
        : "text-gray-700"
    }`;

  const handleLogout = () => {
    logout();
    router.push("/");
    router.refresh();
  };

  return (
    <header className="w-full">
      <nav className="flex flex-col gap-5 border-b border-gray-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <Link
          href="/"
          className="text-2xl font-bold tracking-tight text-gray-900"
        >
          Digital Heroes
        </Link>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
          <Link href="/" className={navLinkClass("/")}>
            Home
          </Link>

          {!loading && user && (
            <>
              <span className="text-sm text-gray-500">
                Welcome, {user.fullName || user.email}
              </span>

              {user.role === "ADMIN" && (
                <Link
                  href="/admin"
                  className={navLinkClass("/admin")}
                >
                  Admin Dashboard
                </Link>
              )}

              <Link
                href="/designs"
                className={navLinkClass("/designs")}
              >
                My Designs
              </Link>

              <Link
                href="/orders"
                className={navLinkClass("/orders")}
              >
                My Orders
              </Link>

              <Link
                href="/cart"
                className={navLinkClass("/cart")}
              >
                Cart
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="rounded-lg bg-black px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-800"
              >
                Logout
              </button>
            </>
          )}

          {!loading && !user && (
            <>
              <Link
                href="/login"
                className={navLinkClass("/login")}
              >
                Login
              </Link>

              <Link
                href="/register"
                className="rounded-lg bg-black px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-800"
              >
                Register
              </Link>
            </>
          )}

          {loading && (
            <span className="text-sm text-gray-500">
              Loading...
            </span>
          )}
        </div>
      </nav>
    </header>
  );
}
