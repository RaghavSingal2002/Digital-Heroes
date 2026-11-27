
import Link from "next/link";
import { getProduct } from "@/lib/api";
import { notFound } from "next/navigation";

interface Product {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  basePrice: string | number;
  status: string;
}

export default async function ProductDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  let product: Product;

  try {
    const result = await getProduct(id);
    product = result.data ?? result;
  } catch {
    notFound();
  }

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-12">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/"
          className="text-sm font-medium text-gray-600 hover:text-black"
        >
          ← Back to Products
        </Link>

        <div className="mt-8 grid gap-10 rounded-2xl bg-white p-8 shadow-sm md:grid-cols-2">
          <div className="flex min-h-80 items-center justify-center rounded-xl bg-gray-100">
            <span className="text-9xl">👕</span>
          </div>

          <div className="flex flex-col justify-center">
            <p className="text-sm font-semibold uppercase tracking-wide text-gray-500">
              {product.category}
            </p>

            <h1 className="mt-3 text-4xl font-bold text-gray-900">
              {product.name}
            </h1>

            <p className="mt-5 leading-7 text-gray-600">
              {product.description || "Create your own personalized product."}
            </p>

            <p className="mt-6 text-3xl font-bold text-gray-900">
              ₹{Number(product.basePrice).toFixed(2)}
            </p>

            <p className="mt-3 text-sm text-green-700">
              {product.status === "ACTIVE"
                ? "Available for customization"
                : "Currently unavailable"}
            </p>

            <Link
              href={`/designer/${product.id}`}
              className="mt-8 inline-flex justify-center rounded-lg bg-black px-6 py-4 font-semibold text-white hover:bg-gray-800"
            >
              Customize This Product
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
