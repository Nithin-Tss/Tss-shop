import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AdminSidebar, { TopMessage, AdminHeader } from "@/components/AdminSidebar";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { useCan, useSession } from "@/lib/auth";
import Icon from "@/components/Icons";

const tomorrowISO = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

function formatOrderDateTime(dateString) {
  if (!dateString) return "—";
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;

  const month = date.toLocaleDateString("en-US", { month: "long" });
  const day = date.getDate();
  const year = date.getFullYear();
  const time = date
    .toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toLowerCase();

  return `${month} ${day}, ${year} at ${time}`;
}

function formatDateHeader(dateString) {
  if (!dateString) return "Recent";
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return "Recent";
  return d.toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

function formatTimeOnly(dateString) {
  if (!dateString) return "";
  const d = new Date(dateString);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
}

// apiPost/apiPut/apiPatch return { formError, fieldErrors } on failure, never `.error` — read the
// real server message from there instead of falling straight to a generic fallback string.
function apiErrorMessage(res, fallback) {
  return res.formError || Object.values(res.fieldErrors || {})[0] || fallback;
}

// Order items with quantity still to fulfill (order.quantity minus what every existing
// fulfillment already covers), each with its own `remaining` count for the Fulfill modal.
function remainingFulfillmentLines(order) {
  if (!order) return [];
  const fulfilledByItem = {};
  (order.fulfillments || []).forEach((ful) => {
    (ful.items || []).forEach((fi) => {
      fulfilledByItem[fi.order_item] = (fulfilledByItem[fi.order_item] || 0) + fi.quantity;
    });
  });
  return (order.items || [])
    .map((item) => ({ ...item, remaining: item.quantity - (fulfilledByItem[item.id] || 0) }))
    .filter((item) => item.remaining > 0);
}

// Shipped lines that can still come back: shipped quantity (non-cancelled fulfillments) minus units already returned.
function returnableLines(order) {
  if (!order) return [];
  const shippedByItem = {};
  (order.fulfillments || [])
    .filter((ful) => ful.status !== "cancelled")
    .forEach((ful) => {
      (ful.items || []).forEach((fi) => {
        shippedByItem[fi.order_item] = (shippedByItem[fi.order_item] || 0) + fi.quantity;
      });
    });
  return (order.items || [])
    .map((item) => ({
      ...item,
      returnable: (shippedByItem[item.id] || 0) - (item.returned_quantity || 0),
    }))
    .filter((item) => item.returnable > 0);
}

function formatCurrency(amount, currencyCode = "INR") {
  const num = typeof amount === "number" ? amount : parseFloat(amount || 0);
  if (isNaN(num)) return `${amount || "0.00"} ${currencyCode || ""}`;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: currencyCode || "INR",
    }).format(num);
  } catch {
    return `${currencyCode || ""} ${num.toFixed(2)}`;
  }
}

// Payments that still hold money (gift card ones first: their money goes back on the card before anything else)
function refundablePayments(order) {
  const left = (p) =>
    Number(p.amount) -
    (p.transactions || [])
      .filter((t) => t.transaction_type === "refund" && t.status === "success")
      .reduce((sum, t) => sum + Number(t.amount), 0);
  return (order?.payments || [])
    .filter((p) => ["captured", "paid", "partially_refunded"].includes(p.status))
    .map((p) => ({ ...p, left: left(p) }))
    .filter((p) => p.left > 0)
    .sort((a, b) => (a.provider === "gift_card" ? 0 : 1) - (b.provider === "gift_card" ? 0 : 1));
}

// Order lines with at least one unit still refundable (quantity minus what refund() already recorded).
function refundableLineItems(order) {
  return (order?.items || [])
    .map((item) => ({ ...item, refundable: item.quantity - (item.refunded_quantity || 0) }))
    .filter((item) => item.refundable > 0);
}

// Preview only: the server works out the exact amount with the order's own rounding rules
// (apps.commerce.tax.allocate); this is just what the admin sees while picking a quantity.
function lineUnitPreview(item, quantity) {
  if (!item || !quantity) return 0;
  const perUnit = (Number(item.total) + Number(item.tax_amount)) / item.quantity;
  return perUnit * quantity;
}

function paymentLabel(p) {
  return p.provider === "gift_card" && p.gift_card
    ? `Gift card \u2022\u2022\u2022\u2022${p.gift_card.last4}`
    : (p.provider || "Payment").replace(/_/g, " ");
}

// Why the card can't take a refund right now (null when it can)
function giftCardRefundProblem(p) {
  if (p.provider !== "gift_card" || !p.gift_card) return null;
  if (p.gift_card.status !== "active")
    return "This gift card is deactivated and can't receive a refund.";
  if (p.gift_card.is_expired)
    return "This gift card has expired. Set a new expiry date before refunding to it.";
  return null;
}

export default function AdminOrderDetails() {
  const { id: orderId } = useParams();
  const navigate = useNavigate();
  const session = useSession();
  const storeId = session?.storeId;
  const canManage = useCan("orders.manage");

  const [order, setOrder] = useState(null);
  const [allOrders, setAllOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modals & Popups
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [showFulfillModal, setShowFulfillModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returnQtys, setReturnQtys] = useState({}); // order item id -> quantity to return
  const [returnModalError, setReturnModalError] = useState("");
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [showCustomerMenu, setShowCustomerMenu] = useState(false);
  const [showShippingMenu, setShowShippingMenu] = useState(false);
  const [showBillingMenu, setShowBillingMenu] = useState(false);
  const [addressEdit, setAddressEdit] = useState(null); // { kind: "shipping_address" | "billing_address", form, error }
  const [addressSaving, setAddressSaving] = useState(false);

  // Action feedback
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState("");
  const [actionError, setActionError] = useState("");

  // Notes & Tags
  const [notesInput, setNotesInput] = useState("");
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState("");
  const [isEditingTags, setIsEditingTags] = useState(false);

  // Comments & Timeline
  const [commentInput, setCommentInput] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [customComments, setCustomComments] = useState([]);

  // Form inputs for modals
  const [fulfillMethod, setFulfillMethod] = useState("");
  const [fulfillLines, setFulfillLines] = useState({}); // order_item id -> quantity to fulfill
  const [fulfillCarrier, setFulfillCarrier] = useState("");
  const [fulfillTrackingNumber, setFulfillTrackingNumber] = useState("");
  const [fulfillTrackingUrl, setFulfillTrackingUrl] = useState("");
  // Same reasoning as refundModalError below: the Fulfill modal is a full-screen overlay that sits
  // in front of the page's toast banner, so errors are shown as red text inside the modal instead.
  const [fulfillModalError, setFulfillModalError] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentProvider, setPaymentProvider] = useState("manual");
  const [paymentReference, setPaymentReference] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [refundPaymentId, setRefundPaymentId] = useState("");
  const [restockOnRefund, setRestockOnRefund] = useState(false);
  const [refundItemId, setRefundItemId] = useState(""); // order item id, or "" for a manually typed amount
  const [refundItemQty, setRefundItemQty] = useState(1);
  // The refund modal is a full-screen overlay (z-50) that sits in front of the page's own toast banner,
  // so a backend error set via showErrorToast is never actually seen while the modal stays open on
  // failure. Shown as red text inside the modal instead; cleared on amount/quantity change or close.
  const [refundModalError, setRefundModalError] = useState("");
  const [cancelDestinations, setCancelDestinations] = useState({}); // payment id -> "gift_card" | "original" | "later"
  const [restockOnCancel, setRestockOnCancel] = useState(true);
  const [newExpiry, setNewExpiry] = useState({}); // gift card id -> yyyy-mm-dd typed for an expired card

  const moreMenuRef = useRef(null);

  const showToast = (msg) => {
    setActionMsg(msg);
    setActionError("");
    setTimeout(() => setActionMsg(""), 4000);
  };

  const showErrorToast = (err) => {
    setActionError(err);
    setActionMsg("");
    setTimeout(() => setActionError(""), 5000);
  };

  useEffect(() => {
    function handleClickOutside(e) {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setIsMoreMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch Order details
  const fetchOrderDetails = useCallback(
    async (isSilent = false) => {
      if (!orderId) return;
      if (!isSilent) setLoading(true);
      try {
        const [orderRes, ordersListRes] = await Promise.all([
          apiGet(`/api/v1/orders/${orderId}/`),
          apiGet(`/api/v1/orders/`),
        ]);

        if (orderRes.ok && orderRes.data) {
          setOrder(orderRes.data);
          setError(null);

          // Initialize notes and tags
          const savedNotes =
            localStorage.getItem(`vendra_order_notes_${orderId}`) || orderRes.data.notes || "";
          setNotesInput(savedNotes);

          const savedTags = JSON.parse(
            localStorage.getItem(`vendra_order_tags_${orderId}`) || "null"
          );
          if (Array.isArray(savedTags)) {
            setTags(savedTags);
          } else if (Array.isArray(orderRes.data.tags)) {
            setTags(orderRes.data.tags);
          }

          // Initialize custom comments
          const savedComments = JSON.parse(
            localStorage.getItem(`vendra_order_comments_${orderId}`) || "[]"
          );
          setCustomComments(savedComments);

          // Defaults for modals
          const fin = orderRes.data.financial_summary || {};
          setPaymentAmount(fin.balance_due || orderRes.data.total || "");
          setRefundAmount(fin.gross_paid || orderRes.data.total || "");
          setFulfillMethod(orderRes.data.delivery_method || "Standard Delivery");
        } else {
          setError(orderRes.error || "Order not found or access restricted.");
        }

        if (ordersListRes.ok) {
          const list = Array.isArray(ordersListRes.data)
            ? ordersListRes.data
            : ordersListRes.data?.results || [];
          setAllOrders(list);
        }
      } catch {
        setError("Failed to connect to backend service. Please try again.");
      } finally {
        if (!isSilent) setLoading(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchOrderDetails();
  }, [fetchOrderDetails, storeId]);

  // Next / Previous Order navigation
  const currentIndex = allOrders.findIndex((o) => o.id === orderId);
  const prevOrder = currentIndex > 0 ? allOrders[currentIndex - 1] : null;
  const nextOrder =
    currentIndex >= 0 && currentIndex < allOrders.length - 1 ? allOrders[currentIndex + 1] : null;

  // Actions
  const handleCancelOrder = async () => {
    if (!order) return;
    setActionLoading(true);
    try {
      const refund_destinations = {};
      refundablePayments(order).forEach((p) => {
        refund_destinations[p.id] =
          cancelDestinations[p.id] || (p.provider === "gift_card" ? "gift_card" : "original");
      });
      const res = await apiPost(`/api/v1/orders/${order.id}/cancel/`, {
        refund_destinations,
        restock: restockOnCancel,
      });
      if (res.ok) {
        showToast("Order cancelled successfully.");
        setShowCancelModal(false);
        fetchOrderDetails(true);
      } else {
        showErrorToast(res.error || res.formError || "Failed to cancel order.");
      }
    } catch {
      showErrorToast("Network error cancelling order.");
    } finally {
      setActionLoading(false);
    }
  };

  const saveNewExpiry = async (card) => {
    const day = newExpiry[card.id];
    if (!day) return;
    setActionLoading(true);
    const res = await apiPatch(`/api/v1/gift-cards/${card.id}/`, {
      expires_at: new Date(`${day}T23:59:59`).toISOString(),
    });
    setActionLoading(false);
    if (res.ok) {
      showToast("Expiry date updated.");
      fetchOrderDetails(true);
    } else {
      showErrorToast(res.error || res.formError || "Couldn't update the expiry date.");
    }
  };

  const handleFulfillOrder = async () => {
    if (!order) return;
    setFulfillModalError("");

    const lines = remainingFulfillmentLines(order);
    const items = lines
      .map((item) => ({
        order_item: item.id,
        quantity: Number(fulfillLines[item.id] ?? item.remaining),
      }))
      .filter((line) => line.quantity > 0);
    if (items.length === 0) {
      setFulfillModalError(
        lines.length === 0
          ? "Nothing left to fulfill."
          : "Choose at least one item and quantity to fulfill."
      );
      return;
    }

    setActionLoading(true);
    try {
      const res = await apiPost(`/api/v1/fulfillments/`, {
        order: order.id,
        items,
        delivery_method: fulfillMethod || order.delivery_method || "Standard Delivery",
        ...(fulfillCarrier.trim() ? { carrier: fulfillCarrier.trim() } : {}),
        ...(fulfillTrackingNumber.trim() ? { tracking_number: fulfillTrackingNumber.trim() } : {}),
        ...(fulfillTrackingUrl.trim() ? { tracking_url: fulfillTrackingUrl.trim() } : {}),
      });
      if (res.ok) {
        showToast("Order marked as fulfilled.");
        setShowFulfillModal(false);
        fetchOrderDetails(true);
      } else {
        // Shown inside the modal (see fulfillModalError above) - the modal stays open and a page-level
        // toast here would be covered by it.
        setFulfillModalError(apiErrorMessage(res, "Failed to fulfill order."));
      }
    } catch {
      setFulfillModalError("Error creating fulfillment.");
    } finally {
      setActionLoading(false);
    }
  };

  const openAddressEdit = (kind) => {
    const a = (kind === "billing_address" ? order?.billing_address : order?.shipping_address) || {};
    setAddressEdit({
      kind,
      error: "",
      form: {
        first_name: a.first_name || "",
        last_name: a.last_name || "",
        company: a.company || "",
        address1: a.address1 || a.address_line_1 || "",
        address2: a.address2 || a.address_line_2 || "",
        city: a.city || "",
        state: a.state || a.province || "",
        postal_code: a.postal_code || "",
        country: a.country || "",
        phone: a.phone || "",
      },
    });
  };

  const handleSaveAddress = async () => {
    if (!order || !addressEdit) return;
    const { kind, form } = addressEdit;
    if (!form.address1.trim() || !form.city.trim() || !form.country.trim()) {
      setAddressEdit((p) => ({ ...p, error: "Address line 1, city and country are required." }));
      return;
    }
    setAddressSaving(true);
    try {
      const res = await apiPatch(`/api/v1/orders/${order.id}/address/`, { [kind]: form });
      if (res.ok) {
        setAddressEdit(null);
        showToast(
          kind === "billing_address" ? "Billing address updated." : "Shipping address updated."
        );
        fetchOrderDetails(true);
      } else {
        setAddressEdit((p) => ({ ...p, error: apiErrorMessage(res, "Failed to update address.") }));
      }
    } catch {
      setAddressEdit((p) => ({ ...p, error: "Error updating address." }));
    } finally {
      setAddressSaving(false);
    }
  };

  const handleCollectPayment = async () => {
    if (!order) return;
    setActionLoading(true);
    try {
      const res = await apiPost(`/api/v1/payments/`, {
        order: order.id,
        amount: parseFloat(paymentAmount) || parseFloat(order.total) || 0.01,
        provider: paymentProvider,
        reference: paymentReference,
      });
      if (res.ok) {
        showToast("Payment recorded successfully.");
        setShowPaymentModal(false);
        fetchOrderDetails(true);
      } else {
        showErrorToast(res.error || res.formError || "Failed to record payment.");
      }
    } catch {
      showErrorToast("Error processing payment.");
    } finally {
      setActionLoading(false);
    }
  };

  const openReturnModal = () => {
    setReturnQtys({});
    setReturnModalError("");
    setShowReturnModal(true);
  };

  const handleReturnItems = async () => {
    if (!order) return;
    setReturnModalError("");
    const items = returnableLines(order)
      .map((item) => ({ order_item: item.id, quantity: Number(returnQtys[item.id] || 0) }))
      .filter((line) => line.quantity > 0);
    if (items.length === 0) {
      setReturnModalError("Enter a quantity for at least one item to return.");
      return;
    }
    setActionLoading(true);
    try {
      const res = await apiPost(`/api/v1/orders/${order.id}/return/`, { items });
      if (res.ok) {
        setShowReturnModal(false);
        setReturnQtys({});
        showToast("Items returned and put back in stock.");
        fetchOrderDetails(true);
      } else {
        setReturnModalError(apiErrorMessage(res, res.error || "Failed to return items."));
      }
    } catch {
      setReturnModalError("Error returning items.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleRefundPayment = async () => {
    if (!order) return;
    setRefundModalError("");
    const refundable = refundablePayments(order);
    const validPayment = refundable.find((p) => p.id === refundPaymentId) || refundable[0];
    if (!validPayment) {
      setRefundModalError("No eligible payment found to refund on this order.");
      return;
    }

    const byItem = Boolean(refundItemId);
    if (byItem && (!refundItemQty || refundItemQty < 1)) {
      setRefundModalError("Choose how many units to refund.");
      return;
    }

    setActionLoading(true);
    try {
      const res = await apiPost(`/api/v1/payments/${validPayment.id}/refund/`, {
        ...(byItem
          ? { order_item: refundItemId, quantity: refundItemQty }
          : { amount: parseFloat(refundAmount) || 0 }),
        ...(refundReason ? { reason: refundReason } : {}),
        destination: validPayment.provider === "gift_card" ? "gift_card" : "original",
        restock: restockOnRefund,
      });
      if (res.ok) {
        showToast("Refund processed successfully.");
        setShowRefundModal(false);
        setRestockOnRefund(false);
        setRefundItemId("");
        setRefundItemQty(1);
        fetchOrderDetails(true);
      } else {
        // Shown inside the modal (see refundModalError above) - the modal stays open and a page-level
        // toast here would be covered by it.
        setRefundModalError(apiErrorMessage(res, "Failed to process refund."));
      }
    } catch {
      setRefundModalError("Error submitting refund.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleSaveNotes = () => {
    if (!order) return;
    localStorage.setItem(`vendra_order_notes_${order.id}`, notesInput);
    setShowNotesModal(false);
    showToast("Notes saved.");
  };

  const handleAddTag = () => {
    if (!tagInput.trim() || !order) return;
    const newTags = Array.from(new Set([...tags, tagInput.trim()]));
    setTags(newTags);
    localStorage.setItem(`vendra_order_tags_${order.id}`, JSON.stringify(newTags));
    setTagInput("");
  };

  const handleRemoveTag = (tagToRemove) => {
    if (!order) return;
    const newTags = tags.filter((t) => t !== tagToRemove);
    setTags(newTags);
    localStorage.setItem(`vendra_order_tags_${order.id}`, JSON.stringify(newTags));
  };

  const handlePostComment = () => {
    if (!commentInput.trim() || !order) return;
    setSubmittingComment(true);
    const staffName = session?.user?.name || session?.user?.email || "Staff";
    const initials = staffName
      .split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

    const newComment = {
      id: `comment_${Date.now()}`,
      type: "staff_comment",
      author: staffName,
      initials: initials || "ST",
      title: `${staffName}: ${commentInput.trim()}`,
      description: commentInput.trim(),
      timestamp: new Date().toISOString(),
    };

    const updated = [newComment, ...customComments];
    setCustomComments(updated);
    localStorage.setItem(`vendra_order_comments_${order.id}`, JSON.stringify(updated));
    setCommentInput("");
    setSubmittingComment(false);
    showToast("Comment posted.");
  };

  // Group timeline events (merging backend timeline and custom staff comments)
  const allTimelineEvents = [...customComments, ...(order?.timeline || [])].sort((a, b) => {
    const timeA = new Date(a.timestamp || 0).getTime();
    const timeB = new Date(b.timestamp || 0).getTime();
    return timeB - timeA;
  });

  const groupedTimeline = allTimelineEvents.reduce((acc, ev) => {
    const label = formatDateHeader(ev.timestamp);
    if (!acc[label]) acc[label] = [];
    acc[label].push(ev);
    return acc;
  }, {});

  const userInitials = (session?.user?.name || session?.user?.email || "RC")
    .split(" ")
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Status computation
  const isCancelled = order?.status === "cancelled";
  const isArchived = order?.status === "closed" || order?.status === "archived";
  const isPaid = order?.payment_status === "paid";
  const isPending = order?.payment_status === "pending";
  const isRefunded = order?.payment_status === "refunded";
  const isPartiallyPaid = order?.payment_status === "partially_paid";
  const isPartiallyRefunded = order?.payment_status === "partially_refunded";
  const isFulfilled = order?.fulfillment_status === "fulfilled";
  const isUnfulfilled = order?.fulfillment_status === "unfulfilled" || !order?.fulfillment_status;

  const fin = order?.financial_summary || {
    subtotal: order?.subtotal || "0.00",
    discount_amount: order?.discount_amount || "0.00",
    tax_amount: order?.tax_amount || "0.00",
    shipping_amount: order?.shipping_amount || "0.00",
    total: order?.total || "0.00",
    gross_paid: isPaid ? order?.total || "0.00" : "0.00",
    amount_refunded: isRefunded ? order?.total || "0.00" : "0.00",
    net_payment: isPaid && !isRefunded ? order?.total || "0.00" : "0.00",
    balance_due: isPaid ? "0.00" : order?.total || "0.00",
  };

  const customerObj = order?.customer_details || {
    name: order?.customer_name || "Guest Customer",
    email: order?.customer_email || "",
    phone: "",
    orders_count: 1,
    is_guest: !order?.customer,
  };

  const shippingAddr = order?.shipping_address;
  const billingAddr = order?.billing_address;

  // Determine if this order was placed via test mode
  const isTestOrder =
    order?.channel === "Online Store" ||
    order?.order_number?.toLowerCase().includes("test") ||
    tags.some((t) => t.toLowerCase().includes("test"));

  if (loading) {
    return (
      <div
        className="min-h-screen overflow-x-clip bg-slate-100 text-charcoal-navy"
        style={{ overflowX: "clip" }}
      >
        <AdminHeader />
        <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
          <AdminSidebar />
          <main className="min-w-0 flex-1 px-4 sm:px-8 py-6 max-w-full admin-help-pad">
            <div className="animate-pulse space-y-6">
              <div className="h-6 w-32 bg-slate-200 rounded" />
              <div className="h-10 w-64 bg-slate-200 rounded" />
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  <div className="h-64 bg-white rounded-2xl border border-slate-200" />
                  <div className="h-64 bg-white rounded-2xl border border-slate-200" />
                </div>
                <div className="space-y-6">
                  <div className="h-40 bg-white rounded-2xl border border-slate-200" />
                  <div className="h-40 bg-white rounded-2xl border border-slate-200" />
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div
        className="min-h-screen overflow-x-clip bg-slate-100 text-charcoal-navy"
        style={{ overflowX: "clip" }}
      >
        <AdminHeader />
        <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
          <AdminSidebar />
          <main className="min-w-0 flex-1 px-4 sm:px-8 py-16 flex flex-col items-center justify-center admin-help-pad">
            <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center max-w-md shadow-sm">
              <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center font-bold text-xl mx-auto mb-4">
                !
              </div>
              <h2 className="text-lg font-bold text-slate-900 mb-2">Order Not Available</h2>
              <p className="text-sm text-slate-600 mb-6">{error || "Could not load this order."}</p>
              <Link
                to="/admin/online-store/orders"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-orange-600 text-white text-sm font-semibold hover:bg-orange-600/90 transition"
              >
                <Icon name="arrow-left" className="h-4 w-4" /> Back to Orders
              </Link>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen overflow-x-clip bg-slate-100 text-charcoal-navy"
      style={{ overflowX: "clip" }}
    >
      <AdminHeader />

      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        <AdminSidebar />

        <main className="min-w-0 flex-1 px-4 sm:px-8 py-6 max-w-full admin-help-pad">
          {/* TOAST / ACTION ALERTS */}
          {actionMsg === "Items returned and put back in stock." && (
            <TopMessage kind="success" onClose={() => setActionMsg("")}>
              {actionMsg}
            </TopMessage>
          )}
          {actionMsg && actionMsg !== "Items returned and put back in stock." && (
            <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs border border-emerald-200 flex items-center justify-between shadow-xs">
              <span>{actionMsg}</span>
              <button
                type="button"
                onClick={() => setActionMsg("")}
                className="text-emerald-600 hover:text-emerald-900 font-bold"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>
          )}
          {actionError && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 text-red-800 text-xs border border-red-200 flex items-center justify-between shadow-xs">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError("")}
                className="text-red-600 hover:text-red-900 font-bold"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* 1. TOP HEADER & NAVIGATION */}
          <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              {/* Back Link */}
              <Link
                to="/admin/online-store/orders"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-orange-600 transition mb-2"
              >
                <Icon name="arrow-left" className="h-3.5 w-3.5" /> Orders
              </Link>

              {/* Order Number & Badges */}
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {order.order_number?.startsWith("#")
                    ? order.order_number
                    : `#${order.order_number || order.id?.slice(0, 8)}`}
                </h1>

                {/* Status Badges */}
                {isCancelled && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[rgba(234,88,12,0.08)] text-orange-700 border border-[rgba(234,88,12,0.25)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-700" />
                    Canceled
                  </span>
                )}

                {isPending && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-[rgba(234,88,12,0.08)] text-orange-700 border border-orange-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-700" />
                    Payment pending
                  </span>
                )}

                {isPartiallyPaid && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-700" />
                    Partially paid
                  </span>
                )}

                {isPaid && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-charcoal-navy">
                    <span className="w-1.5 h-1.5 rounded-full bg-charcoal-navy" />
                    Paid
                  </span>
                )}

                {isRefunded && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                    Refunded
                  </span>
                )}

                {isPartiallyRefunded && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                    Partially refunded
                  </span>
                )}

                {!isCancelled && isUnfulfilled && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-600" />
                    Unfulfilled
                  </span>
                )}

                {!isCancelled && isFulfilled && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-charcoal-navy">
                    <span className="w-1.5 h-1.5 rounded-full bg-charcoal-navy" />
                    Fulfilled
                  </span>
                )}

                {isCancelled && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                    <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                    Fulfillment not required
                  </span>
                )}

                {isArchived && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                    Archived
                  </span>
                )}
              </div>

              {/* Subheading: Date and Source */}
              <p className="text-xs text-slate-500 mt-1.5">
                {formatOrderDateTime(order.created_at)} from{" "}
                <span className="text-slate-700 font-medium">
                  {order.source_draft ? "Draft Orders" : order.channel || "Online Store"}
                </span>
              </p>
            </div>

            {/* Top Right Action Buttons */}
            <div className="flex items-center gap-2">
              {/* Refund Button */}
              {Number(fin.gross_paid) > 0 && !isRefunded && (
                <button
                  type="button"
                  onClick={() => {
                    setRestockOnRefund(false);
                    setRefundItemId("");
                    setRefundItemQty(1);
                    setRefundReason("");
                    setRefundModalError("");
                    setShowRefundModal(true);
                  }}
                  className="rounded-lg bg-white border border-slate-200 px-3.5 py-1.5 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Refund
                </button>
              )}

              {/* Return Button */}
              {isFulfilled && !isCancelled && (
                <button
                  type="button"
                  onClick={openReturnModal}
                  className="rounded-lg bg-white border border-slate-200 px-3.5 py-1.5 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  Return
                </button>
              )}

              {/* Edit Button */}
              <button
                type="button"
                onClick={() => setShowNotesModal(true)}
                className="rounded-lg bg-white border border-slate-200 px-3.5 py-1.5 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                Edit
              </button>

              {/* More Actions Dropdown */}
              <div className="relative" ref={moreMenuRef}>
                <button
                  type="button"
                  onClick={() => setIsMoreMenuOpen((prev) => !prev)}
                  className="flex items-center gap-1.5 rounded-lg bg-white border border-slate-200 px-3.5 py-1.5 text-xs sm:text-sm font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                >
                  More actions
                  <Icon name="chevron-down" className="h-3.5 w-3.5" />
                </button>

                {isMoreMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-48 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg z-20 text-xs sm:text-sm">
                    {order.status === "open" && isUnfulfilled && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMoreMenuOpen(false);
                          setRestockOnCancel(true);
                          setShowCancelModal(true);
                        }}
                        className="w-full text-left px-4 py-2 text-red-600 hover:bg-red-50 transition cursor-pointer"
                      >
                        Cancel order
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        setShowEmailModal(true);
                      }}
                      className="w-full text-left px-4 py-2 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    >
                      View confirmation email
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        window.print();
                      }}
                      className="w-full text-left px-4 py-2 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    >
                      Print packing slip
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsMoreMenuOpen(false);
                        showToast("Invoice sent to customer email.");
                      }}
                      className="w-full text-left px-4 py-2 text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    >
                      Send invoice
                    </button>
                  </div>
                )}
              </div>

              {/* Prev / Next Order Chevrons */}
              <div className="flex items-center rounded-lg bg-white border border-slate-200 overflow-hidden ml-1">
                <button
                  type="button"
                  disabled={!prevOrder}
                  onClick={() =>
                    prevOrder && navigate(`/admin/online-store/orders/${prevOrder.id}`)
                  }
                  title={prevOrder ? `Previous: ${prevOrder.order_number}` : "No previous order"}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  <Icon name="arrow-up" className="h-3.5 w-3.5" />
                </button>
                <div className="w-px h-5 bg-slate-200" />
                <button
                  type="button"
                  disabled={!nextOrder}
                  onClick={() =>
                    nextOrder && navigate(`/admin/online-store/orders/${nextOrder.id}`)
                  }
                  title={nextOrder ? `Next: ${nextOrder.order_number}` : "No next order"}
                  className="px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed transition"
                >
                  <Icon name="arrow-down" className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* 2. DYNAMIC MAIN CONTENT: TWO-COLUMN RESPONSIVE LAYOUT */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* LEFT COLUMN: FULFILLMENT, ITEMS, PAYMENT, TIMELINE */}
            <div className="lg:col-span-2 space-y-5">
              {/* TEST ORDER BANNER */}
              {isTestOrder && (
                <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-xs sm:text-sm text-orange-700 shadow-xs">
                  <div className="flex items-start gap-2.5">
                    <span className="font-bold text-base leading-none">!</span>
                    <div>
                      <p className="font-semibold text-slate-900">Test order</p>
                      <p className="mt-0.5 text-slate-700">
                        Your payment gateway was in test mode when this order was created.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* FULFILLMENT SECTION */}
              {isCancelled ? (
                /* CANCELLED / REMOVED SECTION */
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                  <h2 className="text-sm font-semibold text-slate-900 mb-4">Removed</h2>
                  <div className="divide-y divide-slate-100">
                    {(order.items || []).map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="py-3 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          {item.image_url ? (
                            <img
                              src={item.image_url}
                              alt={item.product_name}
                              className="w-12 h-12 object-cover rounded-lg border border-slate-200"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 text-lg">
                              <Icon name="package" className="h-5 w-5" />
                            </div>
                          )}
                          <div>
                            <p className="text-sm font-medium text-slate-800 line-through">
                              {item.product_name}
                            </p>
                            {item.sku && (
                              <p className="text-xs text-slate-400 font-mono">{item.sku}</p>
                            )}
                            {item.variant_title && (
                              <p className="text-xs text-slate-500">{item.variant_title}</p>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm text-slate-600">
                            {formatCurrency(item.unit_price, order.currency_code)} × {item.quantity}
                          </p>
                          <p className="text-sm font-medium text-slate-800">
                            {formatCurrency(item.total, order.currency_code)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                /* ACTIVE ORDERS: FULFILLED OR UNFULFILLED GROUPS */
                <>
                  {/* FULFILLED GROUPS (if any) */}
                  {(order.fulfillments || []).map((ful, fIdx) => (
                    <div
                      key={ful.id || fIdx}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-3">
                        <div className="flex items-center gap-2">
                          <Icon name="check" className="h-3.5 w-3.5" />
                          <h2 className="text-sm font-bold text-slate-900">
                            Fulfilled {order.order_number?.startsWith("#") ? "" : "#"}
                            {order.order_number}-F{fIdx + 1}
                          </h2>
                        </div>
                        <span className="text-xs text-slate-500">
                          {formatOrderDateTime(ful.created_at)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 mb-3">
                        {ful.delivery_method
                          ? `Method: ${ful.delivery_method}`
                          : "Shipping not required"}
                      </p>

                      {ful.tracking && (ful.tracking.carrier || ful.tracking.tracking_number) && (
                        <p className="text-xs text-slate-500 mb-3">
                          Tracking:{" "}
                          {[ful.tracking.carrier, ful.tracking.tracking_number]
                            .filter(Boolean)
                            .join(" · ")}
                          {ful.tracking.tracking_url && (
                            <>
                              {" — "}
                              <a
                                href={ful.tracking.tracking_url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-orange-600 hover:underline"
                              >
                                Track package
                              </a>
                            </>
                          )}
                        </p>
                      )}

                      {/* Items in fulfillment */}
                      <div className="divide-y divide-slate-100">
                        {Array.isArray(ful.items) && ful.items.length > 0 ? (
                          ful.items.map((fi, iIdx) => (
                            <div
                              key={fi.id || iIdx}
                              className="py-2.5 flex items-center justify-between"
                            >
                              <span className="text-sm font-medium text-slate-800">
                                {fi.product_name}
                              </span>
                              <span className="text-xs text-slate-600">Qty: {fi.quantity}</span>
                            </div>
                          ))
                        ) : (
                          <div className="py-2.5 text-xs text-slate-500">
                            All order items fulfilled.
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                  {/* UNFULFILLED GROUP (if items still to fulfill) */}
                  {!isFulfilled && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      {/* Header with Mark as Fulfilled and Create Shipping Label */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                        <div className="flex items-center gap-2.5">
                          <span className="w-5 h-5 rounded-md bg-orange-50 border border-orange-200 text-orange-700 flex items-center justify-center text-xs font-bold">
                            <Icon name="package" className="h-5 w-5" />
                          </span>
                          <h2 className="text-sm font-bold text-slate-900">Unfulfilled</h2>
                        </div>

                        <div className="flex items-center gap-2">
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => {
                                const lines = remainingFulfillmentLines(order);
                                setFulfillLines(
                                  Object.fromEntries(lines.map((item) => [item.id, item.remaining]))
                                );
                                setFulfillCarrier("");
                                setFulfillTrackingNumber("");
                                setFulfillTrackingUrl("");
                                setFulfillModalError("");
                                setShowFulfillModal(true);
                              }}
                              className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                            >
                              Mark as fulfilled
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => showToast("Shipping label created.")}
                            className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600/90 transition cursor-pointer"
                          >
                            Create shipping label
                          </button>
                        </div>
                      </div>

                      {/* Delivery method bar */}
                      <div className="mt-3.5 flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                        <div className="flex items-center gap-2 text-slate-700">
                          <Icon name="truck" className="h-4 w-4" />
                          <span className="font-medium">
                            {order.delivery_method || "Standard Delivery"}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600 font-mono text-[11px]">
                          {order.sales_channel?.name || "ONLINE STORE"}
                        </span>
                      </div>

                      {/* Line Items List */}
                      <div className="divide-y divide-slate-100 mt-4">
                        {(order.items || []).map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className="py-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3">
                              {item.image_url ? (
                                <img
                                  src={item.image_url}
                                  alt={item.product_name}
                                  className="w-12 h-12 object-cover rounded-lg border border-slate-200"
                                />
                              ) : (
                                <div className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 text-lg">
                                  <Icon name="package" className="h-5 w-5" />
                                </div>
                              )}
                              <div>
                                <p className="text-sm font-medium text-slate-800">
                                  {item.product_name}
                                </p>
                                {item.sku && (
                                  <p className="text-xs text-slate-400 font-mono">{item.sku}</p>
                                )}
                                {item.variant_title && (
                                  <p className="text-xs text-slate-500">{item.variant_title}</p>
                                )}
                              </div>
                            </div>
                            <div className="text-right">
                              <p className="text-sm text-slate-600">
                                {formatCurrency(item.unit_price, order.currency_code)} ×{" "}
                                {item.quantity}
                              </p>
                              <p className="text-sm font-medium text-slate-800">
                                {formatCurrency(item.total, order.currency_code)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* PAYMENT & FINANCIAL SUMMARY CARD */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    {isRefunded ? (
                      <Icon name="file" className="h-4 w-4" />
                    ) : isPaid || isPartiallyRefunded ? (
                      <Icon name="check" className="h-3.5 w-3.5" />
                    ) : (
                      <Icon name="clock" className="h-3.5 w-3.5 text-orange-700" />
                    )}
                    <h2 className="text-sm font-bold text-slate-900">
                      {isRefunded
                        ? "Refunded"
                        : isPaid
                          ? "Paid"
                          : isPartiallyRefunded
                            ? "Partially refunded"
                            : isPartiallyPaid
                              ? "Partially paid"
                              : "Payment pending"}
                    </h2>
                  </div>

                  {/* Payment Action Buttons */}
                  <div className="flex items-center gap-2">
                    {isPending && (
                      <>
                        <button
                          type="button"
                          onClick={() => showToast("Invoice email dispatched to customer.")}
                          className="rounded-lg bg-white border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                        >
                          Send invoice
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => setShowPaymentModal(true)}
                            className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-600/90 transition cursor-pointer"
                          >
                            Collect payment
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Financial Breakdown Table */}
                <div className="mt-4 space-y-2.5 text-xs sm:text-sm">
                  {isRefunded && (
                    <div className="flex justify-between text-slate-600">
                      <span>Original order</span>
                      <span>{formatCurrency(order.total, order.currency_code)}</span>
                    </div>
                  )}

                  <div className="flex justify-between text-slate-600">
                    <span>
                      Subtotal ({order.items_count || order.items?.length || 0}{" "}
                      {(order.items_count || order.items?.length || 0) === 1 ? "item" : "items"})
                    </span>
                    <span>{formatCurrency(fin.subtotal, order.currency_code)}</span>
                  </div>

                  {Number(fin.discount_amount) > 0 && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>Discount</span>
                      <span>-{formatCurrency(fin.discount_amount, order.currency_code)}</span>
                    </div>
                  )}

                  {Number(fin.shipping_amount) > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Shipping ({order.delivery_method || "Standard"})</span>
                      <span>{formatCurrency(fin.shipping_amount, order.currency_code)}</span>
                    </div>
                  )}

                  {Number(fin.tax_amount) > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Tax</span>
                      <span>{formatCurrency(fin.tax_amount, order.currency_code)}</span>
                    </div>
                  )}

                  <div className="flex justify-between font-bold text-slate-900 pt-2 border-t border-slate-100 text-sm sm:text-base">
                    <span>Total</span>
                    <span>{formatCurrency(fin.total, order.currency_code)}</span>
                  </div>

                  {(order.payments || [])
                    .filter((p) => p.provider === "gift_card")
                    .map((p) => (
                      <div key={p.id} className="flex justify-between text-emerald-700 font-medium">
                        <span>{paymentLabel(p)}</span>
                        <span>-{formatCurrency(p.amount, order.currency_code)}</span>
                      </div>
                    ))}

                  {/* Paid / Refund / Balance Details */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="flex justify-between text-slate-700">
                      <span>Paid</span>
                      <span>{formatCurrency(fin.gross_paid, order.currency_code)}</span>
                    </div>

                    {Number(fin.amount_refunded) > 0 && (
                      <div className="flex justify-between text-orange-700">
                        <span>Refunded</span>
                        <span>-{formatCurrency(fin.amount_refunded, order.currency_code)}</span>
                      </div>
                    )}

                    <div className="flex justify-between text-slate-900 font-semibold pt-1">
                      <span>Net payment</span>
                      <span>{formatCurrency(fin.net_payment, order.currency_code)}</span>
                    </div>

                    {!isPaid &&
                      !isPartiallyRefunded &&
                      !isRefunded &&
                      Number(fin.balance_due) > 0 && (
                        <div className="flex justify-between text-slate-600 text-xs pt-1">
                          <span>Balance (Payment due when invoice is sent)</span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(fin.balance_due, order.currency_code)}
                          </span>
                        </div>
                      )}
                  </div>
                </div>
              </div>

              {/* TIMELINE SECTION */}
              <div className="space-y-4">
                <h2 className="text-base font-bold text-slate-900">Timeline</h2>

                {/* Staff Comment Card */}
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
                  <div className="flex gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[#B08D57] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                      {userInitials}
                    </div>
                    <div className="flex-1">
                      <textarea
                        value={commentInput}
                        onChange={(e) => setCommentInput(e.target.value)}
                        placeholder="Leave a comment..."
                        rows={2}
                        className="w-full text-xs sm:text-sm text-slate-800 placeholder-slate-400 outline-none resize-none bg-transparent"
                      />
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100 mt-2">
                        <div className="flex items-center gap-3 text-slate-400 text-sm">
                          <button
                            type="button"
                            className="hover:text-slate-600 transition"
                            title="Add emoji"
                          >
                            <Icon name="smile" className="h-5 w-5" />
                          </button>
                          <button
                            type="button"
                            className="hover:text-slate-600 font-bold text-xs transition"
                            title="Mention staff"
                          >
                            @
                          </button>
                          <button
                            type="button"
                            className="hover:text-slate-600 font-bold text-xs transition"
                            title="Reference order"
                          >
                            #
                          </button>
                          <button
                            type="button"
                            className="hover:text-slate-600 transition"
                            title="Attach file"
                          >
                            <Icon name="paperclip" className="h-5 w-5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={handlePostComment}
                          disabled={!commentInput.trim() || submittingComment}
                          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed bg-orange-600 text-white hover:bg-orange-600/90"
                        >
                          Post
                        </button>
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400 text-right mt-1.5">
                    Only you and other staff can see comments
                  </p>
                </div>

                {/* Vertical Event Timeline */}
                <div className="pt-2 pl-4">
                  {Object.keys(groupedTimeline).length > 0 ? (
                    Object.entries(groupedTimeline).map(([dateLabel, dateEvents]) => (
                      <div key={dateLabel} className="mb-6 relative">
                        {/* Date Header */}
                        <div className="text-xs font-semibold text-slate-500 mb-4 pl-6">
                          {dateLabel}
                        </div>

                        {/* Events on this date */}
                        <div className="space-y-6 relative before:absolute before:left-2 before:top-2 before:bottom-0 before:w-0.5 before:bg-slate-200">
                          {dateEvents.map((ev) => (
                            <div key={ev.id} className="relative flex items-start gap-4 pl-6">
                              {/* Node bullet */}
                              <div className="absolute left-1.25 top-1.5 w-2 h-2 rounded-full bg-slate-600 ring-4 ring-slate-100" />

                              {/* Event Content */}
                              <div className="flex-1 min-w-0">
                                <div className="flex items-baseline justify-between gap-2">
                                  <div className="text-xs text-slate-800 leading-relaxed">
                                    {ev.type === "staff_comment" ? (
                                      <div>
                                        <span className="font-semibold text-slate-900">
                                          {ev.author}:{" "}
                                        </span>
                                        <span>{ev.description}</span>
                                      </div>
                                    ) : ev.type === "order_email" ? (
                                      <div>
                                        <p>{ev.title}</p>
                                        <button
                                          type="button"
                                          onClick={() => setShowEmailModal(true)}
                                          className="mt-1.5 inline-flex items-center px-2.5 py-1 rounded-md bg-white border border-slate-200 text-slate-700 text-[11px] font-semibold hover:bg-slate-50 transition cursor-pointer"
                                        >
                                          View email
                                        </button>
                                      </div>
                                    ) : (
                                      <p>{ev.title}</p>
                                    )}
                                  </div>
                                  <span className="text-[11px] text-slate-400 shrink-0">
                                    {formatTimeOnly(ev.timestamp)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-xs text-slate-400 pl-6">
                      No timeline events recorded yet.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: NOTES, CUSTOMER, ADDRESSES, CONVERSION, RISK, TAGS */}
            <div className="space-y-5">
              {/* NOTES CARD */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900">Notes</h3>
                  <button
                    type="button"
                    onClick={() => setShowNotesModal(true)}
                    className="text-slate-400 hover:text-orange-600 transition text-base font-bold p-1"
                    title="Edit note"
                  >
                    +
                  </button>
                </div>
                {notesInput ? (
                  <p className="text-xs text-slate-700 whitespace-pre-wrap">{notesInput}</p>
                ) : (
                  <p className="text-xs text-slate-400">No notes from customer</p>
                )}
              </div>

              {/* CUSTOMER CARD */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900">Customer</h3>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowCustomerMenu((prev) => !prev)}
                      className="text-slate-400 hover:text-orange-600 transition text-sm font-bold p-1"
                    >
                      •••
                    </button>
                    {showCustomerMenu && (
                      <div className="absolute right-0 mt-1 w-40 rounded-xl border border-slate-200 bg-white py-1 shadow-lg z-20 text-xs">
                        {customerObj.id && (
                          <Link
                            to={`/admin/online-store/customers/${customerObj.id}`}
                            className="block px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                          >
                            View customer profile
                          </Link>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (customerObj.email) {
                              navigator.clipboard.writeText(customerObj.email);
                              showToast("Customer email copied.");
                            }
                            setShowCustomerMenu(false);
                          }}
                          className="w-full text-left px-3 py-1.5 text-slate-700 hover:bg-slate-100"
                        >
                          Copy email
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 text-xs sm:text-sm">
                  {customerObj.id ? (
                    <Link
                      to={`/admin/online-store/customers/${customerObj.id}`}
                      className="font-semibold text-blue-600 hover:underline block"
                    >
                      {customerObj.name}
                    </Link>
                  ) : (
                    <p className="font-semibold text-slate-800">{customerObj.name}</p>
                  )}

                  <p className="text-xs text-slate-500">
                    {customerObj.orders_count === 1
                      ? "1 order"
                      : customerObj.orders_count > 1
                        ? `${customerObj.orders_count} orders`
                        : "No orders"}
                  </p>

                  {customerObj.email && (
                    <a
                      href={`mailto:${customerObj.email}`}
                      className="text-xs text-blue-600 hover:underline block truncate"
                    >
                      {customerObj.email}
                    </a>
                  )}

                  {customerObj.phone && (
                    <p className="text-xs text-slate-600">{customerObj.phone}</p>
                  )}
                </div>
              </div>

              {/* SHIPPING ADDRESS CARD */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900">Shipping address</h3>
                  <button
                    type="button"
                    onClick={() => openAddressEdit("shipping_address")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    <svg
                      className="w-3.5 h-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z"
                      />
                    </svg>
                    Edit
                  </button>
                </div>

                {shippingAddr ? (
                  <div className="space-y-2 text-xs sm:text-sm text-slate-700">
                    {/* Optional alert if address has issues */}
                    {(!shippingAddr.address1 || !shippingAddr.postal_code) && (
                      <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                        <span className="font-bold">!</span>
                        <span>Review address issues</span>
                      </div>
                    )}

                    <div className="space-y-0.5">
                      {(shippingAddr.first_name || shippingAddr.last_name) && (
                        <p className="font-medium text-slate-900">
                          {`${shippingAddr.first_name || ""} ${shippingAddr.last_name || ""}`.trim()}
                        </p>
                      )}
                      {shippingAddr.company && <p>{shippingAddr.company}</p>}
                      {shippingAddr.address1 && <p>{shippingAddr.address1}</p>}
                      {shippingAddr.address2 && <p>{shippingAddr.address2}</p>}
                      <p>
                        {[
                          shippingAddr.city,
                          shippingAddr.province || shippingAddr.state,
                          shippingAddr.postal_code,
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      </p>
                      {shippingAddr.country && <p>{shippingAddr.country}</p>}
                      {shippingAddr.phone && <p>{shippingAddr.phone}</p>}
                    </div>

                    <a
                      href={`https://maps.google.com/?q=${encodeURIComponent(
                        [
                          shippingAddr.address1,
                          shippingAddr.city,
                          shippingAddr.state,
                          shippingAddr.country,
                        ]
                          .filter(Boolean)
                          .join(", ")
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-blue-600 hover:underline inline-block mt-1"
                    >
                      View map
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">No shipping address provided</p>
                )}
              </div>

              {/* BILLING ADDRESS CARD */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900">Billing address</h3>
                  <button
                    type="button"
                    onClick={() => openAddressEdit("billing_address")}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 hover:underline"
                  >
                    <svg
                      className="w-3.5 h-3.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931z"
                      />
                    </svg>
                    Edit
                  </button>
                </div>
                {billingAddr && JSON.stringify(billingAddr) !== JSON.stringify(shippingAddr) ? (
                  <div className="space-y-0.5 text-xs sm:text-sm text-slate-700">
                    {(billingAddr.first_name || billingAddr.last_name) && (
                      <p className="font-medium text-slate-900">
                        {`${billingAddr.first_name || ""} ${billingAddr.last_name || ""}`.trim()}
                      </p>
                    )}
                    {billingAddr.address1 && <p>{billingAddr.address1}</p>}
                    <p>
                      {[
                        billingAddr.city,
                        billingAddr.province || billingAddr.state,
                        billingAddr.postal_code,
                      ]
                        .filter(Boolean)
                        .join(" ")}
                    </p>
                    {billingAddr.country && <p>{billingAddr.country}</p>}
                  </div>
                ) : (
                  <p className="text-xs text-slate-600">Same as shipping address</p>
                )}
              </div>

              {/* CONVERSION SUMMARY */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="text-sm font-bold text-slate-900 mb-2">Conversion summary</h3>
                <div className="space-y-1.5 text-xs text-slate-600">
                  <p className="flex items-center gap-2">
                    <Icon name="bag" className="h-4 w-4" />
                    <span>
                      This is their {customerObj.orders_count || 1}
                      {customerObj.orders_count === 1
                        ? "st"
                        : customerObj.orders_count === 2
                          ? "nd"
                          : customerObj.orders_count === 3
                            ? "rd"
                            : "th"}{" "}
                      order
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Icon name="globe" className="h-4 w-4" />
                    <span>1st session from {order.channel || "Online Store"}</span>
                  </p>
                </div>
              </div>

              {/* ORDER RISK CARD */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-bold text-slate-900">Order risk</h3>
                  <Icon name="shield" className="h-3.5 w-3.5" />
                </div>
                <div className="space-y-2">
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                    <div className="w-1/3 bg-emerald-500 rounded-full" />
                    <div className="w-2/3 bg-transparent" />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span className="text-emerald-700 font-semibold">Low</span>
                    <span>Medium</span>
                    <span>High</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    Chargeback risk is low. You can fulfill this order.
                  </p>
                </div>
              </div>

              {/* TAGS CARD */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-sm font-bold text-slate-900">Tags</h3>
                  <button
                    type="button"
                    onClick={() => setIsEditingTags((prev) => !prev)}
                    className="text-slate-400 hover:text-slate-700 text-xs font-semibold p-1"
                    title="Edit tags"
                  >
                    <Icon name="pencil-line" className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {tags.length > 0 ? (
                    tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[rgba(24,24,27,0.06)] text-xs font-mono text-slate-700 border border-slate-200"
                      >
                        {tag}
                        {isEditingTags && (
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            className="text-slate-400 hover:text-red-600 font-bold ml-1"
                          >
                            <Icon name="x" className="h-4 w-4" />
                          </button>
                        )}
                      </span>
                    ))
                  ) : (
                    <p className="text-xs text-slate-400">No tags added</p>
                  )}
                </div>

                {isEditingTags && (
                  <div className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAddTag()}
                      placeholder="Add tag..."
                      className="flex-1 text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddTag}
                      className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-600/90"
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* 3. MODALS */}

      {/* FULFILL MODAL */}
      {showFulfillModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md w-full shadow-xl">
            <h3 className="text-base font-bold text-slate-900 mb-2">Fulfill items</h3>
            <p className="text-xs text-slate-500 mb-4">
              Mark items in this order as shipped. Inventory will be updated automatically.
            </p>

            <div className="space-y-3 mb-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Items to fulfill
                </label>
                <div className="space-y-2.5 max-h-44 overflow-y-auto pr-1">
                  {remainingFulfillmentLines(order).map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-800 truncate">
                          {item.product_name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {item.remaining} of {item.quantity} left to fulfill
                        </p>
                      </div>
                      <input
                        type="number"
                        min="0"
                        max={item.remaining}
                        step="1"
                        value={fulfillLines[item.id] ?? item.remaining}
                        onChange={(e) => {
                          const qty = Math.max(
                            0,
                            Math.min(item.remaining, parseInt(e.target.value, 10) || 0)
                          );
                          setFulfillLines((prev) => ({ ...prev, [item.id]: qty }));
                          setFulfillModalError("");
                        }}
                        className="w-20 text-xs px-2 py-1.5 rounded-lg border border-slate-200 outline-none font-mono text-right"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Delivery Method
                </label>
                <input
                  type="text"
                  value={fulfillMethod}
                  onChange={(e) => setFulfillMethod(e.target.value)}
                  placeholder="e.g. Standard Shipping, Express, In-store Pickup"
                  className="w-full text-xs sm:text-sm px-3 py-2 rounded-lg border border-slate-200 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Carrier (optional)
                  </label>
                  <input
                    type="text"
                    value={fulfillCarrier}
                    onChange={(e) => {
                      setFulfillCarrier(e.target.value);
                      setFulfillModalError("");
                    }}
                    placeholder="e.g. FedEx, DHL"
                    className="w-full text-xs sm:text-sm px-3 py-2 rounded-lg border border-slate-200 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tracking number (optional)
                  </label>
                  <input
                    type="text"
                    value={fulfillTrackingNumber}
                    onChange={(e) => {
                      setFulfillTrackingNumber(e.target.value);
                      setFulfillModalError("");
                    }}
                    className="w-full text-xs sm:text-sm px-3 py-2 rounded-lg border border-slate-200 outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tracking URL (optional)
                </label>
                <input
                  type="text"
                  value={fulfillTrackingUrl}
                  onChange={(e) => {
                    setFulfillTrackingUrl(e.target.value);
                    setFulfillModalError("");
                  }}
                  placeholder="https://..."
                  className="w-full text-xs sm:text-sm px-3 py-2 rounded-lg border border-slate-200 outline-none"
                />
              </div>

              {fulfillModalError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {fulfillModalError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setFulfillModalError("");
                  setShowFulfillModal(false);
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleFulfillOrder}
                className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-600/90 disabled:opacity-50"
              >
                {actionLoading ? "Fulfilling..." : "Confirm fulfillment"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COLLECT PAYMENT MODAL */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md w-full shadow-xl">
            <h3 className="text-base font-bold text-slate-900 mb-2">Collect payment</h3>
            <p className="text-xs text-slate-500 mb-4">
              Record a payment received for order {order.order_number}.
            </p>

            <div className="space-y-3 mb-6 text-xs sm:text-sm">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Amount ({order.currency_code})
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={paymentProvider}
                  onChange={(e) => setPaymentProvider(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none bg-white"
                >
                  <option value="manual">Manual / Cash on Delivery</option>
                  <option value="card">Credit Card</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cod">Cash</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Reference / Transaction ID
                </label>
                <input
                  type="text"
                  value={paymentReference}
                  onChange={(e) => setPaymentReference(e.target.value)}
                  placeholder="Optional reference code"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPaymentModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleCollectPayment}
                className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-600/90 disabled:opacity-50"
              >
                {actionLoading ? "Recording..." : "Accept payment"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REFUND MODAL */}
      {showRefundModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md w-full shadow-xl">
            <h3 className="text-base font-bold text-slate-900 mb-2">Process refund</h3>
            <p className="text-xs text-slate-500 mb-4">Refund an amount back to the customer.</p>

            <div className="space-y-3 mb-6 text-xs sm:text-sm">
              {refundablePayments(order).length > 1 && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Refund to</label>
                  <select
                    value={refundPaymentId || refundablePayments(order)[0]?.id}
                    onChange={(e) => {
                      setRefundPaymentId(e.target.value);
                      if (refundItemId) return; // amount is ignored while refunding by item
                      const chosen = refundablePayments(order).find((p) => p.id === e.target.value);
                      if (chosen) setRefundAmount(chosen.left.toFixed(2));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none bg-white"
                  >
                    {refundablePayments(order).map((p) => (
                      <option key={p.id} value={p.id}>
                        {paymentLabel(p)} ({formatCurrency(p.left, order.currency_code)} left)
                        {p.provider === "gift_card" ? " \u2013 balance goes back on the card" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {(() => {
                const chosen =
                  refundablePayments(order).find((p) => p.id === refundPaymentId) ||
                  refundablePayments(order)[0];
                const problem = chosen && giftCardRefundProblem(chosen);
                return problem ? <p className="text-red-600">{problem}</p> : null;
              })()}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Refund by item (optional)
                </label>
                <select
                  value={refundItemId}
                  onChange={(e) => {
                    const value = e.target.value;
                    setRefundItemId(value);
                    setRefundModalError("");
                    const item = refundableLineItems(order).find((i) => i.id === value);
                    const qty = item ? Math.min(1, item.refundable) : 1;
                    setRefundItemQty(qty);
                    if (item) setRefundAmount(lineUnitPreview(item, qty).toFixed(2));
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none bg-white"
                >
                  <option value="">Manual amount</option>
                  {refundableLineItems(order).map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.product_name} ({item.refundable} of {item.quantity} left)
                    </option>
                  ))}
                </select>
              </div>

              {refundItemId &&
                (() => {
                  const item = refundableLineItems(order).find((i) => i.id === refundItemId);
                  if (!item) return null;
                  return (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Quantity to refund
                      </label>
                      <input
                        type="number"
                        min="1"
                        max={item.refundable}
                        step="1"
                        value={refundItemQty}
                        onChange={(e) => {
                          const qty = Math.max(
                            1,
                            Math.min(item.refundable, parseInt(e.target.value, 10) || 1)
                          );
                          setRefundItemQty(qty);
                          setRefundAmount(lineUnitPreview(item, qty).toFixed(2));
                          setRefundModalError("");
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none font-mono"
                      />
                      <p className="text-slate-500 mt-1">
                        Up to {item.refundable} unit{item.refundable === 1 ? "" : "s"} of this line
                        can still be refunded.
                      </p>
                    </div>
                  );
                })()}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Refund Amount ({order.currency_code})
                  {refundItemId ? " – price plus tax, estimated" : ""}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={refundAmount}
                  disabled={Boolean(refundItemId)}
                  onChange={(e) => {
                    setRefundAmount(e.target.value);
                    setRefundModalError("");
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none font-mono disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Reason for refund (optional)
                </label>
                <select
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none bg-white"
                >
                  <option value="">No reason</option>
                  <option value="Order canceled">Order canceled</option>
                  <option value="Customer request">Customer request</option>
                  <option value="Damaged goods">Damaged goods</option>
                  <option value="Defective product">Defective product</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              {!isUnfulfilled && (
                <label className="flex items-start gap-2 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restockOnRefund}
                    onChange={(e) => setRestockOnRefund(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span className="text-slate-700">
                    <span className="font-semibold">Restock items</span>
                    <span className="block text-slate-500">
                      Put this order's already-shipped units back in stock.
                    </span>
                  </span>
                </label>
              )}
              {refundModalError && (
                <p className="text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {refundModalError}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRefundModalError("");
                  setShowRefundModal(false);
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleRefundPayment}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                {actionLoading ? "Processing..." : "Refund amount"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RETURN MODAL */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md w-full shadow-xl">
            <h3 className="text-base font-bold text-slate-900 mb-2">Return items</h3>
            <p className="text-xs text-slate-500 mb-4">
              Choose how many shipped units came back. They go back in stock.
            </p>
            <div className="space-y-3 mb-6 text-xs sm:text-sm">
              {returnableLines(order).length === 0 && (
                <p className="text-slate-500">There are no shipped items left to return.</p>
              )}
              {returnableLines(order).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{item.product_name}</p>
                    {item.variant_title && (
                      <p className="text-xs text-slate-500 truncate">{item.variant_title}</p>
                    )}
                    <p className="text-xs text-slate-500">Shipped: up to {item.returnable}</p>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={item.returnable}
                    step="1"
                    value={returnQtys[item.id] ?? ""}
                    placeholder="0"
                    onChange={(e) => {
                      const qty = Math.max(
                        0,
                        Math.min(item.returnable, parseInt(e.target.value, 10) || 0)
                      );
                      setReturnQtys((prev) => ({ ...prev, [item.id]: qty }));
                      setReturnModalError("");
                    }}
                    className="w-20 px-3 py-2 rounded-lg border border-slate-200 outline-none font-mono"
                  />
                </div>
              ))}
              {returnModalError && (
                <p className="text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {returnModalError}
                </p>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReturnModalError("");
                  setShowReturnModal(false);
                }}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading || returnableLines(order).length === 0}
                onClick={handleReturnItems}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 disabled:opacity-50"
              >
                {actionLoading ? "Returning..." : "Confirm return"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CANCEL MODAL */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md w-full shadow-xl">
            <h3 className="text-base font-bold text-slate-900 mb-2">Cancel this order?</h3>
            <p className="text-xs text-slate-500 mb-4">
              Cancelling this order will settle its committed inventory (see "Restock items" below).
              This operation cannot be undone.
            </p>

            {refundablePayments(order).length > 0 && (
              <div className="space-y-3 mb-5 text-xs sm:text-sm">
                <div className="font-semibold text-slate-700">Refund the money paid so far</div>
                {refundablePayments(order).map((p) => {
                  const isCard = p.provider === "gift_card";
                  const problem = giftCardRefundProblem(p);
                  const value = cancelDestinations[p.id] || (isCard ? "gift_card" : "original");
                  return (
                    <div key={p.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex justify-between mb-2">
                        <span className="font-medium text-slate-800">{paymentLabel(p)}</span>
                        <span className="font-mono">
                          {formatCurrency(p.left, order.currency_code)}
                        </span>
                      </div>
                      <select
                        value={value}
                        onChange={(e) =>
                          setCancelDestinations({ ...cancelDestinations, [p.id]: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 outline-none bg-white"
                      >
                        {isCard ? (
                          <option value="gift_card">Refund to the gift card</option>
                        ) : (
                          <option value="original">Refund to the original payment method</option>
                        )}
                        <option value="later">Refund later (no change now)</option>
                      </select>
                      {problem && value !== "later" && (
                        <div className="mt-2 text-red-600">
                          <p>{problem}</p>
                          {p.gift_card?.status === "active" && p.gift_card?.is_expired && (
                            <div className="mt-2 flex gap-2">
                              <input
                                type="date"
                                value={newExpiry[p.gift_card.id] || ""}
                                min={tomorrowISO()}
                                onChange={(e) =>
                                  setNewExpiry({ ...newExpiry, [p.gift_card.id]: e.target.value })
                                }
                                className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-800"
                              />
                              <button
                                type="button"
                                disabled={actionLoading || !newExpiry[p.gift_card.id]}
                                onClick={() => saveNewExpiry(p.gift_card)}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-800 font-semibold disabled:opacity-50"
                              >
                                Save new expiry
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <label className="flex items-start gap-2 pt-1 pb-4 cursor-pointer text-xs sm:text-sm">
              <input
                type="checkbox"
                checked={restockOnCancel}
                onChange={(e) => setRestockOnCancel(e.target.checked)}
                className="mt-0.5"
              />
              <span className="text-slate-700">
                <span className="font-semibold">Restock items</span>
                <span className="block text-slate-500">
                  Put this order's committed stock back on sale. Leave unticked to set it aside as
                  unavailable instead (e.g. damaged items).
                </span>
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancelModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Keep Order
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={handleCancelOrder}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                {actionLoading ? "Cancelling..." : "Cancel Order"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT NOTES MODAL */}
      {showNotesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-md w-full shadow-xl">
            <h3 className="text-base font-bold text-slate-900 mb-2">Order Notes</h3>
            <textarea
              rows={4}
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="Add internal notes about customer preferences, shipping instructions..."
              className="w-full text-xs sm:text-sm p-3 rounded-lg border border-slate-200 outline-none resize-none mb-4"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNotesModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveNotes}
                className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-600/90"
              >
                Save notes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* EDIT ADDRESS MODAL */}
      {addressEdit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-lg w-full shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900">
                {addressEdit.kind === "billing_address"
                  ? "Edit billing address"
                  : "Edit shipping address"}
              </h3>
              <button
                type="button"
                onClick={() => setAddressEdit(null)}
                className="text-slate-400 hover:text-slate-700 text-lg leading-none"
              >
                ×
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {[
                ["first_name", "First name", false],
                ["last_name", "Last name", false],
                ["company", "Company", true],
                ["address1", "Address line 1", true],
                ["address2", "Address line 2", true],
                ["city", "City", false],
                ["state", "State / Province", false],
                ["postal_code", "Postcode", false],
                ["country", "Country", false],
                ["phone", "Phone", false],
              ].map(([field, label, full]) => (
                <label key={field} className={`block ${full ? "col-span-2" : ""}`}>
                  <span className="block text-xs font-medium text-slate-600 mb-1">{label}</span>
                  <input
                    type="text"
                    value={addressEdit.form[field]}
                    onChange={(e) => {
                      const value = e.target.value;
                      setAddressEdit((p) => ({
                        ...p,
                        error: "",
                        form: { ...p.form, [field]: value },
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-orange-500"
                  />
                </label>
              ))}
            </div>
            {addressEdit.error && <p className="mt-3 text-xs text-red-600">{addressEdit.error}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddressEdit(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveAddress}
                disabled={addressSaving}
                className="px-4 py-2 rounded-lg bg-orange-600 text-white text-sm font-medium hover:bg-orange-700 disabled:opacity-50"
              >
                {addressSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* VIEW EMAIL PREVIEW MODAL */}
      {showEmailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-lg w-full shadow-xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="text-base font-bold text-slate-900">Order Confirmation Email</h3>
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="text-slate-400 hover:text-orange-600 text-sm font-bold"
              >
                <Icon name="x" className="h-4 w-4" />
              </button>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 text-xs sm:text-sm">
              <p>
                <strong className="text-slate-800">To:</strong>{" "}
                <span className="text-blue-600">{customerObj.email || "customer@example.com"}</span>
              </p>
              <p>
                <strong className="text-slate-800">Subject:</strong> Order Confirmation #
                {order.order_number}
              </p>
              <div className="pt-3 border-t border-slate-200 text-slate-700 space-y-2">
                <p>Hi {customerObj.name || "Customer"},</p>
                <p>
                  Thank you for your order! We are getting your order ready to be shipped. We will
                  notify you when it has been sent.
                </p>
                <div className="p-3 bg-white rounded-lg border border-slate-200">
                  <p className="font-semibold text-slate-900">
                    Order Summary ({order.order_number})
                  </p>
                  <ul className="divide-y divide-slate-100 mt-2">
                    {(order.items || []).map((i, idx) => (
                      <li key={idx} className="py-1.5 flex justify-between">
                        <span>
                          {i.product_name} × {i.quantity}
                        </span>
                        <span className="font-semibold">
                          {formatCurrency(i.total, order.currency_code)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-slate-100 flex justify-between font-bold mt-2">
                    <span>Total:</span>
                    <span>{formatCurrency(order.total, order.currency_code)}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end mt-4">
              <button
                type="button"
                onClick={() => setShowEmailModal(false)}
                className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-600/90"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
