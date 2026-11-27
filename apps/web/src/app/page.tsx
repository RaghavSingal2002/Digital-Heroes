
import Link from "next/link";
import Navbar from "@/components/navbar";
import { getProducts } from "@/lib/api";

interface Product {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  category: string;
  basePrice: string | number;
  status: string;
}

export default async function HomePage() {
  let products: Product[] = [];
  let error = "";

  try {
    const result = await getProducts();
    products = result.data || [];
  } catch (err) {
    console.error("Product loading error:", err);
    error = "Unable to load products. Please try again.";
  }

  return (
    <main className="min-h-screen bg-gray-50 px-6 py-12">
      <div className="mx-auto max-w-7xl">

        {/* Navigation */}
        <Navbar />

        {/* Hero Section */}
        <section className="mb-12 rounded-2xl bg-white px-8 py-16 shadow-sm">
          <h1 className="text-4xl font-bold text-gray-900">
            Design Products Your Way
          </h1>

          <p className="mt-4 text-lg text-gray-600">
            Explore products and bring your creative ideas to life.
          </p>

          <p className="mt-6 text-sm text-gray-500">
            Create personalized products with Digital Heroes.
          </p>

          <Link
            href="#products"
            className="mt-8 inline-block rounded-lg bg-black px-6 py-3 font-semibold text-white hover:bg-gray-800"
          >
            Explore Products
          </Link>
        </section>

        {/* Products Section */}
        <section id="products">
          <h2 className="mb-6 text-2xl font-bold text-gray-900">
            Our Products
          </h2>

          {error ? (
            <div className="rounded-lg bg-red-50 p-5 text-red-600">
              {error}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-lg bg-white p-8 text-center shadow-sm">
              <p className="text-gray-600">
                No products are available yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <article
                  key={product.id}
                  className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
                >
                  {/* Product Image Placeholder */}
                  <div className="mb-5 flex h-48 items-center justify-center rounded-lg bg-gray-100">
                    <span className="text-6xl" role="img" aria-label="T-shirt">
                      👕
                    </span>
                  </div>

                  <p className="text-sm font-medium text-gray-500">
                    {product.category}
                  </p>

                  <h3 className="mt-2 text-xl font-semibold text-gray-900">
                    {product.name}
                  </h3>

                  <p className="mt-2 line-clamp-2 text-gray-600">
                    {product.description ||
                      "Create your own custom design."}
                  </p>

                  <p className="mt-4 text-lg font-bold text-gray-900">
                    ₹{Number(product.basePrice).toFixed(2)}
                  </p>

                  <Link
                    href={`/products/${product.id}`}
                    className="mt-5 inline-block w-full rounded-lg bg-black px-5 py-3 text-center font-medium text-white transition hover:bg-gray-800"
                  >
                    View Product
                  </Link>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="mt-16 border-t border-gray-200 py-8 text-center text-sm text-gray-500">
          © {new Date().getFullYear()} Digital Heroes. All rights reserved.
        </footer>

      </div>
    </main>
  );
}
