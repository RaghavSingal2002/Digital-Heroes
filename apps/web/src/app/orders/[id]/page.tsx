
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Navbar from "@/components/navbar";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

interface OrderItem {
  id: string;
  quantity: number;
  unitPrice: number | string;
  total: number | string;
  product?: {
    name: string;
  };
  design?: {
    name: string;
  } | null;
}

interface Order {
  id: string;
  orderNumber: string;
  status: string;
  createdAt: string;
  subtotal: number | string;
  tax: number | string;
  total: number | string;
  shippingAddress?: {
    fullName?: string;
    phone?: string;
    address?: string;
    street?: string;
    city?: string;
    state?: string;
    pinCode?: string;
    postalCode?: string;
    country?: string;
    [key: string]: unknown;
  };
  items: OrderItem[];
}

function money(value: number | string | undefined) {
  return `₹${Number(value ?? 0).toFixed(2)}`;
}

export default function OrderDetailsPage() {
  const params = useParams();
  const id = params.id as string;

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadOrder() {
      try {
        const token = localStorage.getItem("accessToken");

        if (!token) {
          setError("Please log in to view your order.");
          return;
        }

        const response = await fetch(`${API_URL}/orders/${id}`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || "Unable to load order details."
          );
        }

        setOrder(result.data ?? result);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong."
        );
      } finally {
        setLoading(false);
      }
    }

    if (id) loadOrder();
  }, [id]);

  if (loading) {
    return (
      <main className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="mx-auto max-w-5xl p-8 text-center">
          Loading order details...
        </div>
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="mx-auto max-w-5xl p-8">
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
            {error || "Order not found."}
          </div>
          <Link
            href="/orders"
            className="mt-5 inline-block text-blue-600 hover:underline"
          >
            ← Back to My Orders
          </Link>
        </div>
      </main>
    );
  }

  const address = order.shippingAddress ?? {};

  return (
    <main className="min-h-screen bg-gray-50">
      <Navbar />

      <div className="mx-auto max-w-5xl px-6 py-10">
        <Link
          href="/orders"
          className="text-sm text-blue-600 hover:underline"
        >
          ← Back to My Orders
        </Link>

        <div className="mb-7 mt-5">
          <h1 className="text-3xl font-bold text-gray-900">
            Order Details
          </h1>
          <p className="mt-2 text-gray-600">
            Review your purchase and delivery information.
          </p>
        </div>

        <section className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm text-gray-500">Order Number</p>
              <h2 className="mt-1 text-lg font-bold">
                {order.orderNumber}
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                {new Date(order.createdAt).toLocaleString("en-IN")}
              </p>
            </div>

            <span className="rounded-full bg-yellow-100 px-4 py-2 text-sm font-semibold text-yellow-800">
              {order.status}
            </span>
          </div>

          <hr className="my-6" />

          <h3 className="mb-4 text-lg font-bold">Items Ordered</h3>

          <div className="space-y-4">
            {order.items?.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap justify-between gap-3 border-b pb-4"
              >
                <div>
                  <p className="font-semibold">
                    {item.product?.name ?? "Product"}
                  </p>
                  {item.design?.name && (
                    <p className="mt-1 text-sm text-gray-500">
                      Design: {item.design.name}
                    </p>
                  )}
                  <p className="mt-1 text-sm text-gray-500">
                    Quantity: {item.quantity}
                  </p>
                  <p className="text-sm text-gray-500">
                    Unit price: {money(item.unitPrice)}
                  </p>
                </div>

                <p className="font-semibold">
                  {money(item.total)}
                </p>
              </div>
            ))}
          </div>

          <div className="ml-auto mt-6 max-w-sm space-y-3">
            <div className="flex justify-between text-gray-600">
              <span>Subtotal</span>
              <span>{money(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-gray-600">
              <span>Tax</span>
              <span>{money(order.tax)}</span>
            </div>
            <hr />
            <div className="flex justify-between text-lg font-bold">
              <span>Order Total</span>
              <span>{money(order.total)}</span>
            </div>
          </div>
        </section>

        <section className="mt-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <h3 className="mb-4 text-lg font-bold">
            Shipping Information
          </h3>

          <div className="space-y-2 text-gray-700">
            {address.fullName && <p>{address.fullName}</p>}
            {address.phone && <p>Phone: {address.phone}</p>}
            {(address.address || address.street) && (
              <p>{String(address.address || address.street)}</p>
            )}
            {address.city && <p>City: {address.city}</p>}
            {address.state && <p>State: {address.state}</p>}
            {(address.pinCode || address.postalCode) && (
              <p>PIN Code: {String(address.pinCode || address.postalCode)}</p>
            )}
            {address.country && <p>Country: {address.country}</p>}
          </div>
        </section>

        <div className="mt-6">
          <Link
            href="/orders"
            className="inline-block rounded-lg bg-black px-6 py-3 font-semibold text-white hover:bg-gray-800"
          >
            Back to My Orders
          </Link>
        </div>
      </div>
    </main>
  );
}
