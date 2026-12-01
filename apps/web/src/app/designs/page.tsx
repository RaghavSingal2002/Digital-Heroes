
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Navbar from "@/components/navbar";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

interface Design {
  id: string;
  name: string;
  productId: string | null;
  status?: string;
  previewUrl?: string | null;
  width?: number;
  height?: number;
  createdAt?: string;
  updatedAt?: string;
}

export default function DesignsPage() {
  const [designs, setDesigns] = useState<Design[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchDesigns() {
      try {
        const token = localStorage.getItem("accessToken");

        if (!token) {
          setError("Please log in to view your designs.");
          return;
        }

        const response = await fetch(`${API_URL}/designs`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        });

        if (response.status === 401) {
          throw new Error(
            "Your session has expired. Please log in again."
          );
        }

        if (!response.ok) {
          throw new Error("Unable to fetch your designs.");
        }

        const result = await response.json();

        const fetchedDesigns: Design[] = Array.isArray(result)
          ? result
          : Array.isArray(result.data)
            ? result.data
            : [];

        setDesigns(fetchedDesigns);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Something went wrong while loading designs."
        );
      } finally {
        setLoading(false);
      }
    }

    fetchDesigns();
  }, []);

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-10">
      <div className="mx-auto max-w-7xl">
        <Navbar />

        <div className="mb-8 mt-10">
          <h1 className="text-3xl font-bold text-gray-900">
            My Designs
          </h1>

          <p className="mt-2 text-gray-600">
            View and manage all your saved product designs.
          </p>
        </div>

        {loading && (
          <div className="rounded-xl bg-white p-10 text-center shadow-sm">
            Loading your designs...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-700">
            <p>{error}</p>

            <Link
              href="/"
              className="mt-4 inline-block font-semibold underline"
            >
              Return to homepage
            </Link>
          </div>
        )}

        {!loading && !error && designs.length === 0 && (
          <div className="rounded-2xl bg-white px-6 py-16 text-center shadow-sm">
            <div className="mb-4 text-6xl">🎨</div>

            <h2 className="text-2xl font-semibold text-gray-900">
              No designs yet
            </h2>

            <p className="mx-auto mt-3 max-w-md text-gray-600">
              You haven&apos;t saved any designs. Explore our products
              and create your first custom design.
            </p>

            <Link
              href="/"
              className="mt-7 inline-block rounded-lg bg-black px-6 py-3 font-semibold text-white hover:bg-gray-800"
            >
              Explore Products
            </Link>
          </div>
        )}

        {!loading && !error && designs.length > 0 && (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {designs.map((design) => (
              <div
                key={design.id}
                className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm"
              >
                <div className="relative flex h-52 items-center justify-center bg-gray-100">
                  {design.previewUrl ? (
                    <Image
                      src={design.previewUrl}
                      alt={design.name}
                      width={400}
                      height={208}
                      unoptimized
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="text-6xl">🎨</span>
                  )}
                </div>

                <div className="p-5">
                  <h2 className="truncate text-xl font-semibold text-gray-900">
                    {design.name}
                  </h2>

                  <p className="mt-2 text-sm text-gray-500">
                    Status: {design.status || "Draft"}
                  </p>

                  {design.createdAt && (
                    <p className="mt-1 text-sm text-gray-500">
                      Created:{" "}
                      {new Date(
                        design.createdAt
                      ).toLocaleDateString()}
                    </p>
                  )}

                  {design.productId ? (
                    <Link
                      href={`/designer/${design.productId}?designId=${design.id}`}
                      className="mt-5 block rounded-lg bg-black px-4 py-3 text-center font-semibold text-white hover:bg-gray-800"
                    >
                      Open Design
                    </Link>
                  ) : (
                    <p className="mt-5 rounded-lg bg-yellow-50 p-3 text-center text-sm text-yellow-700">
                      Product information is unavailable.
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
