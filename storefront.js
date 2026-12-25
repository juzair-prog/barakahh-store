import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  onSnapshot,
  query,
  where,
  getDocs,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const grid = document.getElementById("productGrid");
const status = document.getElementById("storeStatus");
const accountButton = document.getElementById("accountButton");
const cartButton = document.getElementById("cartButton");
const stickyCheckout = document.getElementById("stickyCheckout");
const toast = document.getElementById("storeToast");

const authPanel = document.getElementById("authPanel");
const accountPanel = document.getElementById("accountPanel");
const cartPanel = document.getElementById("cartPanel");
const authForm = document.getElementById("authForm");
const authHeading = document.getElementById("authHeading");
const authNameField = document.getElementById("authNameField");
const authName = document.getElementById("authName");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authSubmit = document.getElementById("authSubmit");
const authMessage = document.getElementById("authMessage");
const loginTab = document.getElementById("loginTab");
const signupTab = document.getElementById("signupTab");
const forgotPassword = document.getElementById("forgotPassword");

const accountDetails = document.getElementById("accountDetails");
const myOrders = document.getElementById("myOrders");
const signOutButton = document.getElementById("signOutButton");

const cartItemsBox = document.getElementById("cartItems");
const cartEmpty = document.getElementById("cartEmpty");
const cartTotal = document.getElementById("cartTotal");
const checkoutForm = document.getElementById("checkoutForm");
const checkoutName = document.getElementById("checkoutName");
const checkoutPhone = document.getElementById("checkoutPhone");
const checkoutAddress = document.getElementById("checkoutAddress");
const checkoutPayment = document.getElementById("checkoutPayment");
const placeOrderButton = document.getElementById("placeOrderButton");
const checkoutMessage = document.getElementById("checkoutMessage");

const FALLBACK_PRODUCT = {
  id: "featured-printed-t-shirt",
  name: "Barakahh Printed T-Shirt",
  category: "TS",
  price: 499,
  status: "Active",
  description: "Black / White · Multiple sizes",
  photos: ["product-white.jpg"],
  variants: {
    Black: { S: 10, M: 10, L: 10, XL: 10 },
    White: { S: 10, M: 10, L: 10, XL: 10 }
  },
  isFallback: true
};

let currentUser = null;
let authMode = "login";
let pendingCheckout = false;
let productsById = new Map();
let cart = loadCart();
let toastTimer = null;

function formatPrice(value) {
  const price = Number(value || 0);
  return "₹" + price.toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

function showToast(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, 2600);
}

function openPanel(panel) {
  panel.hidden = false;
  document.body.classList.add("panel-open");
  panel.querySelector("input, select, textarea, button")?.focus();
}

function closePanel(panel) {
  panel.hidden = true;
  if (authPanel.hidden && accountPanel.hidden && cartPanel.hidden) {
    document.body.classList.remove("panel-open");
  }
}

document.querySelectorAll("[data-close-panel]").forEach((button) => {
  button.addEventListener("click", () => {
    closePanel(document.getElementById(button.dataset.closePanel));
  });
});

[authPanel, accountPanel, cartPanel].forEach((panel) => {
  panel.addEventListener("click", (event) => {
    if (event.target === panel) closePanel(panel);
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  [authPanel, accountPanel, cartPanel].forEach(closePanel);
});

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem("barakahhCart") || "[]");
    return Array.isArray(saved) ? saved.filter((item) => item && item.key) : [];
  } catch {
    return [];
  }
}

function saveCart() {
  localStorage.setItem("barakahhCart", JSON.stringify(cart));
}

function cartCount() {
  return cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
}

function cartAmount() {
  return cart.reduce(
    (sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0),
    0
  );
}

function availableVariants(product) {
  const available = [];
  const variants = product.variants || {};

  Object.entries(variants).forEach(([colour, sizes]) => {
    Object.entries(sizes || {}).forEach(([size, stock]) => {
      const stockNumber = Number(stock || 0);
      if (stockNumber > 0) {
        available.push({
          colour,
          size,
          stock: stockNumber,
          label: `${colour} · ${size}`
        });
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

  let variantSelect = null;
  if (variants.length) {
    const label = document.createElement("label");
    label.className = "variant-label";
    label.textContent = "Colour & size";

    variantSelect = document.createElement("select");
    variantSelect.className = "variant-select";
    variants.forEach((variant, index) => {
      const option = document.createElement("option");
      option.value = String(index);
      option.textContent = variant.label;
      variantSelect.append(option);
    });

    label.append(variantSelect);
    body.append(label);
  }

  const availability = document.createElement("p");
  availability.className = soldOut ? "store-availability zero" : "store-availability ok";
  availability.textContent = soldOut ? "Out of stock" : "Available";
  body.append(availability);

  const actions = document.createElement("div");
  actions.className = "product-actions";

  const addButton = document.createElement("button");
  addButton.type = "button";
  addButton.textContent = "Add to Cart";
  addButton.disabled = soldOut;

  const buyButton = document.createElement("button");
  buyButton.type = "button";
  buyButton.className = "button";
  buyButton.textContent = "Buy Now";
  buyButton.disabled = soldOut;

  const selectedVariant = () =>
    variants.length ? variants[Number(variantSelect?.value || 0)] : null;

  addButton.addEventListener("click", () => {
    addToCart(product, selectedVariant());
    showToast("Added to cart.");
  });

  buyButton.addEventListener("click", () => {
    addToCart(product, selectedVariant());
    openCart();
  });

  actions.append(addButton, buyButton);
  body.append(actions);
  card.append(body);
  return card;
}

function renderProducts(products, message) {
  productsById = new Map(products.map((product) => [product.id, product]));
  grid.replaceChildren(...products.map(productCard));
  status.textContent = message;
}

function addToCart(product, variant) {
  const colour = variant?.colour || "";
  const size = variant?.size || "";
  const key = `${product.id}|${colour}|${size}`;
  const existing = cart.find((item) => item.key === key);
  const maxStock = variant?.stock || 99;

  if (existing) {
    existing.quantity = Math.min(maxStock, Number(existing.quantity || 1) + 1);
    existing.price = Number(product.price || 0);
    existing.name = product.name || "Barakahh product";
    existing.maxStock = maxStock;
  } else {
    cart.push({
      key,
      productId: product.id,
      name: product.name || "Barakahh product",
      price: Number(product.price || 0),
      photo: Array.isArray(product.photos) ? product.photos[0] || "" : "",
      colour,
      size,
      quantity: 1,
      maxStock
    });
  }

  saveCart();
  renderCart();
}

function renderCart() {
  const count = cartCount();
  const amount = cartAmount();

  cartButton.textContent = `Cart (${count})`;
  cartTotal.textContent = formatPrice(amount);
  cartEmpty.hidden = cart.length > 0;
  checkoutForm.hidden = cart.length === 0;
  stickyCheckout.hidden = cart.length === 0;
  stickyCheckout.textContent = `Checkout · ${formatPrice(amount)}`;

  cartItemsBox.replaceChildren(
    ...cart.map((item) => {
      const row = document.createElement("article");
      row.className = "cart-item";

      const image = document.createElement("img");
      image.src = item.photo || "product-white.jpg";
      image.alt = item.name;
      image.addEventListener("error", () => {
        if (!image.src.endsWith("product-white.jpg")) image.src = "product-white.jpg";
      });

      const details = document.createElement("div");
      details.className = "cart-item-details";

      const name = document.createElement("strong");
      name.textContent = item.name;

      const variant = document.createElement("span");
      variant.className = "muted";
      variant.textContent = [item.colour, item.size].filter(Boolean).join(" · ") || "Standard";

      const price = document.createElement("span");
      price.textContent = formatPrice(Number(item.price || 0) * Number(item.quantity || 1));

      details.append(name, variant, price);

      const controls = document.createElement("div");
      controls.className = "quantity-controls";

      const decrease = document.createElement("button");
      decrease.type = "button";
      decrease.textContent = "−";
      decrease.setAttribute("aria-label", `Decrease quantity of ${item.name}`);
      decrease.addEventListener("click", () => changeQuantity(item.key, -1));

      const quantity = document.createElement("span");
      quantity.textContent = String(item.quantity);

      const increase = document.createElement("button");
      increase.type = "button";
      increase.textContent = "+";
      increase.setAttribute("aria-label", `Increase quantity of ${item.name}`);
      increase.addEventListener("click", () => changeQuantity(item.key, 1));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "text-button danger";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        cart = cart.filter((cartItem) => cartItem.key !== item.key);
        saveCart();
        renderCart();
      });

      controls.append(decrease, quantity, increase, remove);
      row.append(image, details, controls);
      return row;
    })
  );
}

function changeQuantity(key, change) {
  const item = cart.find((cartItem) => cartItem.key === key);
  if (!item) return;

  item.quantity = Math.max(
    1,
    Math.min(Number(item.maxStock || 99), Number(item.quantity || 1) + change)
  );
  saveCart();
  renderCart();
}

function openCart() {
  renderCart();
  checkoutMessage.textContent = currentUser
    ? ""
    : "Customer login is required before placing the order.";
  openPanel(cartPanel);
}

cartButton.addEventListener("click", openCart);
stickyCheckout.addEventListener("click", openCart);

function setAuthMode(mode) {
  authMode = mode;
  const isSignup = mode === "signup";
  authHeading.textContent = isSignup ? "Create Customer Account" : "Customer Login";
  authNameField.hidden = !isSignup;
  authName.required = isSignup;
  authPassword.autocomplete = isSignup ? "new-password" : "current-password";
  authSubmit.textContent = isSignup ? "Create Account" : "Login";
  loginTab.classList.toggle("active", !isSignup);
  signupTab.classList.toggle("active", isSignup);
  authMessage.textContent = "";
}

loginTab.addEventListener("click", () => setAuthMode("login"));
signupTab.addEventListener("click", () => setAuthMode("signup"));

function openAuth() {
  setAuthMode(authMode);
  openPanel(authPanel);
}

accountButton.addEventListener("click", () => {
  if (currentUser) {
    openAccount();
  } else {
    pendingCheckout = false;
    openAuth();
  }
});

function friendlyAuthError(error) {
  const messages = {
    "auth/email-already-in-use": "This email already has an account. Please login.",
    "auth/invalid-credential": "Invalid email or password.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/weak-password": "Password must be at least 6 characters.",
    "auth/too-many-requests": "Too many attempts. Please try again later.",
    "auth/network-request-failed": "Network problem. Check your internet and try again."
  };
  return messages[error.code] || "Could not complete login. Please try again.";
}

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authSubmit.disabled = true;
  authMessage.textContent = authMode === "signup" ? "Creating account…" : "Logging in…";

  try {
    if (authMode === "signup") {
      const credential = await createUserWithEmailAndPassword(
        auth,
        authEmail.value.trim(),
        authPassword.value
      );
      const displayName = authName.value.trim();
      if (displayName) await updateProfile(credential.user, { displayName });

      try {
        await setDoc(doc(db, "customers", credential.user.uid), {
          uid: credential.user.uid,
          name: displayName,
          email: credential.user.email,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } catch (profileError) {
        console.warn("Customer profile could not be saved yet:", profileError);
      }
    } else {
      await signInWithEmailAndPassword(
        auth,
        authEmail.value.trim(),
        authPassword.value
      );
    }

    authPassword.value = "";
    closePanel(authPanel);
    showToast("Login successful.");

    if (pendingCheckout) {
      pendingCheckout = false;
      openCart();
    }
  } catch (error) {
    console.error(error);
    authMessage.textContent = friendlyAuthError(error);
  } finally {
    authSubmit.disabled = false;
  }
});

forgotPassword.addEventListener("click", async () => {
  const email = authEmail.value.trim();
  if (!email) {
    authMessage.textContent = "Enter your email first, then tap Forgot password.";
    authEmail.focus();
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);
    authMessage.textContent = "Password reset email sent.";
  } catch (error) {
    console.error(error);
    authMessage.textContent = friendlyAuthError(error);
  }
});

async function loadMyOrders() {
  if (!currentUser) return;
  myOrders.innerHTML = '<p class="muted">Loading orders…</p>';

  try {
    const snapshot = await getDocs(
      query(collection(db, "orders"), where("customerUid", "==", currentUser.uid))
    );
    const orders = snapshot.docs
      .map((orderDoc) => ({ id: orderDoc.id, ...orderDoc.data() }))
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() || 0;
        const bTime = b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      });

    if (!orders.length) {
      myOrders.innerHTML = '<p class="muted">No orders yet.</p>';
      return;
    }

    myOrders.replaceChildren(
      ...orders.map((order) => {
        const card = document.createElement("article");
        card.className = "my-order-card";

        const title = document.createElement("strong");
        title.textContent = order.orderId || order.id;

        const details = document.createElement("p");
        details.className = "muted";
        details.textContent =
          `${order.product || "Barakahh order"} · ${formatPrice(order.amount)} · ` +
          `${order.payment || ""} · ${order.status || "Confirmed"}`;

        card.append(title, details);
        return card;
      })
    );
  } catch (error) {
    console.error(error);
    myOrders.innerHTML =
      '<p class="muted">Orders could not be loaded yet. The updated Firestore rules may still need to be published.</p>';
  }
}

function openAccount() {
  if (!currentUser) return;
  accountDetails.textContent =
    `${currentUser.displayName || "Customer"} · ${currentUser.email || ""}`;
  openPanel(accountPanel);
  loadMyOrders();
}

signOutButton.addEventListener("click", async () => {
  await signOut(auth);
  closePanel(accountPanel);
  showToast("Signed out.");
});

onAuthStateChanged(auth, (user) => {
  currentUser = user;
  accountButton.textContent = user
    ? `Account: ${(user.displayName || user.email || "Customer").split(" ")[0]}`
    : "Customer Login";

  if (user?.displayName && !checkoutName.value) {
    checkoutName.value = user.displayName;
  }
  if (!cartPanel.hidden) {
    checkoutMessage.textContent = user
      ? ""
      : "Customer login is required before placing the order.";
  }
});

function makeOrderId() {
  const timePart = Date.now().toString(36).toUpperCase();
  const randomPart = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BKR-WEB-${timePart}-${randomPart}`;
}

function validateCartAgainstProducts() {
  for (const item of cart) {
    const product = productsById.get(item.productId);
    if (!product || product.isFallback) continue;

    if (product.status === "Hidden" || product.status === "Out of Stock") {
      throw new Error(`${item.name} is no longer available.`);
    }

    item.name = product.name || item.name;
    item.price = Number(product.price || 0);

    if (item.colour || item.size) {
      const stock = Number(product.variants?.[item.colour]?.[item.size] || 0);
      if (stock < item.quantity) {
        throw new Error(
          `Only ${stock} left for ${item.name} (${item.colour} · ${item.size}).`
        );
      }
      item.maxStock = stock;
    }
  }
}

checkoutForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!cart.length) {
    checkoutMessage.textContent = "Your cart is empty.";
    return;
  }

  if (!currentUser) {
    pendingCheckout = true;
    checkoutMessage.textContent = "Please login first. Your cart is saved.";
    closePanel(cartPanel);
    openAuth();
    return;
  }

  const phoneDigits = checkoutPhone.value.replace(/\D/g, "");
  if (phoneDigits.length < 10) {
    checkoutMessage.textContent = "Enter a valid phone / WhatsApp number.";
    checkoutPhone.focus();
    return;
  }

  placeOrderButton.disabled = true;
  placeOrderButton.textContent = "Placing Order…";
  checkoutMessage.textContent = "";

  try {
    validateCartAgainstProducts();
    saveCart();
    renderCart();

    const orderId = makeOrderId();
    const totalQuantity = cartCount();
    const amount = cartAmount();
    const items = cart.map((item) => ({
      productId: item.productId,
      name: item.name,
      colour: item.colour,
      size: item.size,
      quantity: Number(item.quantity),
      price: Number(item.price),
      total: Number(item.price) * Number(item.quantity)
    }));

    await setDoc(doc(db, "orders", orderId), {
      orderId,
      source: "website",
      customerUid: currentUser.uid,
      customerEmail: currentUser.email || "",
      customer: checkoutName.value.trim(),
      phone: checkoutPhone.value.trim(),
      product: items.map((item) => item.name).join(", "),
      size: items.map((item) => item.size || "-").join(", "),
      colour: items.map((item) => item.colour || "-").join(", "),
      quantity: totalQuantity,
      amount,
      payment: checkoutPayment.value,
      address: checkoutAddress.value.trim(),
      status: "Confirmed",
      trackingId: "",
      items,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: currentUser.email || currentUser.uid
    });

    cart = [];
    saveCart();
    renderCart();
    checkoutForm.reset();
    if (currentUser.displayName) checkoutName.value = currentUser.displayName;
    checkoutMessage.textContent =
      `Order placed successfully. Your order ID is ${orderId}.`;
    showToast(`Order ${orderId} placed.`);
  } catch (error) {
    console.error(error);
    checkoutMessage.textContent =
      error.code === "permission-denied"
        ? "Checkout is not enabled yet. The store admin must publish the updated Firestore rules."
        : error.message || "Order could not be placed. Please try again.";
  } finally {
    placeOrderButton.disabled = false;
    placeOrderButton.textContent = "Place Order / Checkout";
  }
});

renderCart();

try {
  onSnapshot(
    collection(db, "products"),
    (snapshot) => {
      const products = snapshot.docs
        .map((productDoc) => ({ id: productDoc.id, ...productDoc.data() }))
        .filter((product) => product.status !== "Hidden")
        .sort((a, b) =>
          String(a.name || "").localeCompare(String(b.name || ""))
        );

      if (!products.length) {
        renderProducts([FALLBACK_PRODUCT], "New products are coming soon.");
        return;
      }

      renderProducts(products, "");
    },
    (error) => {
      console.error("Could not load products:", error);
      renderProducts(
        [FALLBACK_PRODUCT],
        "Showing our featured product. Latest products could not be loaded."
      );
    }
  );
} catch (error) {
  console.error("Could not start the storefront:", error);
  renderProducts(
    [FALLBACK_PRODUCT],
    "Showing our featured product. Latest products could not be loaded."
  );
}
