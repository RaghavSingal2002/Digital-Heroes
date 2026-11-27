
"use client";

import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import {
  Canvas,
  FabricText,
  FabricImage,
} from "fabric";

const API_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

interface SavedDesign {
  id: string;
  name: string;
  canvasData: Record<string, unknown>;
  productId: string | null;
  width: number;
  height: number;
}

interface ApiResponse<T> {
  data?: T;
  message?: string;
}

export default function DesignerPage() {
  const params = useParams<{ id: string }>();
  const productId = params.id;

  const canvasElement = useRef<HTMLCanvasElement>(null);
  const fabricCanvas = useRef<Canvas | null>(null);

  const [text, setText] = useState("Your Design");
  const [color, setColor] = useState("#000000");
  const [designName, setDesignName] = useState("My Custom Design");
  const [designId, setDesignId] = useState("");
  const [saving, setSaving] = useState(false);
  const [loadingDesign, setLoadingDesign] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">(
    "success"
  );

  // Initialize Fabric.js canvas and load an existing design if requested.
  useEffect(() => {
    if (!canvasElement.current) return;

    const canvas = new Canvas(canvasElement.current, {
      width: 650,
      height: 450,
      backgroundColor: "#ffffff",
      preserveObjectStacking: true,
    });

    fabricCanvas.current = canvas;

    const loadExistingDesign = async () => {
      const query = new URLSearchParams(window.location.search);
      const existingDesignId = query.get("designId");

      if (!existingDesignId) return;

      const token = localStorage.getItem("accessToken");

      if (!token) {
        setMessage("Please log in to load your saved design.");
        setMessageType("error");
        return;
      }

      setLoadingDesign(true);

      try {
        const response = await fetch(
          `${API_URL}/designs/${existingDesignId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: "no-store",
          }
        );

        if (!response.ok) {
          throw new Error("Unable to load your saved design.");
        }

        const result: ApiResponse<SavedDesign> =
          await response.json();

        const savedDesign = result.data ?? (result as unknown as SavedDesign);

        await canvas.loadFromJSON(
          savedDesign.canvasData as Parameters<
            Canvas["loadFromJSON"]
          >[0]
        );

        canvas.requestRenderAll();

        setDesignId(savedDesign.id);
        setDesignName(savedDesign.name);
        setMessage("Saved design loaded successfully.");
        setMessageType("success");
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Something went wrong while loading the design."
        );
        setMessageType("error");
      } finally {
        setLoadingDesign(false);
      }
    };

    void loadExistingDesign();

    return () => {
      fabricCanvas.current = null;
      void canvas.dispose();
    };
  }, []);

  // Add text to the canvas.
  const addText = () => {
    const canvas = fabricCanvas.current;

    if (!canvas) return;

    if (!text.trim()) {
      setMessage("Please enter some text.");
      setMessageType("error");
      return;
    }

    const textObject = new FabricText(text, {
      left: 100,
      top: 100,
      fill: color,
      fontSize: 32,
      fontFamily: "Arial",
      editable: true,
    });

    canvas.add(textObject);
    canvas.setActiveObject(textObject);
    canvas.requestRenderAll();

    setMessage("Text added to your design.");
    setMessageType("success");
  };

  // Add an image from a publicly accessible image URL.
  const addImage = async () => {
    const canvas = fabricCanvas.current;

    if (!canvas) return;

    const imageUrl = window.prompt(
      "Enter a publicly accessible image URL:"
    );

    if (!imageUrl) return;

    try {
      const image = await FabricImage.fromURL(imageUrl, {
        crossOrigin: "anonymous",
      });

      image.set({
        left: 100,
        top: 100,
      });

      image.scaleToWidth(250);

      canvas.add(image);
      canvas.setActiveObject(image);
      canvas.requestRenderAll();

      setMessage("Image added to your design.");
      setMessageType("success");
    } catch {
      setMessage(
        "Unable to load this image. Check the URL and image permissions."
      );
      setMessageType("error");
    }
  };

  // Delete the currently selected object.
  const deleteSelected = () => {
    const canvas = fabricCanvas.current;

    if (!canvas) return;

    const selectedObject = canvas.getActiveObject();

    if (!selectedObject) {
      setMessage("Please select an object first.");
      setMessageType("error");
      return;
    }

    canvas.remove(selectedObject);
    canvas.discardActiveObject();
    canvas.requestRenderAll();

    setMessage("Selected object deleted.");
    setMessageType("success");
  };

  // Clear the entire canvas.
  const clearCanvas = () => {
    const canvas = fabricCanvas.current;

    if (!canvas) return;

    canvas.clear();
    canvas.backgroundColor = "#ffffff";
    canvas.requestRenderAll();

    setMessage("Canvas cleared.");
    setMessageType("success");
  };

  // Save a new design or update an existing one.
  const saveDesign = async (): Promise<string | null> => {
    const canvas = fabricCanvas.current;
    const token = localStorage.getItem("accessToken");

    if (!canvas) {
      setMessage("Designer canvas is not ready.");
      setMessageType("error");
      return null;
    }

    if (!token) {
      setMessage("Please log in before saving your design.");
      setMessageType("error");
      return null;
    }

    if (!designName.trim()) {
      setMessage("Please enter a design name.");
      setMessageType("error");
      return null;
    }

    setSaving(true);

    try {
      const canvasData = canvas.toJSON();

      const payload = {
        name: designName.trim(),
        canvasData,
        productId,
        width: 650,
        height: 450,
      };

      const isUpdating = Boolean(designId);

      const response = await fetch(
        isUpdating
          ? `${API_URL}/designs/${designId}`
          : `${API_URL}/designs`,
        {
          method: isUpdating ? "PATCH" : "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const result: ApiResponse<SavedDesign> =
        await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to save your design."
        );
      }

      const savedDesign = result.data ?? (result as unknown as SavedDesign);

      if (!savedDesign.id) {
        throw new Error("The server did not return a design ID.");
      }

      setDesignId(savedDesign.id);

      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}?designId=${savedDesign.id}`
      );

      setMessage(
        isUpdating
          ? "Design updated successfully."
          : "Design saved successfully."
      );
      setMessageType("success");

      return savedDesign.id;
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while saving."
      );
      setMessageType("error");

      return null;
    } finally {
      setSaving(false);
    }
  };

  // Add the saved design to the shopping cart.
  const addToCart = async () => {
    const token = localStorage.getItem("accessToken");

    if (!token) {
      setMessage("Please log in before adding products to your cart.");
      setMessageType("error");
      return;
    }

    if (!productId) {
      setMessage("Product information is missing.");
      setMessageType("error");
      return;
    }

    const savedDesignId = await saveDesign();

    if (!savedDesignId) return;

    try {
      const response = await fetch(`${API_URL}/cart/items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          productId,
          designId: savedDesignId,
          quantity: 1,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.message || "Unable to add the product to your cart."
        );
      }

      setMessage("Product added to cart successfully!");
      setMessageType("success");

      window.location.href = "/cart";
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while adding to cart."
      );
      setMessageType("error");
    }
  };

  // Export the canvas as JSON.
  const exportDesign = () => {
    const canvas = fabricCanvas.current;

    if (!canvas) return;

    const json = JSON.stringify(canvas.toJSON(), null, 2);
    const blob = new Blob([json], {
      type: "application/json",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `${designName || "my-design"}.json`;
    link.click();

    URL.revokeObjectURL(url);

    setMessage("Design JSON exported successfully.");
    setMessageType("success");
  };

  return (
    <main className="min-h-screen bg-gray-100 px-4 py-8">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              Product Designer
            </h1>
            <p className="mt-2 text-gray-600">
              Customize your product and create your own design.
            </p>
          </div>

          <a
            href="/designs"
            className="rounded-lg border border-gray-300 bg-white px-5 py-3 text-center font-semibold text-gray-800 hover:bg-gray-50"
          >
            My Designs
          </a>
        </div>

        <div className="grid gap-8 lg:grid-cols-[300px_1fr]">
          {/* Designer tools */}
          <section className="h-fit rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-xl font-bold text-gray-900">
              Design Tools
            </h2>

            <div className="space-y-5">
              <div>
                <label
                  htmlFor="designName"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Design Name
                </label>

                <input
                  id="designName"
                  type="text"
                  value={designName}
                  onChange={(e) => setDesignName(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-black"
                  placeholder="My Custom Design"
                />
              </div>

              <div>
                <label
                  htmlFor="designText"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Add Text
                </label>

                <input
                  id="designText"
                  type="text"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 p-3 outline-none focus:border-black"
                  placeholder="Enter your text"
                />
              </div>

              <div>
                <label
                  htmlFor="textColor"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Text Color
                </label>

                <input
                  id="textColor"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-12 w-full cursor-pointer rounded-lg border border-gray-300 p-1"
                />
              </div>

              <button
                type="button"
                onClick={addText}
                className="w-full rounded-lg bg-black px-4 py-3 font-semibold text-white hover:bg-gray-800"
              >
                Add Text
              </button>

              <button
                type="button"
                onClick={addImage}
                className="w-full rounded-lg border border-gray-300 px-4 py-3 font-semibold text-gray-800 hover:bg-gray-100"
              >
                Add Image
              </button>

              <button
                type="button"
                onClick={deleteSelected}
                className="w-full rounded-lg border border-red-200 px-4 py-3 font-semibold text-red-600 hover:bg-red-50"
              >
                Delete Selected
              </button>

              <button
                type="button"
                onClick={clearCanvas}
                className="w-full rounded-lg border border-gray-300 px-4 py-3 font-semibold text-gray-700 hover:bg-gray-100"
              >
                Clear Canvas
              </button>

              <button
                type="button"
                onClick={exportDesign}
                className="w-full rounded-lg border border-gray-300 px-4 py-3 font-semibold text-gray-700 hover:bg-gray-100"
              >
                Export JSON
              </button>
            </div>
          </section>

          {/* Canvas workspace */}
          <section className="rounded-2xl bg-white p-5 shadow-sm">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-gray-900">
                Design Canvas
              </h2>

              <span className="text-sm text-gray-500">
                650 × 450 px
              </span>
            </div>

            {loadingDesign && (
              <p className="mb-4 text-center text-sm text-gray-500">
                Loading your saved design...
              </p>
            )}

            <div className="overflow-x-auto rounded-xl border border-gray-200 bg-gray-50 p-3">
              <div className="mx-auto w-fit">
                <canvas ref={canvasElement} />
              </div>
            </div>

            {message && (
              <div
                role="status"
                className={`mt-5 rounded-lg p-4 text-sm ${
                  messageType === "success"
                    ? "bg-green-50 text-green-700"
                    : "bg-red-50 text-red-700"
                }`}
              >
                {message}
              </div>
            )}

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={saveDesign}
                disabled={saving || loadingDesign}
                className="rounded-lg bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Design"}
              </button>

              <button
                type="button"
                onClick={addToCart}
                disabled={saving || loadingDesign}
                className="rounded-lg bg-black px-6 py-3 font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
              >
                Add to Cart
              </button>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
