
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/navbar";

interface OrderItem {
  id: string;
  quantity: number;
  unitPrice: string | number;
  total: string | number;
  product?: {
    name: string;
  };
}

interface Order {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: string | number;
  total: string | number;
  createdAt: string;
  items: OrderItem[];
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchOrders() {
      try {
        const token = localStorage.getItem("accessToken");

        if (!token) {
          throw new Error("Please log in to view your orders.");
        }

        const response = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api"}/orders`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || "Unable to fetch orders.");
        }

        setOrders(Array.isArray(result) ? result : result.data || []);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Something went wrong."
        );
      } finally {
        setLoading(false);
      }
    }

    fetchOrders();
  }, []);

  const formatPrice = (amount: string | number) =>
    `₹${Number(amount).toFixed(2)}`;

  return (
    <main className="min-h-screen bg-gray-50 px-5 py-10">
      <div className="mx-auto max-w-7xl">
        <Navbar />

        <section className="mt-10">
          <h1 className="text-3xl font-bold text-gray-900">
            My Orders
          </h1>

          <p className="mt-2 text-gray-600">
            Track and manage your Digital Heroes purchases.
          </p>
        </section>

        {loading && (
          <div className="mt-10 text-center text-gray-600">
            Loading your orders...
          </div>
        )}

        {error && (
          <div className="mt-8 rounded-lg border border-red-200 bg-red-50 p-4 text-red-600">
            {error}
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <div className="mt-10 rounded-xl border bg-white p-12 text-center shadow-sm">
            <h2 className="text-xl font-semibold">
              No orders yet
            </h2>

            <p className="mt-2 text-gray-600">
              Your placed orders will appear here.
            </p>

            <Link
              href="/"
              className="mt-6 inline-block rounded-lg bg-black px-6 py-3 font-semibold text-white"
            >
              Explore Products
            </Link>
          </div>
        )}

        {!loading && orders.length > 0 && (
          <div className="mt-8 space-y-6">
            {orders.map((order) => (
              <div
                key={order.id}
                className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm text-gray-500">
                      Order Number
                    </p>

                    <h2 className="mt-1 font-bold text-gray-900">
                      {order.orderNumber}
                    </h2>

                    <p className="mt-1 text-sm text-gray-500">
                      {new Date(order.createdAt).toLocaleDateString(
                        "en-IN",
                        {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        }
                      )}
                    </p>
                  </div>

                  <span className="rounded-full bg-yellow-100 px-4 py-2 text-sm font-semibold text-yellow-800">
                    {order.status}
                  </span>
                </div>

                <div className="my-5 border-t" />

                <h3 className="font-semibold">Items ordered</h3>

                <div className="mt-3 space-y-3">
                  {order.items?.map((item) => (
                    <div
                      key={item.id}
                      className="flex justify-between gap-4 text-sm"
                    >
                      <span className="text-gray-700">
                        {item.product?.name || "Product"} × {item.quantity}
                      </span>

                      <span className="font-medium">
                        {formatPrice(item.total)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="my-5 border-t" />

                <div className="flex justify-between text-lg font-bold">
                  <span>Order Total</span>
                  <span>{formatPrice(order.total)}</span>
                </div>

                <Link
                  href={`/orders/${order.id}`}
                  className="mt-5 inline-block font-semibold text-blue-700 hover:underline"
                >
                  View Order Details →
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
