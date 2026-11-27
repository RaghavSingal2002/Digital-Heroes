
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth-provider";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

interface Customer {
  id: string;
  email: string;
  fullName?: string | null;
  isActive: boolean;
  createdAt?: string;
}

interface CustomerResponse {
  total: number;
  customers: Customer[];
}

export default function AdminCustomersPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [fetching, setFetching] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadCustomers = useCallback(async () => {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      router.replace("/login");
      return;
    }

    const response = await fetch(`${API_URL}/admin/customers`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    if (response.status === 401) {
      throw new Error("Session expired. Please log in again.");
    }

    if (response.status === 403) {
      throw new Error("Administrator access is required.");
    }

    if (!response.ok) {
      throw new Error("Unable to load customers.");
    }

    const data: CustomerResponse = await response.json();

    setCustomers(Array.isArray(data.customers) ? data.customers : []);
  }, [router]);

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    if (user.role !== "ADMIN") {
      router.replace("/");
      return;
    }

    let active = true;

    async function load() {
      try {
        setFetching(true);
        setError("");
        await loadCustomers();
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Something went wrong."
          );
        }
      } finally {
        if (active) setFetching(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [user, loading, router, loadCustomers]);

  const filteredCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return customers.filter((customer) => {
      return (
        !query ||
        customer.fullName?.toLowerCase().includes(query) ||
        customer.email.toLowerCase().includes(query)
      );
    });
  }, [customers, search]);

  async function updateCustomerStatus(customer: Customer) {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      router.replace("/login");
      return;
    }

    const newStatus = !customer.isActive;

    try {
      setUpdatingId(customer.id);
      setError("");
      setSuccess("");

      const response = await fetch(
        `${API_URL}/admin/customers/${customer.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ isActive: newStatus }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof result.message === "string"
            ? result.message
            : "Unable to update customer."
        );
      }

      setCustomers((current) =>
        current.map((item) =>
          item.id === customer.id
            ? { ...item, isActive: newStatus }
            : item
        )
      );

      setSuccess(
        `Customer ${newStatus ? "activated" : "deactivated"} successfully.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  if (loading || (user && user.role !== "ADMIN")) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        Loading administrator account...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        Redirecting to login...
      </main>
    );
  }

  const activeCount = customers.filter((customer) => customer.isActive).length;
  const inactiveCount = customers.length - activeCount;

  return (
    <main className="min-h-screen bg-gray-100">
      <div className="mx-auto max-w-7xl p-5 sm:p-8">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Customer Management
            </h1>
            <p className="mt-2 text-gray-500">
              View and manage registered store customers.
            </p>
          </div>

          <Link
            href="/admin"
            className="rounded-lg bg-black px-5 py-3 text-sm font-semibold text-white"
          >
            Back to Dashboard
          </Link>
        </div>

        {error && (
          <div className="mb-5 rounded-lg bg-red-50 p-4 text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-5 rounded-lg bg-green-50 p-4 text-green-700">
            {success}
          </div>
        )}

        <div className="mb-6 grid gap-5 sm:grid-cols-3">
          <div className="rounded-xl bg-white p-6 shadow-sm">
            <p className="text-sm text-gray-500">Total Customers</p>
            <p className="mt-2 text-3xl font-bold">{customers.length}</p>
          </div>

          <div className="rounded-xl bg-white p-6 shadow-sm">
            <p className="text-sm text-gray-500">Active Customers</p>
            <p className="mt-2 text-3xl font-bold text-green-600">
              {activeCount}
            </p>
          </div>

          <div className="rounded-xl bg-white p-6 shadow-sm">
            <p className="text-sm text-gray-500">Inactive Customers</p>
            <p className="mt-2 text-3xl font-bold text-red-600">
              {inactiveCount}
            </p>
          </div>
        </div>

        <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b p-5">
            <div>
              <h2 className="text-xl font-bold">Registered Customers</h2>
              <p className="mt-1 text-sm text-gray-500">
                Search and manage customer accounts.
              </p>
            </div>

            <button
              onClick={() => {
                setFetching(true);
                setError("");
                void loadCustomers()
                  .catch((err) =>
                    setError(
                      err instanceof Error ? err.message : "Refresh failed."
                    )
                  )
                  .finally(() => setFetching(false));
              }}
              className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white"
            >
              Refresh Customers
            </button>
          </div>

          <div className="border-b p-5">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by customer name or email..."
              className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-black"
            />
          </div>

          {fetching ? (
            <p className="p-10 text-center text-gray-500">
              Loading customers...
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-gray-600">
                  <tr>
                    <th className="p-4">Customer</th>
                    <th className="p-4">Email</th>
                    <th className="p-4">Customer ID</th>
                    <th className="p-4">Status</th>
                    <th className="p-4">Joined</th>
                    <th className="p-4">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {filteredCustomers.map((customer) => (
                    <tr key={customer.id} className="hover:bg-gray-50">
                      <td className="p-4 font-medium">
                        {customer.fullName || "Customer"}
                      </td>

                      <td className="p-4">{customer.email}</td>

                      <td className="p-4 font-mono text-xs">
                        {customer.id}
                      </td>

                      <td className="p-4">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            customer.isActive
                              ? "bg-green-50 text-green-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          {customer.isActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </td>

                      <td className="whitespace-nowrap p-4 text-gray-500">
                        {customer.createdAt
                          ? new Date(customer.createdAt).toLocaleDateString(
                              "en-IN"
                            )
                          : "—"}
                      </td>

                      <td className="p-4">
                        <button
                          disabled={updatingId === customer.id}
                          onClick={() =>
                            void updateCustomerStatus(customer)
                          }
                          className="whitespace-nowrap rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold hover:bg-gray-100 disabled:opacity-50"
                        >
                          {updatingId === customer.id
                            ? "Updating..."
                            : customer.isActive
                              ? "Deactivate"
                              : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}

                  {filteredCustomers.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="p-10 text-center text-gray-500"
                      >
                        {customers.length === 0
                          ? "No customers registered yet."
                          : "No matching customers found."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-t p-4 text-sm text-gray-500">
            Showing {filteredCustomers.length} of {customers.length} customers
          </div>
        </section>
      </div>
    </main>
  );
}
