import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const grid = document.getElementById("productGrid");
const status = document.getElementById("storeStatus");

const FALLBACK_PRODUCT = {
  name: "Barakahh Printed T-Shirt",
  category: "TS",
  price: 499,
  status: "Active",
  description: "Black / White · Multiple sizes",
  photos: ["product-white.jpg"],
  variants: {}
};

function formatPrice(value) {
  const price = Number(value || 0);
  return "₹" + price.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function availableVariants(product) {
  const available = [];
  const variants = product.variants || {};

  Object.entries(variants).forEach(([colour, sizes]) => {
    Object.entries(sizes || {}).forEach(([size, stock]) => {
      if (Number(stock || 0) > 0) {
        available.push(`${colour} · ${size}`);
      }
    });
  });

  return available;
}

function productCard(product) {
  const card = document.createElement("article");
  card.className = "store-card";

  const photo = Array.isArray(product.photos) ? product.photos[0] : "";
  const image = document.createElement("img");
  image.className = "store-card-image";
  image.src = photo || "product-white.jpg";
  image.alt = product.name || "Barakahh product";
  image.loading = "lazy";
  image.addEventListener("error", () => {
    if (!image.src.endsWith("product-white.jpg")) {
      image.src = "product-white.jpg";
    }
  });
  card.append(image);

  const body = document.createElement("div");
  body.className = "store-card-body";

  const category = document.createElement("p");
  category.className = "eyebrow";
  category.textContent = product.category === "HD" ? "HOODIE" : "T-SHIRT";
  body.append(category);

  const name = document.createElement("h3");
  name.textContent = product.name || "Untitled product";
  body.append(name);

  if (product.description) {
    const description = document.createElement("p");
    description.className = "muted";
    description.textContent = product.description;
    body.append(description);
  }

  const price = document.createElement("p");
  price.className = "store-price";
  price.textContent = formatPrice(product.price);
  body.append(price);

  const variants = availableVariants(product);
  const hasVariantData = Object.keys(product.variants || {}).length > 0;
  const soldOut =
    product.status === "Out of Stock" || (hasVariantData && variants.length === 0);

  if (variants.length) {
    const list = document.createElement("ul");
    list.className = "variant-chips";
    list.setAttribute("aria-label", "Available colours and sizes");

    variants.forEach((variant) => {
      const chip = document.createElement("li");
      chip.textContent = variant;
      list.append(chip);
    });

    body.append(list);
  }

  const availability = document.createElement("p");
  availability.className = soldOut ? "store-availability zero" : "store-availability ok";
  availability.textContent = soldOut ? "Out of stock" : "Available";
  body.append(availability);

  card.append(body);
  return card;
}

function render(products, message) {
  grid.replaceChildren(...products.map(productCard));
  status.textContent = message;
}

try {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  onSnapshot(
    collection(db, "products"),
    (snapshot) => {
      const products = snapshot.docs
        .map((doc) => ({ id: doc.id, ...doc.data() }))
        .filter((product) => product.status !== "Hidden")
        .sort((a, b) =>
          String(a.name || "").localeCompare(String(b.name || ""))
        );

      if (!products.length) {
        render([FALLBACK_PRODUCT], "New products are coming soon.");
        return;
      }

      render(products, "");
    },
    (error) => {
      console.error("Could not load products:", error);
      render(
        [FALLBACK_PRODUCT],
        "Showing our featured product. Latest products could not be loaded."
      );
    }
  );
} catch (error) {
  console.error("Could not start the storefront:", error);
  render(
    [FALLBACK_PRODUCT],
    "Showing our featured product. Latest products could not be loaded."
  );
}
