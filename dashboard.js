import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore, collection, doc, onSnapshot, runTransaction,
  updateDoc, deleteDoc, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const status = document.getElementById("status");
const orderCount = document.getElementById("orderCount");
const manualCount = document.getElementById("manualCount");
const lastOrder = document.getElementById("lastOrder");
const manualOrderForm = document.getElementById("manualOrderForm");
const formMessage = document.getElementById("formMessage");
const ordersList = document.getElementById("ordersList");
const orderHistoryList = document.getElementById("orderHistoryList");
const logoutButton = document.getElementById("logout");

let currentUser = null;
let allOrders = [];

const ADMIN_EMAIL = "kmuhammedjuzair@gmail.com";

onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "admin.html";
    return;
  }

  if (user.email !== ADMIN_EMAIL) {
    status.textContent =
      "This is a customer account. Customer login is available on the storefront.";
    ordersList.innerHTML =
      `<p class="muted">Admin access is restricted to the store owner.</p>`;
    return;
  }

  currentUser = user;
  status.textContent = `Signed in as ${user.email}`;
  startOrdersListener();
});

function startOrdersListener() {
  onSnapshot(collection(db, "orders"), (snapshot) => {
    allOrders = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));

    allOrders.sort((a, b) => {
      const at = a.createdAt?.toMillis?.() || 0;
      const bt = b.createdAt?.toMillis?.() || 0;
      return bt - at;
    });

    updateStats();
    renderOrders();
    renderOrderHistory();
    renderDashboardRecentOrders();
window.dispatchEvent(
  new CustomEvent("barakahh:orders-updated", {
    detail: allOrders
  })
);
  }, (error) => {
    console.error(error);
    ordersList.innerHTML =
      `<p class="muted">Unable to load orders. Check Firestore rules.</p>`;
  });
}

function updateStats() {
  orderCount.textContent = allOrders.length;

  manualCount.textContent =
    allOrders.filter((order) => order.source === "manual").length;

  lastOrder.textContent =
    allOrders.length
      ? (allOrders[0].orderId || allOrders[0].id)
      : "—";
}

function renderDashboardRecentOrders() {
  const container = document.getElementById("recentOrdersList");
  if (!container) return;

  container.replaceChildren();

  const recent = allOrders.slice(0, 3);

  if (!recent.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No orders yet.";
    container.appendChild(empty);
    return;
  }

  recent.forEach((order) => {
    const row = document.createElement("div");
    row.className = "recent-order-row";

    const orderId = document.createElement("span");
    orderId.className = "recent-order-id";
    orderId.textContent = order.orderId || order.id;

    const time = document.createElement("span");
    time.className = "recent-order-time";
    const date = order.createdAt?.toDate?.();

    time.textContent = date
      ? date.toLocaleString("en-IN", {
          day: "numeric",
          month: "short",
          hour: "numeric",
          minute: "2-digit"
        })
      : "Time unavailable";

    const status = document.createElement("span");
    status.className = "recent-order-status";
    if (order.status === "Packed") {
      status.classList.add("packed");
    }
    status.textContent = order.status || "Pending";

    row.append(orderId, time, status);
    container.appendChild(row);
  });
}

document.getElementById("viewAllRecentOrders")
  ?.addEventListener("click", () => {
    if (typeof window.applyAdminSection === "function") {
      window.applyAdminSection("manage");
    }
  });
const localOrderCheckbox = document.getElementById("localOrder");
const addressInput = document.getElementById("address");

localOrderCheckbox.addEventListener("change", () => {
  addressField.style.display = localOrderCheckbox.checked ? "none" : "";
  addressInput.required = !localOrderCheckbox.checked;

  if (localOrderCheckbox.checked) {
    addressInput.value = "";
  }
});
manualOrderForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser) {
    formMessage.textContent = "Please sign in again.";
    return;
  }

  const saveButton = document.getElementById("saveOrder");

  saveButton.disabled = true;
  saveButton.textContent = "Creating Order…";
  formMessage.textContent = "";

  const customer = document.getElementById("customer").value.trim();
  const phone = document.getElementById("phone").value.trim();
  const product = document.getElementById("product").value.trim();
  const size = document.getElementById("size").value;
  const colour = document.getElementById("colour").value;
  const quantity = Number(document.getElementById("quantity").value);
  const amount = Number(document.getElementById("amount").value);
  const payment = document.getElementById("payment").value;
  const localOrder = document.getElementById("localOrder").checked;
  const addressField = document.getElementById("addressField");
  const address = localOrder ? "" : document.getElementById("address").value.trim(); 

  try {
    const counterRef = doc(db, "settings", "orderCounter");
    let newOrderId = "";

    await runTransaction(db, async (transaction) => {
      const counterSnap = await transaction.get(counterRef);

      const lastNumber = counterSnap.exists()
        ? Number(counterSnap.data().lastNumber || 51)
        : 51;

      const nextNumber = lastNumber + 1;
      newOrderId = `BKR${String(nextNumber).padStart(5, "0")}`;

      transaction.set(
        counterRef,
        {
          lastNumber: nextNumber,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      transaction.set(doc(db, "orders", newOrderId), {
        orderId: newOrderId,
        source: "manual",
        customer,
        phone,
        product,
        size,
        colour,
        quantity,
        amount,
        payment,
        address,
        status: "Confirmed",
        trackingId: "",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: currentUser.email
      });
    });

    formMessage.textContent =
      `Order ${newOrderId} created successfully.`;

    manualOrderForm.reset();
    document.getElementById("product").value =
      "Barakahh Printed T-Shirt";
    document.getElementById("quantity").value = "1";
    document.getElementById("amount").value = "499";
    document.getElementById("localOrder").checked = false;
    document.getElementById("addressField").style.display = "";
    document.getElementById("address").required = true;
  } catch (error) {
    console.error(error);
    formMessage.textContent =
      "Order could not be created. Check Firestore rules.";
  }

  saveButton.disabled = false;
  saveButton.textContent = "Create Manual Order";
});

/*
  RECENT ORDERS

  Only Confirmed and Packed orders stay here.

  Shipped and Local Delivery move immediately to Order History.
  Delivered and Cancelled are also kept out of Recent Orders.
*/
function renderOrders() {
  const activeOrders = allOrders.filter(
    (order) =>
      order.status === "Confirmed" ||
      order.status === "Packed"
  );

  if (!activeOrders.length) {
    ordersList.innerHTML =
      `<p class="muted">No active orders.</p>`;
    return;
  }

  ordersList.innerHTML = "";

  activeOrders.slice(0, 20).forEach((order) => {
    const card = document.createElement("div");
    card.className = "order-card";

    const title = document.createElement("h3");
    title.textContent = order.orderId || order.id;

    const customer = document.createElement("p");
    customer.textContent =
      `${order.customer || "Customer"} • ${order.phone || ""}`;

    const product = document.createElement("p");
    product.textContent =
      `${order.product || ""} • Size: ${order.size || "-"} • ${order.colour || "-"}`;

    const amount = document.createElement("p");
    amount.textContent =
      `₹${order.amount || 0} • Qty: ${order.quantity || 1}`;

    const statusLabel = document.createElement("label");
    statusLabel.textContent = "Status";

    const statusSelect = document.createElement("select");

    ["Confirmed", "Packed", "Local Delivery", "Shipped", "Delivered", "Cancelled"]
      .forEach((value) => {
        const option = document.createElement("option");
        option.value = value;
        option.textContent = value;
        option.selected = order.status === value;
        statusSelect.appendChild(option);
      });

    const trackingLabel = document.createElement("label");
    trackingLabel.textContent = "Tracking ID";

    const trackingInput = document.createElement("input");
    trackingInput.type = "text";
    trackingInput.placeholder = "Tracking ID";
    trackingInput.value = order.trackingId || "";

    function syncTrackingVisibility() {
      const needsTracking = statusSelect.value === "Shipped";

      trackingLabel.style.display =
        needsTracking ? "" : "none";

      trackingInput.style.display =
        needsTracking ? "" : "none";
    }

    statusSelect.addEventListener(
      "change",
      syncTrackingVisibility
    );

    syncTrackingVisibility();

    const saveButton = document.createElement("button");
    saveButton.className = "button";
    saveButton.textContent = "Save Update";

    saveButton.addEventListener("click", async () => {
      const newStatus = statusSelect.value;
      const trackingId = trackingInput.value.trim();

      if (newStatus === "Shipped" && !trackingId) {
        alert(
          "Tracking ID is required when the order is Shipped."
        );
        trackingInput.focus();
        return;
      }

      saveButton.disabled = true;
      saveButton.textContent = "Saving…";

      try {
        await updateDoc(
          doc(db, "orders", order.id),
          {
            status: newStatus,
            trackingId:
              newStatus === "Shipped"
                ? trackingId
                : "",
            updatedAt: serverTimestamp()
          }
        );

        saveButton.textContent = "Saved ✓";
      } catch (error) {
        console.error(error);
        saveButton.textContent = "Error";
        saveButton.disabled = false;
      }
    });

    const deleteButton = document.createElement("button");
    deleteButton.className = "button button-delete";
    deleteButton.textContent = "Delete Order";

    deleteButton.addEventListener("click", async () => {
      const number = order.orderId || order.id;

      if (!window.confirm(
        `Delete order ${number}? This cannot be undone.`
      )) {
        return;
      }

      deleteButton.disabled = true;
      deleteButton.textContent = "Deleting…";

      try {
        await deleteDoc(
          doc(db, "orders", order.id)
        );
      } catch (error) {
        console.error(error);
        deleteButton.textContent = "Delete Error";
        deleteButton.disabled = false;
      }
    });

    statusLabel.appendChild(statusSelect);

    card.append(
      title,
      customer,
      product,
      amount,
      statusLabel,
      trackingLabel,
      trackingInput,
      saveButton,
      deleteButton
    );

    ordersList.appendChild(card);
  });
}

/*
  ORDER HISTORY

  Shipped and Local Delivery orders appear here immediately.
  Local Delivery shows only a Delivered action.
  Delivered orders are locked and show only "✓ Completed".
  Cancelled orders remain in history and can still be edited/deleted.
*/

function renderOrderHistory() {
  if (!orderHistoryList) return;

  orderHistoryList.replaceChildren();

  const historyOrders = allOrders.filter((order) =>
    ["Shipped", "Local Delivery", "Delivered", "Cancelled"]
      .includes(order.status)
  );

  if (!historyOrders.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No order history yet.";
    orderHistoryList.appendChild(empty);
    return;
  }

  const table = document.createElement("div");
  table.className = "order-history-table";

  const headings = [
    "Order ID",
    "Customer",
    "Product",
    "Amount",
    "Payment",
    "Status",
    "Actions"
  ];

  const header = document.createElement("div");
  header.className = "order-history-header";

  headings.forEach((label) => {
    const cell = document.createElement("div");
    cell.className = "order-history-heading";
    cell.textContent = label;
    header.appendChild(cell);
  });

  table.appendChild(header);

  historyOrders.forEach((order) => {
    const card = document.createElement("div");
    card.className = "order-history-row";

    function addCell(label, value, className = "") {
      const cell = document.createElement("div");
      cell.className = `order-history-cell ${className}`.trim();
      cell.dataset.label = label;

      const text = document.createElement("span");
      text.className = "order-history-value";
      text.textContent =
        value == null || value === "" ? "-" : String(value);

      cell.appendChild(text);
      card.appendChild(cell);
      return cell;
    }

    addCell("Order ID", order.orderId || order.id);
    addCell("Customer", order.customer);
    addCell(
      "Product",
      `${order.product || "-"} (${order.size || "-"}, ${order.colour || "-"})`
    );
    addCell("Amount", `₹${order.amount || 0}`, "history-amount");
    addCell("Payment", order.payment);

    const statusCell = addCell(
      "Status",
      order.status || "Confirmed",
      "history-status"
    );

    statusCell.querySelector(".order-history-value")
      .classList.add("status-badge");

    const actionsCell = document.createElement("div");
    actionsCell.className =
      "order-history-cell order-history-actions-cell";
    actionsCell.dataset.label = "Actions";

    const actions = document.createElement("div");
    actions.className = "order-history-actions";

    const status = (order.status || "").toLowerCase();

    if (status === "local delivery") {
      const deliveredButton = document.createElement("button");
      deliveredButton.className = "button";
      deliveredButton.textContent = "Delivered";

      deliveredButton.addEventListener("click", async () => {
        deliveredButton.disabled = true;
        deliveredButton.textContent = "Updating…";

        try {
          await updateDoc(doc(db, "orders", order.id), {
            status: "Delivered",
            trackingId: "",
            updatedAt: serverTimestamp()
          });
        } catch (error) {
          console.error(error);
          deliveredButton.disabled = false;
          deliveredButton.textContent = "Delivered";
          alert("Could not update the order. Please try again.");
        }
      });

      actions.appendChild(deliveredButton);
    } else if (status !== "delivered") {
      const editButton = document.createElement("button");
      editButton.className = "button";
      editButton.textContent = "Edit Order";
      editButton.addEventListener("click", () => {
        startHistoryEdit(card, order);
      });

      const deleteButton = document.createElement("button");
      deleteButton.className = "button button-delete";
      deleteButton.textContent = "Delete Order";
      deleteButton.addEventListener("click", () => {
        deleteHistoryOrder(order, deleteButton);
      });

      actions.append(editButton, deleteButton);
    } else {
      const completed = document.createElement("span");
      completed.className = "order-completed-label";
      completed.textContent = "✓ Completed";
      actions.appendChild(completed);
    }

    actionsCell.appendChild(actions);
    card.appendChild(actionsCell);
    table.appendChild(card);
  });

  orderHistoryList.appendChild(table);
}


function startHistoryEdit(card, order) {
  if (card.dataset.editing === "true") {
    return;
  }

  card.dataset.editing = "true";
  card.innerHTML = "";

  const title = document.createElement("h3");
  title.textContent = order.orderId || order.id;
  card.appendChild(title);

  const editor = document.createElement("div");
  editor.className = "order-history-editor";

  const inputs = {};

  const addInput = (
    labelText,
    type,
    value,
    options = []
  ) => {
    const label = document.createElement("label");
    label.textContent = labelText;

    let input;

    if (type === "textarea") {
      input = document.createElement("textarea");
      input.rows = 3;
      input.value = value || "";
    } else if (type === "select") {
      input = document.createElement("select");

      options.forEach((optionValue) => {
        const option =
          document.createElement("option");

        option.value = optionValue;
        option.textContent = optionValue;
        option.selected =
          optionValue === value;

        input.appendChild(option);
      });
    } else {
      input = document.createElement("input");
      input.type = type;
      input.value = value ?? "";

      if (type === "number") {
        input.min = "1";
      }
    }

    inputs[labelText] = input;
    label.appendChild(input);
    editor.appendChild(label);
  };

  addInput("Customer", "text", order.customer);
  addInput("Phone", "tel", order.phone);
  addInput("Product", "text", order.product);
  addInput(
    "Size",
    "select",
    order.size,
    ["XS", "S", "M", "L", "XL", "XXL"]
  );
  addInput(
    "Colour",
    "select",
    order.colour,
    ["Black", "White"]
  );
  addInput(
    "Quantity",
    "number",
    order.quantity || 1
  );
  addInput(
    "Amount",
    "number",
    order.amount || 0
  );
  addInput(
    "Payment",
    "select",
    order.payment,
    ["COD", "UPI", "Online Payment", "Paid"]
  );
  addInput(
    "Address",
    "textarea",
    order.address
  );
  addInput(
    "Tracking ID",
    "text",
    order.trackingId
  );
  addInput(
    "Status",
    "select",
    order.status || "Confirmed",
    ["Confirmed", "Packed", "Local Delivery", "Shipped", "Delivered", "Cancelled"]
  );

  function syncEditTrackingVisibility() {
    const needsTracking =
      inputs.Status.value === "Shipped";

    inputs["Tracking ID"].parentElement.style.display =
      needsTracking ? "" : "none";
  }

  inputs.Status.addEventListener(
    "change",
    syncEditTrackingVisibility
  );

  syncEditTrackingVisibility();

  const actions = document.createElement("div");
  actions.className =
    "order-history-actions";

  const save = document.createElement("button");
  save.className = "button";
  save.textContent = "Save Edit";

  const cancel = document.createElement("button");
  cancel.className = "button";
  cancel.textContent = "Cancel";

  save.addEventListener("click", async () => {
    const newStatus = inputs.Status.value;
    const trackingId =
      inputs["Tracking ID"].value.trim();

    if (
      newStatus === "Shipped" &&
      !trackingId
    ) {
      alert(
        "Tracking ID is required when the order is Shipped."
      );
      inputs["Tracking ID"].focus();
      return;
    }

    save.disabled = true;
    cancel.disabled = true;
    save.textContent = "Saving…";

    try {
      await updateDoc(
        doc(db, "orders", order.id),
        {
          customer:
            inputs.Customer.value.trim(),
          phone:
            inputs.Phone.value.trim(),
          product:
            inputs.Product.value.trim(),
          size:
            inputs.Size.value,
          colour:
            inputs.Colour.value,
          quantity:
            Number(inputs.Quantity.value),
          amount:
            Number(inputs.Amount.value),
          payment:
            inputs.Payment.value,
          address:
            inputs.Address.value.trim(),
          status:
            newStatus,
          trackingId:
            newStatus === "Shipped"
              ? trackingId
              : "",
          updatedAt:
            serverTimestamp()
        }
      );
    } catch (error) {
      console.error(error);

      alert(
        "Could not update this order. Please try again."
      );

      save.disabled = false;
      cancel.disabled = false;
      save.textContent = "Save Edit";
    }
  });

  cancel.addEventListener(
    "click",
    renderOrderHistory
  );

  actions.append(save, cancel);
  editor.appendChild(actions);
  card.appendChild(editor);
}

async function deleteHistoryOrder(
  order,
  button
) {
  const number =
    order.orderId || order.id;

  if (!window.confirm(
    `Permanently delete order ${number}? ` +
    `This removes it from Order History too. ` +
    `The order number will NOT be reused.`
  )) {
    return;
  }

  button.disabled = true;
  button.textContent = "Deleting…";

  try {
    await deleteDoc(
      doc(db, "orders", order.id)
    );
  } catch (error) {
    console.error(error);

    button.disabled = false;
    button.textContent = "Delete Error";

    alert(
      "Could not delete this order. Please try again."
    );
  }
}

logoutButton.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "admin.html";
});
