
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth-provider";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PRODUCTION"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED";

interface DashboardStats {
  totalOrders: number;
  pendingOrders: number;
  confirmedOrders: number;
  inProductionOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  totalRevenue: number;
  totalCustomers: number;
}

interface AdminOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  total: number | string;
  createdAt: string;
  user?: {
    fullName?: string | null;
    email?: string;
  };
  items?: {
    quantity: number;
    product?: {
      name: string;
    };
  }[];
}

const emptyStats: DashboardStats = {
  totalOrders: 0,
  pendingOrders: 0,
  confirmedOrders: 0,
  inProductionOrders: 0,
  shippedOrders: 0,
  deliveredOrders: 0,
  cancelledOrders: 0,
  totalRevenue: 0,
  totalCustomers: 0,
};

const statuses: OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "IN_PRODUCTION",
  "SHIPPED",
  "DELIVERED",
  "CANCELLED",
];

function getErrorMessage(data: unknown, fallback: string): string {
  if (
    typeof data === "object" &&
    data !== null &&
    "message" in data
  ) {
    const message = (data as { message?: unknown }).message;

    if (typeof message === "string") {
      return message;
    }
  }

  return fallback;
}

export default function AdminDashboardPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  const [stats, setStats] = useState<DashboardStats>(emptyStats);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      router.replace("/login");
      return;
    }

    const headers = {
      Authorization: `Bearer ${token}`,
    };

    const [statsResponse, ordersResponse] = await Promise.all([
      fetch(`${API_URL}/admin/dashboard`, {
        headers,
        cache: "no-store",
      }),
      fetch(`${API_URL}/admin/orders`, {
        headers,
        cache: "no-store",
      }),
    ]);

    if (
      statsResponse.status === 401 ||
      ordersResponse.status === 401
    ) {
      throw new Error("Your session has expired. Please log in again.");
    }

    if (
      statsResponse.status === 403 ||
      ordersResponse.status === 403
    ) {
      throw new Error("Your account does not have administrator access.");
    }

    if (!statsResponse.ok || !ordersResponse.ok) {
      throw new Error("Unable to load admin dashboard information.");
    }

    const statsData: DashboardStats = await statsResponse.json();
    const ordersData = await ordersResponse.json();

    setStats({ ...emptyStats, ...statsData });

    setOrders(
      Array.isArray(ordersData)
        ? ordersData
        : Array.isArray(ordersData.data)
          ? ordersData.data
          : []
    );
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

    async function fetchDashboard() {
      try {
        setFetching(true);
        setError("");
        await loadDashboard();
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong."
          );
        }
      } finally {
        if (active) {
          setFetching(false);
        }
      }
    }

    void fetchDashboard();

    return () => {
      active = false;
    };
  }, [user, loading, router, loadDashboard]);

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch =
        !query ||
        order.orderNumber.toLowerCase().includes(query) ||
        (order.user?.fullName ?? "").toLowerCase().includes(query) ||
        (order.user?.email ?? "").toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === "ALL" || order.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [orders, search, statusFilter]);

  async function updateOrderStatus(
    orderId: string,
    newStatus: OrderStatus
  ) {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      router.replace("/login");
      return;
    }

    try {
      setUpdatingId(orderId);
      setError("");
      setSuccess("");

      const response = await fetch(
        `${API_URL}/admin/orders/${orderId}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ status: newStatus }),
        }
      );

      const result: unknown = await response.json();

      if (!response.ok) {
        throw new Error(
          getErrorMessage(result, "Could not update order status.")
        );
      }

      setOrders((current) =>
        current.map((order) =>
          order.id === orderId
            ? { ...order, status: newStatus }
            : order
        )
      );

      await loadDashboard();

      setSuccess("Order status updated successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function refreshDashboard() {
    try {
      setFetching(true);
      setError("");
      setSuccess("");
      await loadDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Refresh failed."
      );
    } finally {
      setFetching(false);
    }
  }

  if (loading || (user && user.role !== "ADMIN")) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-100">
        Loading administrator account...
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gray-100">
        Redirecting to login...
      </main>
    );
  }

  const statCards = [
    {
      title: "Total Orders",
      value: stats.totalOrders,
      description: "All customer orders",
      icon: "📦",
    },
    {
      title: "Total Revenue",
      value: `₹${Number(stats.totalRevenue).toLocaleString("en-IN")}`,
      description: "Non-cancelled orders",
      icon: "💰",
    },
    {
      title: "Customers",
      value: stats.totalCustomers,
      description: "Registered customers",
      icon: "👥",
    },
    {
      title: "Pending Orders",
      value: stats.pendingOrders,
      description: "Awaiting confirmation",
      icon: "⏳",
    },
  ];

  const orderOverview = [
    { label: "Confirmed", value: stats.confirmedOrders },
    { label: "In Production", value: stats.inProductionOrders },
    { label: "Shipped", value: stats.shippedOrders },
    { label: "Delivered", value: stats.deliveredOrders },
    { label: "Cancelled", value: stats.cancelledOrders },
  ];

  return (
    <main className="min-h-screen bg-gray-100">
      <div className="flex min-h-screen">
        <aside className="hidden w-64 shrink-0 bg-gray-950 p-6 text-white md:block">
          <h1 className="mb-10 text-2xl font-bold">
            Digital Heroes
          </h1>

          <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-400">
            Administration
          </p>

          <nav className="space-y-2">
            <Link
              href="/admin"
              className="block rounded-lg bg-gray-800 px-4 py-3 font-medium"
            >
              Dashboard & Orders
            </Link>

            <Link
              href="/admin/customers"
              className="block rounded-lg px-4 py-3 text-gray-300 hover:bg-gray-800"
            >
              Customer Management
            </Link>

            <Link
              href="/"
              className="mt-8 block rounded-lg px-4 py-3 text-gray-300 hover:bg-gray-800"
            >
              Back to Store
            </Link>
          </nav>
        </aside>

        <section className="min-w-0 flex-1 p-5 sm:p-8">
          <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-3xl font-bold text-gray-900">
                Admin Dashboard
              </h2>
              <p className="mt-2 text-gray-500">
                Monitor your Digital Heroes store and manage orders.
              </p>
            </div>

            <div className="rounded-lg bg-white px-4 py-3 shadow-sm">
              <p className="text-sm font-semibold text-gray-800">
                {user.fullName || user.email}
              </p>
              <p className="text-xs font-medium text-green-600">
                Administrator
              </p>
            </div>
          </header>

          {error && (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
              {error}
            </div>
          )}

          {success && (
            <div className="mb-5 rounded-lg border border-green-200 bg-green-50 p-4 text-green-700">
              {success}
            </div>
          )}

          {fetching ? (
            <div className="rounded-xl bg-white p-10 text-center">
              Loading dashboard statistics...
            </div>
          ) : (
            <>
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {statCards.map((card) => (
                  <div
                    key={card.title}
                    className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-medium text-gray-500">
                        {card.title}
                      </p>
                      <span className="text-2xl">{card.icon}</span>
                    </div>

                    <p className="mt-4 text-3xl font-bold text-gray-900">
                      {card.value}
                    </p>

                    <p className="mt-2 text-xs text-gray-500">
                      {card.description}
                    </p>
                  </div>
                ))}
              </div>

              <section className="mt-8 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
                <h3 className="mb-5 text-xl font-bold text-gray-900">
                  Order Overview
                </h3>

                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                  {orderOverview.map((item) => (
                    <div
                      key={item.label}
                      className="rounded-lg bg-gray-50 p-4"
                    >
                      <p className="text-sm text-gray-500">
                        {item.label}
                      </p>
                      <p className="mt-2 text-2xl font-bold text-gray-900">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="mt-8 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-6">
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">
                      Order Management
                    </h3>
                    <p className="mt-1 text-sm text-gray-500">
                      Search, filter and update customer orders.
                    </p>
                  </div>

                  <button
                    onClick={() => void refreshDashboard()}
                    disabled={fetching}
                    className="rounded-lg bg-black px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
                  >
                    Refresh Orders
                  </button>
                </div>

                <div className="grid gap-3 border-b border-gray-200 p-5 md:grid-cols-2">
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search order number or customer..."
                    className="rounded-lg border border-gray-300 p-3 outline-none focus:border-black"
                  />

                  <select
                    value={statusFilter}
                    onChange={(event) => setStatusFilter(event.target.value)}
                    className="rounded-lg border border-gray-300 p-3 outline-none focus:border-black"
                  >
                    <option value="ALL">All Order Statuses</option>
                    {statuses.map((status) => (
                      <option key={status} value={status}>
                        {status.replaceAll("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="p-4">Order Number</th>
                        <th className="p-4">Customer</th>
                        <th className="p-4">Product</th>
                        <th className="p-4">Amount</th>
                        <th className="p-4">Status</th>
                        <th className="p-4">Update Status</th>
                        <th className="p-4">Date</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-gray-100">
                      {filteredOrders.map((order) => (
                        <tr key={order.id} className="hover:bg-gray-50">
                          <td className="whitespace-nowrap p-4 font-medium">
                            {order.orderNumber}
                          </td>

                          <td className="p-4">
                            <div>
                              {order.user?.fullName || "Customer"}
                            </div>
                            <div className="text-xs text-gray-500">
                              {order.user?.email || ""}
                            </div>
                          </td>

                          <td className="p-4">
                            {order.items
                              ?.map(
                                (item) =>
                                  `${item.product?.name || "Product"} × ${item.quantity}`
                              )
                              .join(", ") || "—"}
                          </td>

                          <td className="whitespace-nowrap p-4">
                            ₹{Number(order.total).toLocaleString("en-IN")}
                          </td>

                          <td className="p-4">
                            <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                              {order.status.replaceAll("_", " ")}
                            </span>
                          </td>

                          <td className="p-4">
                            <select
                              value={order.status}
                              disabled={updatingId === order.id}
                              onChange={(event) =>
                                void updateOrderStatus(
                                  order.id,
                                  event.target.value as OrderStatus
                                )
                              }
                              className="min-w-40 rounded-lg border border-gray-300 p-2 text-xs disabled:opacity-50"
                            >
                              {statuses.map((status) => (
                                <option key={status} value={status}>
                                  {status.replaceAll("_", " ")}
                                </option>
                              ))}
                            </select>

                            {updatingId === order.id && (
                              <p className="mt-1 text-xs text-gray-500">
                                Updating...
                              </p>
                            )}
                          </td>

                          <td className="whitespace-nowrap p-4 text-gray-500">
                            {new Date(order.createdAt).toLocaleDateString(
                              "en-IN"
                            )}
                          </td>
                        </tr>
                      ))}

                      {filteredOrders.length === 0 && (
                        <tr>
                          <td
                            colSpan={7}
                            className="p-10 text-center text-gray-500"
                          >
                            No matching orders found.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="border-t border-gray-200 p-4 text-sm text-gray-500">
                  Showing {filteredOrders.length} of {orders.length} orders
                </div>
              </section>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
