
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/navbar";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

interface CartItem {
  id: string;
  quantity: number;
  unitPrice: string | number;
  product: {
    id: string;
    name: string;
    basePrice: string | number;
    category?: string;
  };
  design?: {
    id: string;
    name: string;
  } | null;
}

interface CartData {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
}

const emptyCart: CartData = {
  items: [],
  itemCount: 0,
  subtotal: 0,
};

export default function CartPage() {
  const [cart, setCart] = useState<CartData>(emptyCart);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [clearing, setClearing] = useState(false);

  const fetchCart = useCallback(async () => {
    try {
      setError("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        setCart(emptyCart);
        setError("Please log in to view your shopping cart.");
        return;
      }

      const response = await fetch(`${API_URL}/cart`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to load your shopping cart."
        );
      }

      const items: CartItem[] = Array.isArray(result.items)
        ? result.items
        : [];

      const subtotal = items.reduce(
        (sum, item) =>
          sum + Number(item.unitPrice) * item.quantity,
        0
      );

      const itemCount = items.reduce(
        (sum, item) => sum + item.quantity,
        0
      );

      setCart({
        items,
        itemCount,
        subtotal: Number(subtotal.toFixed(2)),
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong while loading your cart."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCart();
  }, [fetchCart]);

  const updateQuantity = async (
    itemId: string,
    quantity: number
  ) => {
    if (quantity < 1) return;

    try {
      setBusyItem(itemId);
      setError("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        throw new Error("Please log in again.");
      }

      const response = await fetch(
        `${API_URL}/cart/items/${itemId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ quantity }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to update quantity."
        );
      }

      await fetchCart();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Update failed."
      );
    } finally {
      setBusyItem(null);
    }
  };

  const removeItem = async (itemId: string) => {
    try {
      setBusyItem(itemId);
      setError("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        throw new Error("Please log in again.");
      }

      const response = await fetch(
        `${API_URL}/cart/items/${itemId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to remove this item."
        );
      }

      await fetchCart();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Remove failed."
      );
    } finally {
      setBusyItem(null);
    }
  };

  const clearCart = async () => {
    const confirmed = window.confirm(
      "Are you sure you want to remove all items from your cart?"
    );

    if (!confirmed) return;

    try {
      setClearing(true);
      setError("");

      const token = localStorage.getItem("accessToken");

      if (!token) {
        throw new Error("Please log in again.");
      }

      const response = await fetch(`${API_URL}/cart`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to clear your cart."
        );
      }

      await fetchCart();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Clear cart failed."
      );
    } finally {
      setClearing(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-10">
      <div className="mx-auto max-w-7xl">
        <Navbar />

        <div className="mb-8 mt-10">
          <h1 className="text-3xl font-bold text-gray-900">
            Shopping Cart
          </h1>

          <p className="mt-2 text-gray-600">
            Review your customized products before checkout.
          </p>
        </div>

        {loading && (
          <div className="rounded-xl bg-white p-10 text-center shadow-sm">
            Loading your shopping cart...
          </div>
        )}

        {!loading && error && (
          <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
            <p>{error}</p>

            <button
              type="button"
              onClick={() => {
                setLoading(true);
                void fetchCart();
              }}
              className="mt-3 font-semibold underline"
            >
              Try Again
            </button>

            {!localStorage.getItem("accessToken") && (
              <Link
                href="/login"
                className="ml-4 font-semibold underline"
              >
                Login
              </Link>
            )}
          </div>
        )}

        {!loading && !error && cart.items.length === 0 && (
          <div className="rounded-2xl bg-white px-6 py-16 text-center shadow-sm">
            <div className="mb-4 text-6xl">🛒</div>

            <h2 className="text-2xl font-semibold text-gray-900">
              Your cart is empty
            </h2>

            <p className="mt-3 text-gray-600">
              Explore our products and add something you love.
            </p>

            <Link
              href="/"
              className="mt-7 inline-block rounded-lg bg-black px-6 py-3 font-semibold text-white hover:bg-gray-800"
            >
              Explore Products
            </Link>
          </div>
        )}

        {!loading && !error && cart.items.length > 0 && (
          <div className="grid gap-8 lg:grid-cols-[1fr_350px]">
            <section className="space-y-4">
              {cart.items.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col justify-between gap-5 rounded-xl border border-gray-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                      {item.product.category || "Custom Product"}
                    </p>

                    <h2 className="mt-1 text-lg font-semibold text-gray-900">
                      {item.product.name}
                    </h2>

                    {item.design && (
                      <p className="mt-1 text-sm text-gray-500">
                        Design: {item.design.name}
                      </p>
                    )}

                    <p className="mt-2 text-gray-600">
                      ₹{Number(item.unitPrice).toFixed(2)} each
                    </p>

                    <p className="mt-1 font-semibold text-gray-900">
                      Item total: ₹
                      {(
                        Number(item.unitPrice) * item.quantity
                      ).toFixed(2)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-3 rounded-lg border p-1">
                      <button
                        type="button"
                        disabled={
                          busyItem === item.id ||
                          item.quantity <= 1
                        }
                        onClick={() =>
                          void updateQuantity(
                            item.id,
                            item.quantity - 1
                          )
                        }
                        className="rounded px-3 py-1 text-lg hover:bg-gray-100 disabled:opacity-40"
                      >
                        −
                      </button>

                      <span className="min-w-6 text-center font-semibold">
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        disabled={busyItem === item.id}
                        onClick={() =>
                          void updateQuantity(
                            item.id,
                            item.quantity + 1
                          )
                        }
                        className="rounded px-3 py-1 text-lg hover:bg-gray-100 disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={busyItem === item.id}
                      onClick={() => void removeItem(item.id)}
                      className="rounded-lg bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      {busyItem === item.id
                        ? "Please wait..."
                        : "Remove"}
                    </button>
                  </div>
                </article>
              ))}

              <button
                type="button"
                disabled={clearing}
                onClick={() => void clearCart()}
                className="rounded-lg border border-red-300 px-5 py-3 text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                {clearing ? "Clearing..." : "Clear Cart"}
              </button>
            </section>

            <aside className="h-fit rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <h2 className="text-xl font-bold text-gray-900">
                Order Summary
              </h2>

              <div className="mt-5 flex justify-between text-gray-600">
                <span>Total Items</span>
                <span>{cart.itemCount}</span>
              </div>

              <div className="mt-4 flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>₹{cart.subtotal.toFixed(2)}</span>
              </div>

              <div className="mt-4 flex justify-between text-gray-600">
                <span>Shipping</span>
                <span>Calculated at checkout</span>
              </div>

              <div className="my-5 border-t border-gray-200" />

              <div className="flex justify-between text-lg font-bold text-gray-900">
                <span>Subtotal</span>
                <span>₹{cart.subtotal.toFixed(2)}</span>
              </div>

              <Link
                href="/checkout"
                className="mt-6 block w-full rounded-lg bg-black px-5 py-3 text-center font-semibold text-white hover:bg-gray-800"
              >
                Proceed to Checkout
              </Link>

              <Link
                href="/"
                className="mt-4 block text-center text-sm font-medium text-gray-600 hover:text-black"
              >
                Continue Shopping
              </Link>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
