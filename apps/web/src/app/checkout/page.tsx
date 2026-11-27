
"use client";

import { useState } from "react";
import Link from "next/link";
import Navbar from "@/components/navbar";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

type OrderSuccess = {
  id?: string;
  orderNumber?: string;
  total?: number | string;
};

type RazorpayPaymentResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayFailureResponse = {
  error?: {
    description?: string;
    code?: string;
    reason?: string;
  };
};

type RazorpayOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: {
    name: string;
    contact: string;
  };
  theme: {
    color: string;
  };
  handler: (
    response: RazorpayPaymentResponse
  ) => Promise<void>;
  modal: {
    ondismiss: () => void;
  };
};

type RazorpayInstance = {
  open: () => void;
  on: (
    event: "payment.failed",
    callback: (response: RazorpayFailureResponse) => void
  ) => void;
};

declare global {
  interface Window {
    Razorpay: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

const loadRazorpayScript = (): Promise<boolean> => {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const scriptUrl =
      "https://checkout.razorpay.com/v1/checkout.js";

    const existingScript = document.querySelector<HTMLScriptElement>(
      `script[src="${scriptUrl}"]`
    );

    if (existingScript) {
      existingScript.addEventListener(
        "load",
        () => resolve(Boolean(window.Razorpay)),
        { once: true }
      );

      existingScript.addEventListener(
        "error",
        () => resolve(false),
        { once: true }
      );

      return;
    }

    const script = document.createElement("script");
    script.src = scriptUrl;
    script.async = true;

    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);

    document.body.appendChild(script);
  });
};

async function readApiResponse(response: Response) {
  try {
    return await response.json();
  } catch {
    throw new Error("Invalid response received from the server.");
  }
}

export default function CheckoutPage() {
  const [form, setForm] = useState({
    fullName: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState<OrderSuccess | null>(null);

  const handleChange = (
    event: React.ChangeEvent<
      HTMLInputElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const placeOrder = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setError("");

    const token = localStorage.getItem("accessToken");

    if (!token) {
      setError("Please log in before placing your order.");
      return;
    }

    setLoading(true);

    try {
      // Step 1: Load Razorpay Checkout.
      const scriptLoaded = await loadRazorpayScript();

      if (!scriptLoaded || !window.Razorpay) {
        throw new Error(
          "Unable to load Razorpay Checkout. Please try again."
        );
      }

      // Step 2: Create the payment order on the backend.
      const orderResponse = await fetch(`${API_URL}/orders`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          shippingAddress: {
            fullName: form.fullName.trim(),
            phone: form.phone.trim(),
            address: form.address.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            postalCode: form.postalCode.trim(),
            country: form.country.trim(),
          },
          paymentMethod: "RAZORPAY",
        }),
      });

      const orderResult = await readApiResponse(orderResponse);

      if (!orderResponse.ok) {
        throw new Error(
          Array.isArray(orderResult.message)
            ? orderResult.message.join(", ")
            : orderResult.message ||
                "Unable to create your payment order."
        );
      }

      if (
        !orderResult.keyId ||
        !orderResult.razorpayOrderId ||
        !orderResult.amount ||
        !orderResult.currency
      ) {
        throw new Error(
          "The server did not return valid Razorpay order details."
        );
      }

      // Step 3: Configure Razorpay Checkout.
      const options: RazorpayOptions = {
        key: orderResult.keyId,
        amount: Number(orderResult.amount),
        currency: orderResult.currency,
        name: "Digital Heroes",
        description: `Order ${orderResult.orderNumber}`,
        order_id: orderResult.razorpayOrderId,

        prefill: {
          name: form.fullName.trim(),
          contact: form.phone.trim(),
        },

        theme: {
          color: "#000000",
        },

        // Step 4: Verify payment on the backend.
        handler: async (paymentResponse) => {
          try {
            const verifyResponse = await fetch(
              `${API_URL}/orders/verify-payment`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  razorpayOrderId:
                    paymentResponse.razorpay_order_id,
                  razorpayPaymentId:
                    paymentResponse.razorpay_payment_id,
                  razorpaySignature:
                    paymentResponse.razorpay_signature,
                }),
              }
            );

            const verifyResult =
              await readApiResponse(verifyResponse);

            if (!verifyResponse.ok) {
              throw new Error(
                verifyResult.message ||
                  "Payment verification failed."
              );
            }

            if (!verifyResult.order) {
              throw new Error(
                "Payment verification response did not contain order details."
              );
            }

            setSuccess({
              id: verifyResult.order.id,
              orderNumber: verifyResult.order.orderNumber,
              total: verifyResult.order.total,
            });

            setError("");
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : "Unable to verify your payment."
            );
          } finally {
            setLoading(false);
          }
        },

        // Called when the customer closes Checkout.
        modal: {
          ondismiss: () => {
            setLoading(false);
            setError(
              "Payment was cancelled. Your cart has been preserved."
            );
          },
        },
      };

      // Step 5: Open Razorpay Checkout.
      const razorpay = new window.Razorpay(options);

      razorpay.on("payment.failed", (paymentError) => {
        setError(
          paymentError.error?.description ||
            "Payment failed. Please try again."
        );

        setLoading(false);
      });

      razorpay.open();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong. Please try again."
      );

      setLoading(false);
    }
  };

  // Payment success screen.
  if (success) {
    return (
      <main className="min-h-screen bg-gray-50 px-6 py-10">
        <div className="mx-auto max-w-7xl">
          <Navbar />

          <div className="mx-auto mt-16 max-w-xl rounded-2xl bg-white p-10 text-center shadow-sm">
            <div className="text-6xl">🎉</div>

            <h1 className="mt-5 text-3xl font-bold text-green-700">
              Payment Successful!
            </h1>

            <p className="mt-4 text-gray-600">
              Thank you for shopping with Digital Heroes.
              Your payment has been verified and your order
              has been confirmed.
            </p>

            {success.orderNumber && (
              <p className="mt-5 rounded-lg bg-gray-100 p-4 font-semibold">
                Order Number: {success.orderNumber}
              </p>
            )}

            {success.total !== undefined && (
              <p className="mt-3 font-semibold">
                Order Total: ₹
                {Number(success.total).toFixed(2)}
              </p>
            )}

            <div className="mt-8 flex flex-col gap-3">
              {success.id && (
                <Link
                  href={`/orders/${success.id}`}
                  className="rounded-lg bg-black px-6 py-3 font-semibold text-white hover:bg-gray-800"
                >
                  View Order
                </Link>
              )}

              <Link
                href="/orders"
                className="rounded-lg border border-gray-300 px-6 py-3 font-semibold text-gray-800 hover:bg-gray-50"
              >
                My Orders
              </Link>

              <Link
                href="/"
                className="text-sm text-gray-600 underline"
              >
                Continue Shopping
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // Checkout form.
  return (
    <main className="min-h-screen bg-gray-50 px-6 py-10">
      <div className="mx-auto max-w-7xl">
        <Navbar />

        <div className="mb-8 mt-10">
          <h1 className="text-3xl font-bold text-gray-900">
            Checkout
          </h1>

          <p className="mt-2 text-gray-600">
            Enter your delivery details and complete your
            payment securely.
          </p>
        </div>

        <div className="mx-auto max-w-3xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="mb-6 text-xl font-bold">
            Shipping Information
          </h2>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={placeOrder} className="space-y-5">
            <div>
              <label
                htmlFor="fullName"
                className="mb-2 block text-sm font-medium"
              >
                Full Name
              </label>

              <input
                id="fullName"
                name="fullName"
                value={form.fullName}
                onChange={handleChange}
                required
                maxLength={100}
                placeholder="Enter your full name"
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-black"
              />
            </div>

            <div>
              <label
                htmlFor="phone"
                className="mb-2 block text-sm font-medium"
              >
                Phone Number
              </label>

              <input
                id="phone"
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                required
                maxLength={20}
                placeholder="Enter your phone number"
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-black"
              />
            </div>

            <div>
              <label
                htmlFor="address"
                className="mb-2 block text-sm font-medium"
              >
                Complete Address
              </label>

              <textarea
                id="address"
                name="address"
                value={form.address}
                onChange={handleChange}
                required
                maxLength={500}
                rows={3}
                placeholder="House number, street, area"
                className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-black"
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="city"
                  className="mb-2 block text-sm font-medium"
                >
                  City
                </label>

                <input
                  id="city"
                  name="city"
                  value={form.city}
                  onChange={handleChange}
                  required
                  maxLength={100}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-black"
                />
              </div>

              <div>
                <label
                  htmlFor="state"
                  className="mb-2 block text-sm font-medium"
                >
                  State
                </label>

                <input
                  id="state"
                  name="state"
                  value={form.state}
                  onChange={handleChange}
                  required
                  maxLength={100}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-black"
                />
              </div>

              <div>
                <label
                  htmlFor="postalCode"
                  className="mb-2 block text-sm font-medium"
                >
                  PIN Code
                </label>

                <input
                  id="postalCode"
                  name="postalCode"
                  value={form.postalCode}
                  onChange={handleChange}
                  required
                  maxLength={12}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-black"
                />
              </div>

              <div>
                <label
                  htmlFor="country"
                  className="mb-2 block text-sm font-medium"
                >
                  Country
                </label>

                <input
                  id="country"
                  name="country"
                  value={form.country}
                  onChange={handleChange}
                  required
                  maxLength={100}
                  className="w-full rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-black"
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Payment Method
              </label>

              <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    checked
                    readOnly
                    aria-label="Razorpay online payment"
                    className="h-4 w-4"
                  />

                  <div>
                    <p className="font-semibold">
                      Online Payment
                    </p>

                    <p className="text-sm text-gray-600">
                      Secure payment through Razorpay.
                      Available UPI, card and net banking
                      options depend on your account.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
              Your payment is processed through Razorpay.
              Your cart is cleared only after successful
              payment verification.
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-black px-6 py-4 font-semibold text-white transition hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Processing..." : "Proceed to Payment"}
            </button>

            <Link
              href="/cart"
              className="block text-center text-sm text-gray-600 hover:text-black"
            >
              Back to Cart
            </Link>
          </form>
        </div>
      </div>
    </main>
  );
}
