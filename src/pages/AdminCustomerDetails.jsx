import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  Check,
  AlertTriangle,
  Pencil,
  Trash2,
  ChevronUp,
  ChevronDown,
  AlertCircle,
  Package,
  LayoutGrid,
  Copy,
} from "lucide-react";
import AdminSidebar, { AdminHeader, NavIcon } from "@/components/AdminSidebar";
import AddressModal from "@/components/AddressModal";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/lib/api";
import { formatAmount, formatPrice, toMinor, useStoreCurrency } from "@/lib/formatPrice";
import { useCan, useSession } from "@/lib/auth";
import Icon from "@/components/Icons";
import {
  ALL_COUNTRIES,
  DEFAULT_COUNTRY,
  validatePhone,
  formatPhoneForSave,
  parseStoredPhone,
} from "@/lib/countries";
import {
  formatDateTime,
  formatDateHeader,
  formatTimeOnly,
  formatElapsedDays,
} from "@/components/admin/AdminCustomerDetailsUtils";

export default function AdminCustomerDetails() {
  const storeCurrency = useStoreCurrency();
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const session = useSession();
  const canManage = useCan("customers.manage");
  const canDelete = useCan("customers.delete") || canManage;

  const passedCustomer = location.state?.customer?.id === id ? location.state.customer : null;
  const passedAllCustomers = Array.isArray(location.state?.allCustomers)
    ? location.state.allCustomers
    : [];

  const [customer, setCustomer] = useState(passedCustomer);
  const [allCustomers, setAllCustomers] = useState(passedAllCustomers);
  const [orders, setOrders] = useState([]);
  const [addresses, setAddresses] = useState(passedCustomer?.addresses || []);
  const [timelineEvents, setTimelineEvents] = useState([]);
  const [loading, setLoading] = useState(!passedCustomer);
  const [error, setError] = useState("");
  const [toastMsg, setToastMsg] = useState("");

  // Modals & Menus
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [isContactMenuOpen, setIsContactMenuOpen] = useState(false);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [addressModalError, setAddressModalError] = useState("");

  const [showEditCustomerModal, setShowEditCustomerModal] = useState(false);
  const [editFormData, setEditFormData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    email_subscription_status: "not_subscribed",
  });
  const [editSelectedCountry, setEditSelectedCountry] = useState(DEFAULT_COUNTRY);
  const [editPhoneNumber, setEditPhoneNumber] = useState("");
  const [editPhoneError, setEditPhoneError] = useState("");
  const [isEditCountryDropdownOpen, setIsEditCountryDropdownOpen] = useState(false);
  const [editCountrySearch, setEditCountrySearch] = useState("");
  const editDropdownRef = useRef(null);
  const editSearchInputRef = useRef(null);

  const [savingCustomer, setSavingCustomer] = useState(false);
  const [editCustomerError, setEditCustomerError] = useState("");

  // Close edit country dropdown on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (editDropdownRef.current && !editDropdownRef.current.contains(event.target)) {
        setIsEditCountryDropdownOpen(false);
      }
    }
    if (isEditCountryDropdownOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isEditCountryDropdownOpen]);

  // Focus search input when edit country dropdown opens
  useEffect(() => {
    if (isEditCountryDropdownOpen && editSearchInputRef.current) {
      editSearchInputRef.current.focus();
    }
  }, [isEditCountryDropdownOpen]);

  // Filter countries for edit modal search
  const filteredEditCountries = useMemo(() => {
    if (!editCountrySearch.trim()) return ALL_COUNTRIES;
    const q = editCountrySearch.trim().toLowerCase();
    const cleanQ = q.startsWith("+") ? q : `+${q}`;
    return ALL_COUNTRIES.filter((c) => {
      return (
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase() === q ||
        c.callingCode === cleanQ ||
        c.callingCode.includes(q) ||
        (q === "usa" && c.code === "US") ||
        (q === "uk" && c.code === "GB")
      );
    }).sort((a, b) => {
      const isUAlias = (c) => (q === "usa" && c.code === "US") || (q === "uk" && c.code === "GB");
      if (isUAlias(a) && !isUAlias(b)) return -1;
      if (!isUAlias(a) && isUAlias(b)) return 1;
      if (a.code.toLowerCase() === q && b.code.toLowerCase() !== q) return -1;
      if (b.code.toLowerCase() === q && a.code.toLowerCase() !== q) return 1;
      if (a.callingCode === cleanQ && b.callingCode !== cleanQ) return -1;
      if (b.callingCode === cleanQ && a.callingCode !== cleanQ) return 1;
      if (a.name.toLowerCase() === q) return -1;
      if (b.name.toLowerCase() === q) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [editCountrySearch]);

  const handleSelectEditCountry = (country) => {
    setEditSelectedCountry(country);
    setIsEditCountryDropdownOpen(false);
    setEditCountrySearch("");
    if (editPhoneNumber.trim()) {
      const check = validatePhone(editPhoneNumber, country.code);
      setEditPhoneError(check.valid ? "" : check.error);
    } else {
      setEditPhoneError("");
    }
  };

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [activeEmailOrder, setActiveEmailOrder] = useState(null);
  const [showBlocksModal, setShowBlocksModal] = useState(false);

  // Notes & Tags
  const [notes, setNotes] = useState("");
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [notesInput, setNotesInput] = useState("");
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState("");
  const [showTagInput, setShowTagInput] = useState(false);

  // Timeline comments
  const [commentInput, setCommentInput] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const moreMenuRef = useRef(null);
  const contactMenuRef = useRef(null);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(""), 3500);
  };

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setIsMoreMenuOpen(false);
      }
      if (contactMenuRef.current && !contactMenuRef.current.contains(e.target)) {
        setIsContactMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fetch customer details, orders, addresses, and timeline in parallel
  const fetchCustomerData = useCallback(
    async (hasInitialData = false) => {
      if (!hasInitialData) {
        setLoading(true);
      }
      setError("");

      try {
        // 1. Fetch customer details, orders, and timeline concurrently in parallel
        const [custRes, ordersRes, timelineRes] = await Promise.all([
          apiGet(`/api/v1/customers/${id}/`),
          apiGet(`/api/v1/orders/?customer=${id}`),
          apiGet(`/api/v1/customers/${id}/timeline/`),
        ]);

        if (!custRes.ok || !custRes.data) {
          setError(custRes.formError || "Customer not found or access denied.");
          setLoading(false);
          return;
        }
        const custData = custRes.data;
        setCustomer(custData);
        setAddresses(Array.isArray(custData.addresses) ? custData.addresses : []);

        let custOrders = [];
        if (ordersRes.ok) {
          if (Array.isArray(ordersRes.data)) custOrders = ordersRes.data;
          else if (Array.isArray(ordersRes.data?.results)) custOrders = ordersRes.data.results;
        }
        setOrders(custOrders);

        let events = [];
        if (timelineRes.ok && Array.isArray(timelineRes.data)) {
          events = timelineRes.data;
        } else {
          // Fallback live event construction from actual database records
          events.push({
            id: `cust_created_${custData.id}`,
            type: "customer_created",
            title: "Customer was created.",
            description: "Customer was created.",
            timestamp: custData.created_at,
          });

          if (custData.updated_at && custData.updated_at > custData.created_at) {
            events.push({
              id: `cust_updated_${custData.id}`,
              type: "customer_updated",
              title: "Customer details updated.",
              description: "Customer details updated.",
              timestamp: custData.updated_at,
            });
          }

          custOrders.forEach((o) => {
            events.push({
              id: `order_placed_${o.id}`,
              type: "order_placed",
              order_number: o.order_number,
              order_id: o.id,
              channel: o.channel || "Online Store",
              title: `This customer placed test order #${o.order_number} on ${o.channel || "Online Store"}.`,
              description: `This customer placed test order #${o.order_number} on ${o.channel || "Online Store"}.`,
              timestamp: o.created_at,
            });
            events.push({
              id: `order_email_${o.id}`,
              type: "order_email",
              order_number: o.order_number,
              order_id: o.id,
              email: custData.email || "",
              title: `Order Confirmation email for test order #${o.order_number} sent to this customer (${custData.email || ""}).`,
              description: `Order Confirmation email for test order #${o.order_number} sent to this customer (${custData.email || ""}).`,
              timestamp: o.created_at,
            });
          });
        }

        // Add local persistent staff comments
        try {
          const savedComments = JSON.parse(
            localStorage.getItem(`vendra_comments_${custData.id}`) || "[]"
          );
          events = [...events, ...savedComments];
        } catch {
          // ignore
        }

        // Sort chronological descending
        events.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        setTimelineEvents(events);

        // Load persistent notes & tags
        try {
          const savedNotes = localStorage.getItem(`vendra_notes_${custData.id}`) || "";
          setNotes(savedNotes);
          setNotesInput(savedNotes);

          setTags(Array.isArray(custData.tags) ? custData.tags : []);
        } catch {
          // ignore
        }

        // 4. Asynchronously fetch full customers list for Prev/Next navigation if needed
        setAllCustomers((prev) => {
          if (prev.length === 0) {
            apiGet("/api/v1/customers/").then((listRes) => {
              if (listRes.ok) {
                const list = Array.isArray(listRes.data)
                  ? listRes.data
                  : listRes.data?.results || [];
                setAllCustomers(list);
              }
            });
          }
          return prev;
        });
      } catch {
        setError("An unexpected error occurred while loading customer details.");
      } finally {
        setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    let active = true;
    const hasInitial = location.state?.customer?.id === id;
    const load = async () => {
      if (hasInitial) {
        // Seed from the list page's row so the page paints before the fetch returns
        await Promise.resolve();
        if (!active) return;
        setCustomer(location.state.customer);
        setAddresses(location.state.customer.addresses || []);
        setLoading(false);
      }
      if (active) {
        await fetchCustomerData(hasInitial);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [id, fetchCustomerData, location.state]);

  // Prev / Next customer navigation
  const currentIndex = allCustomers.findIndex((c) => c.id === id);
  const prevCustomer = currentIndex > 0 ? allCustomers[currentIndex - 1] : null;
  const nextCustomer =
    currentIndex >= 0 && currentIndex < allCustomers.length - 1
      ? allCustomers[currentIndex + 1]
      : null;

  // Handle Save Address
  const handleSaveAddress = async (formData) => {
    if (!canManage || !customer) return;
    setSavingAddress(true);
    setAddressModalError("");

    const isEdit = Boolean(editingAddress);
    const payload = {
      ...formData,
      customer: customer.id,
    };

    const url = isEdit
      ? `/api/v1/customers/addresses/${editingAddress.id}/`
      : "/api/v1/customers/addresses/";
    const res = isEdit ? await apiPatch(url, payload) : await apiPost(url, payload);

    if (res.ok) {
      if (formData.is_default && res.data?.id) {
        await apiPost(`/api/v1/customers/addresses/${res.data.id}/set-default/`, {});
      }
      setShowAddressModal(false);
      setEditingAddress(null);
      showToast(isEdit ? "Address updated successfully." : "Address added successfully.");
      fetchCustomerData();
    } else {
      setAddressModalError(res.formError || "Failed to save address.");
    }
    setSavingAddress(false);
  };

  // Handle Save Customer Edit (Name, email, subscription, phone)
  const handleOpenEditCustomer = () => {
    if (!customer) return;
    const existingPhone = customer.phone || defaultAddress?.phone || "";
    const parsed = parseStoredPhone(existingPhone);
    setEditSelectedCountry(parsed.country || DEFAULT_COUNTRY);
    setEditPhoneNumber(parsed.nationalNumber || "");
    setEditPhoneError("");
    setIsEditCountryDropdownOpen(false);
    setEditCountrySearch("");
    setEditFormData({
      first_name: customer.first_name || "",
      last_name: customer.last_name || "",
      email: customer.email || "",
      email_subscription_status: customer.email_subscription_status || "not_subscribed",
    });
    setEditCustomerError("");
    setShowEditCustomerModal(true);
    setIsMoreMenuOpen(false);
    setIsContactMenuOpen(false);
  };

  const handleSaveCustomerEdit = async (e) => {
    e.preventDefault();
    if (!customer) return;

    if (editPhoneNumber.trim()) {
      const check = validatePhone(editPhoneNumber, editSelectedCountry.code);
      if (!check.valid) {
        setEditPhoneError(check.error);
        return;
      }
    }

    setSavingCustomer(true);
    setEditCustomerError("");

    const payload = {
      first_name: editFormData.first_name.trim(),
      last_name: editFormData.last_name.trim(),
      email: editFormData.email.trim() || null,
      email_subscription_status: editFormData.email_subscription_status,
    };

    const res = await apiPatch(`/api/v1/customers/${customer.id}/`, payload);

    if (res.ok) {
      const formattedPhone = editPhoneNumber.trim()
        ? formatPhoneForSave(editPhoneNumber.trim(), editSelectedCountry.code)
        : "";

      // If customer has a default address, update its phone number
      if (defaultAddress) {
        await apiPatch(`/api/v1/customers/addresses/${defaultAddress.id}/`, {
          phone: formattedPhone,
        });
      } else if (formattedPhone) {
        // If no address exists yet, create default address with phone
        await apiPost("/api/v1/customers/addresses/", {
          customer: customer.id,
          address_type: "shipping",
          first_name: editFormData.first_name.trim() || customer.first_name || "—",
          last_name: editFormData.last_name.trim() || customer.last_name || "—",
          company: "",
          address_line_1: "—",
          address_line_2: "",
          city: customer.city || "—",
          state: customer.state || "—",
          postal_code: "—",
          country: customer.country || editSelectedCountry.name,
          phone: formattedPhone,
          is_default: true,
        });
      }

      setSavingCustomer(false);
      setShowEditCustomerModal(false);
      showToast("Customer details updated successfully.");
      fetchCustomerData();
    } else {
      setSavingCustomer(false);
      setEditCustomerError(
        res.formError ||
          res.fieldErrors?.email ||
          res.fieldErrors?.first_name ||
          "Failed to update customer."
      );
    }
  };

  // Handle Delete Customer
  const handleDeleteCustomer = async () => {
    if (!customer || !canDelete) return;
    setIsDeleting(true);
    const res = await apiDelete(`/api/v1/customers/${customer.id}/`);
    setIsDeleting(false);

    if (res.ok) {
      setShowDeleteModal(false);
      navigate("/admin/online-store/customers");
    } else {
      showToast(res.formError || "Failed to delete customer.");
    }
  };

  // Handle Save Notes
  const handleSaveNotes = () => {
    if (!customer) return;
    setNotes(notesInput);
    localStorage.setItem(`vendra_notes_${customer.id}`, notesInput);
    setIsEditingNotes(false);
    showToast("Notes saved.");
  };

  // Handle Add/Remove Tag
  const saveTags = async (nextTags) => {
    const prevTags = tags;
    setTags(nextTags);
    const res = await apiPatch(`/api/v1/customers/${customer.id}/`, { tags: nextTags });
    if (!res.ok) {
      setTags(prevTags);
      showToast(res.formError || res.fieldErrors?.tags || "Failed to save tags.");
    }
  };

  const handleAddTag = (e) => {
    if ((e.key === "Enter" || e.key === ",") && tagInput.trim()) {
      e.preventDefault();
      const clean = tagInput.trim().replace(/^,|,$/g, "");
      if (clean && !tags.includes(clean)) {
        saveTags([...tags, clean]);
      }
      setTagInput("");
    }
  };

  const handleRemoveTag = (t) => {
    saveTags(tags.filter((item) => item !== t));
  };

  // Handle Post Comment
  const handlePostComment = (e) => {
    e.preventDefault();
    if (!commentInput.trim() || !customer) return;
    setSubmittingComment(true);

    const staffName =
      [session?.user?.first_name, session?.user?.last_name].filter(Boolean).join(" ") ||
      session?.user?.email ||
      "Staff";
    const initials = staffName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

    const newEvent = {
      id: `comment_${Date.now()}`,
      type: "staff_comment",
      author: staffName,
      initials: initials || "ST",
      description: commentInput.trim(),
      timestamp: new Date().toISOString(),
    };

    try {
      const savedComments = JSON.parse(
        localStorage.getItem(`vendra_comments_${customer.id}`) || "[]"
      );
      savedComments.unshift(newEvent);
      localStorage.setItem(`vendra_comments_${customer.id}`, JSON.stringify(savedComments));

      setTimelineEvents((prev) => [newEvent, ...prev]);
      setCommentInput("");
      showToast("Comment posted.");
    } catch {
      // ignore
    } finally {
      setSubmittingComment(false);
    }
  };

  // Copy email helper
  const handleCopyEmail = (emailToCopy) => {
    if (!emailToCopy) return;
    navigator.clipboard.writeText(emailToCopy);
    setCopiedEmail(true);
    setTimeout(() => setCopiedEmail(false), 2000);
  };

  // Find default address or first address
  const defaultAddress =
    addresses.find((a) => a.is_default) ||
    customer?.addresses?.find((a) => a.is_default) ||
    addresses[0] ||
    customer?.addresses?.[0] ||
    null;

  // Most recent order
  const latestOrder =
    orders.length > 0
      ? [...orders].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0]
      : null;

  // Customer Name / Heading
  const customerName = customer
    ? [customer.first_name, customer.last_name].filter(Boolean).join(" ") ||
      customer.name ||
      customer.email ||
      "Customer"
    : "";

  // Summary Metrics
  const ordersCount = orders.filter((o) => o.status !== "cancelled").length;
  const amountSpent = formatPrice(
    orders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + (toMinor(o.total || 0, storeCurrency) ?? 0n), 0n),
    storeCurrency,
    storeCurrency
  );
  const rfmGroup = ordersCount === 0 ? "Prospects" : "Dormant";
  const customerSince = formatElapsedDays(customer?.created_at);

  // Group timeline events by date
  const groupedTimeline = timelineEvents.reduce((acc, ev) => {
    const dateKey = formatDateHeader(ev.timestamp);
    if (!acc[dateKey]) acc[dateKey] = [];
    acc[dateKey].push(ev);
    return acc;
  }, {});

  // Staff avatar initials
  const userInitials =
    [session?.user?.first_name?.[0], session?.user?.last_name?.[0]].filter(Boolean).join("") ||
    session?.user?.email?.slice(0, 2).toUpperCase() ||
    "RC";

  return (
    <div
      className="min-h-screen overflow-x-clip bg-slate-100 text-charcoal-navy"
      style={{ overflowX: "clip" }}
    >
      <AdminHeader />

      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        <AdminSidebar />

        <main className="min-w-0 flex-1 px-4 sm:px-8 py-6 max-w-6xl mx-auto w-full admin-help-pad">
          {/* TOAST MESSAGE */}
          {toastMsg && (
            <div className="fixed bottom-6 right-6 z-50 bg-orange-600 text-white px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium flex items-center gap-2 animate-fade-in">
              <Check className="w-4 h-4 text-emerald-400" strokeWidth={2.5} />
              <span>{toastMsg}</span>
            </div>
          )}

          {/* LOADING STATE */}
          {loading && (
            <div className="space-y-6 animate-pulse">
              <div className="h-8 w-64 bg-slate-200 rounded-lg" />
              <div className="h-14 bg-white rounded-xl border border-slate-200" />
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 space-y-6">
                  <div className="h-64 bg-white rounded-2xl border border-slate-200" />
                  <div className="h-32 bg-white rounded-2xl border border-slate-200" />
                </div>
                <div className="space-y-6">
                  <div className="h-44 bg-white rounded-2xl border border-slate-200" />
                  <div className="h-44 bg-white rounded-2xl border border-slate-200" />
                </div>
              </div>
            </div>
          )}

          {/* ERROR STATE */}
          {!loading && error && (
            <div className="bg-white rounded-2xl border border-red-200 p-8 text-center max-w-md mx-auto my-12 shadow-sm">
              <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3">
                <AlertTriangle className="w-6 h-6" strokeWidth={2} />
              </div>
              <h2 className="text-base font-bold text-slate-900 mb-1">Customer Not Found</h2>
              <p className="text-xs text-slate-500 mb-6">{error}</p>
              <Link
                to="/admin/online-store/customers"
                className="px-4 py-2 text-xs font-semibold bg-orange-600 text-white rounded-xl hover:bg-orange-600/90 transition"
              >
                Back to Customers
              </Link>
            </div>
          )}

          {/* LOADED CUSTOMER VIEW */}
          {!loading && !error && customer && (
            <div className="space-y-6">
              {/* 1. TOP HEADER & NAVIGATION */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-slate-800">
                  <Link
                    to="/admin/online-store/customers"
                    className="p-1.5 rounded-lg text-slate-500 hover:text-orange-600 hover:bg-slate-200/60 transition"
                    title="Back to Customers"
                  >
                    <NavIcon name="customers" className="h-5 w-5" />
                  </Link>
                  <Icon name="chevron-right" className="h-4 w-4 text-slate-400" />
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    {customerName}
                  </h1>
                </div>

                {/* TOP RIGHT ACTIONS */}
                <div className="flex items-center gap-2">
                  {/* More actions dropdown */}
                  <div className="relative" ref={moreMenuRef}>
                    <button
                      type="button"
                      onClick={() => setIsMoreMenuOpen((v) => !v)}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 shadow-2xs transition"
                    >
                      <span>More actions</span>
                      <Icon name="chevron-down" className="h-3.5 w-3.5 text-slate-400" />
                    </button>

                    {isMoreMenuOpen && (
                      <div className="absolute right-0 mt-1.5 w-48 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-40 text-xs text-slate-700">
                        <button
                          type="button"
                          onClick={handleOpenEditCustomer}
                          className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center gap-2"
                        >
                          <Pencil className="w-3.5 h-3.5 text-slate-500" strokeWidth={2} />
                          <span>Edit customer details</span>
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsMoreMenuOpen(false);
                              setShowDeleteModal(true);
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-red-50 text-red-600 flex items-center gap-2"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-red-500" strokeWidth={2} />
                            <span>Delete customer</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Previous Customer */}
                  <button
                    type="button"
                    disabled={!prevCustomer}
                    onClick={() =>
                      prevCustomer &&
                      navigate(`/admin/online-store/customers/${prevCustomer.id}`, {
                        state: { customer: prevCustomer, allCustomers },
                      })
                    }
                    className="p-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed shadow-2xs transition"
                    title={
                      prevCustomer
                        ? `Previous: ${prevCustomer.name || prevCustomer.email}`
                        : "No previous customer"
                    }
                  >
                    <ChevronUp className="w-4 h-4" strokeWidth={2} />
                  </button>

                  {/* Next Customer */}
                  <button
                    type="button"
                    disabled={!nextCustomer}
                    onClick={() =>
                      nextCustomer &&
                      navigate(`/admin/online-store/customers/${nextCustomer.id}`, {
                        state: { customer: nextCustomer, allCustomers },
                      })
                    }
                    className="p-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed shadow-2xs transition"
                    title={
                      nextCustomer
                        ? `Next: ${nextCustomer.name || nextCustomer.email}`
                        : "No next customer"
                    }
                  >
                    <ChevronDown className="w-4 h-4" strokeWidth={2} />
                  </button>
                </div>
              </div>

              {/* 2. SUMMARY METRICS ROW */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3">
                {/* Amount spent */}
                <div>
                  <div className="text-xs font-medium text-slate-500 border-b border-dotted border-slate-400 inline-block cursor-help">
                    Amount spent
                  </div>
                  <div className="text-base sm:text-lg font-bold text-slate-900 mt-1">
                    {amountSpent}
                  </div>
                </div>

                {/* Orders */}
                <div>
                  <div className="text-xs font-medium text-slate-500 border-b border-dotted border-slate-400 inline-block cursor-help">
                    Orders
                  </div>
                  <div className="text-base sm:text-lg font-bold text-slate-900 mt-1">
                    {ordersCount}
                  </div>
                </div>

                {/* Customer since */}
                <div>
                  <div className="text-xs font-medium text-slate-500 border-b border-dotted border-slate-400 inline-block cursor-help">
                    Customer since
                  </div>
                  <div className="text-base sm:text-lg font-bold text-slate-900 mt-1">
                    {customerSince}
                  </div>
                </div>

                {/* RFM group */}
                <div>
                  <div className="text-xs font-medium text-slate-500">RFM group</div>
                  <div className="text-base sm:text-lg font-bold text-slate-900 mt-1">
                    {rfmGroup}
                  </div>
                </div>
              </div>

              {/* 3. MAIN CONTENT: 2-COLUMN LAYOUT */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                {/* LEFT COLUMN (2/3 width) */}
                <div className="lg:col-span-2 space-y-6">
                  {/* CARD 1: LAST ORDER PLACED */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs">
                    {/* Header */}
                    <div className="flex items-center justify-between mb-4">
                      <h2 className="text-base font-bold text-slate-900">Last order placed</h2>
                      {latestOrder && (
                        <div className="flex items-center gap-3">
                          <Link
                            to={`/admin/online-store/orders?search=${encodeURIComponent(customer.email || "")}`}
                            className="text-xs font-semibold text-slate-600 hover:text-orange-600 hover:underline"
                          >
                            View all orders
                          </Link>
                          <Link
                            to="/admin/online-store/orders/create"
                            className="px-3.5 py-1.5 text-xs font-semibold bg-orange-600 text-white rounded-lg hover:bg-brand-navy-700 transition"
                          >
                            Create order
                          </Link>
                        </div>
                      )}
                    </div>

                    {/* EMPTY STATE (No orders placed yet) */}
                    {!latestOrder ? (
                      <div className="flex items-center justify-between gap-6 py-2">
                        <div>
                          <p className="text-xs sm:text-sm text-slate-500 mb-4">
                            This customer hasn't placed any orders yet
                          </p>
                          <Link
                            to="/admin/online-store/orders/create"
                            className="inline-block px-4 py-2 text-xs sm:text-sm font-semibold border border-slate-300 rounded-lg bg-white hover:bg-slate-50 text-slate-800 transition"
                          >
                            Create order
                          </Link>
                        </div>

                        {/* Order Graphic Illustration */}
                        <div className="shrink-0 w-24 h-24 sm:w-28 sm:h-28">
                          <svg
                            viewBox="0 0 120 120"
                            fill="none"
                            className="w-full h-full drop-shadow-sm"
                          >
                            <rect
                              x="25"
                              y="15"
                              width="70"
                              height="90"
                              rx="8"
                              fill="rgba(24,24,27,0.06)"
                              stroke="rgba(24,24,27,0.22)"
                              strokeWidth="2"
                            />
                            <path
                              d="M75 15v16h16"
                              fill="rgba(24,24,27,0.12)"
                              stroke="rgba(24,24,27,0.22)"
                              strokeWidth="2"
                            />
                            <rect x="36" y="28" width="28" height="6" rx="3" fill="#B08D57" />
                            <rect
                              x="36"
                              y="42"
                              width="48"
                              height="4"
                              rx="2"
                              fill="rgba(24,24,27,0.12)"
                            />
                            <rect
                              x="36"
                              y="52"
                              width="48"
                              height="4"
                              rx="2"
                              fill="rgba(24,24,27,0.12)"
                            />
                            <rect
                              x="36"
                              y="68"
                              width="16"
                              height="16"
                              rx="4"
                              fill="#B08D57"
                              opacity="0.85"
                            />
                            <rect
                              x="58"
                              y="72"
                              width="26"
                              height="4"
                              rx="2"
                              fill="rgba(24,24,27,0.22)"
                            />
                            <rect
                              x="58"
                              y="80"
                              width="18"
                              height="4"
                              rx="2"
                              fill="rgba(24,24,27,0.22)"
                            />
                            <circle cx="60" cy="108" r="16" fill="#B08D57" opacity="0.15" />
                            <path
                              d="M54 108l4 4 8-8"
                              stroke="#B08D57"
                              strokeWidth="2.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </div>
                      </div>
                    ) : (
                      /* HAS ORDERS STATE */
                      <div>
                        {/* Test Order Warning Banner */}
                        <div className="bg-[rgba(234,88,12,0.08)] border border-orange-200 text-orange-700 rounded-xl px-4 py-2.5 text-xs font-medium flex items-center gap-2 mb-4">
                          <AlertCircle
                            className="w-4 h-4 text-orange-600 shrink-0"
                            strokeWidth={2}
                          />
                          <span>This is a test order. Payment not processed.</span>
                        </div>

                        {/* Order Header / Details */}
                        <div className="border border-slate-200 rounded-xl p-4 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Link
                                to="/admin/online-store/orders"
                                className="px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-900 hover:bg-slate-200 transition"
                              >
                                #{latestOrder.order_number}
                              </Link>
                              {/* Canceled badge */}
                              {String(latestOrder.status || "")
                                .toLowerCase()
                                .startsWith("cancel") && (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                                  <span className="w-1.5 h-1.5 rounded-full bg-slate-500" />
                                  Canceled
                                </span>
                              )}
                              {/* Payment badge */}
                              {(() => {
                                const ps = String(
                                  latestOrder.payment_status || "pending"
                                ).toLowerCase();
                                const labels = {
                                  paid: "Paid",
                                  partially_paid: "Partially paid",
                                  partially_refunded: "Partially refunded",
                                  refunded: "Refunded",
                                };
                                const label = labels[ps] || "Payment pending";
                                const pending = !labels[ps];
                                return (
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                      pending
                                        ? "bg-orange-50 text-orange-700 border border-orange-200"
                                        : "bg-slate-100 text-charcoal-navy"
                                    }`}
                                  >
                                    <span
                                      className={`w-1.5 h-1.5 rounded-full ${
                                        pending ? "bg-orange-700" : "bg-charcoal-navy"
                                      }`}
                                    />
                                    {label}
                                  </span>
                                );
                              })()}
                              {/* Fulfillment badge */}
                              {String(latestOrder.status || "")
                                .toLowerCase()
                                .startsWith("cancel") ? null : latestOrder.fulfillment_status ===
                                "fulfilled" ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-charcoal-navy">
                                  <span className="w-1.5 h-1.5 rounded-full bg-charcoal-navy" />
                                  Fulfilled
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-50 text-orange-700 border border-orange-200">
                                  <span className="w-1.5 h-1.5 rounded-full bg-orange-600" />
                                  Unfulfilled
                                </span>
                              )}
                            </div>
                            <div className="text-sm font-bold text-slate-900">
                              {formatAmount(latestOrder.total || 0, storeCurrency)}
                            </div>
                          </div>

                          <p className="text-xs text-slate-500">
                            {formatDateTime(latestOrder.created_at)} from{" "}
                            {latestOrder.channel || "Online Store"}
                          </p>

                          {/* Line items */}
                          <div className="divide-y divide-slate-100 pt-2 border-t border-slate-100">
                            {Array.isArray(latestOrder.items) && latestOrder.items.length > 0 ? (
                              latestOrder.items.map((item, idx) => (
                                <div
                                  key={item.id || idx}
                                  className="py-2.5 flex items-center justify-between gap-4"
                                >
                                  <div className="flex items-center gap-3 min-w-0">
                                    {item.image_url ? (
                                      <img
                                        src={item.image_url}
                                        alt={item.product_name}
                                        className="w-12 h-12 rounded-lg border border-slate-200 object-cover bg-slate-50 shrink-0"
                                      />
                                    ) : (
                                      <div className="w-12 h-12 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-400 shrink-0">
                                        <Package className="w-6 h-6" strokeWidth={1.5} />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                                        {item.product_name}
                                      </p>
                                      {item.sku && (
                                        <p className="text-[11px] text-slate-400">{item.sku}</p>
                                      )}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-6 text-xs text-slate-700 shrink-0">
                                    <span className="text-slate-500">x {item.quantity}</span>
                                    <span className="font-semibold text-slate-900 w-16 text-right">
                                      {formatAmount(item.unit_price || 0, storeCurrency)}
                                    </span>
                                  </div>
                                </div>
                              ))
                            ) : (
                              <p className="text-xs text-slate-400 py-2">
                                No product details recorded for this order.
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* CARD 2: BLOCKS SECTION */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs">
                    <div className="flex items-center gap-2 mb-3">
                      <LayoutGrid className="w-4 h-4 text-slate-700" strokeWidth={2} />
                      <h2 className="text-sm font-bold text-slate-900">Blocks</h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowBlocksModal(true)}
                      className="w-full py-2.5 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50/50 rounded-xl transition text-center shadow-2xs"
                    >
                      + Block
                    </button>
                  </div>

                  {/* CARD 3: TIMELINE SECTION */}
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
                              className="px-3.5 py-1.5 text-xs font-semibold rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed bg-slate-200 text-slate-700 hover:bg-slate-300"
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
                                        ) : ev.type === "order_placed" ? (
                                          <div>
                                            <span>This customer placed test order </span>
                                            <span className="font-bold text-slate-900 bg-slate-200 px-1.5 py-0.5 rounded text-[11px]">
                                              #{ev.order_number}
                                            </span>
                                            <span> on {ev.channel || "Online Store"}.</span>
                                          </div>
                                        ) : ev.type === "order_email" ? (
                                          <div>
                                            <div>
                                              <span>Order Confirmation email for test order </span>
                                              <span className="font-bold text-slate-900 bg-slate-200 px-1.5 py-0.5 rounded text-[11px]">
                                                #{ev.order_number}
                                              </span>
                                              <span> sent to this customer ({ev.email}).</span>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const match = orders.find(
                                                  (o) => o.order_number === ev.order_number
                                                );
                                                setActiveEmailOrder(
                                                  match || {
                                                    order_number: ev.order_number,
                                                    total: "0.00",
                                                    items: [],
                                                  }
                                                );
                                              }}
                                              className="mt-1.5 px-2.5 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-md text-slate-700 hover:bg-slate-50 transition shadow-2xs"
                                            >
                                              View email
                                            </button>
                                          </div>
                                        ) : (
                                          <span>{ev.description || ev.title}</span>
                                        )}
                                      </div>

                                      <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">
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
                        <p className="text-xs text-slate-400 pl-6">No recorded activity yet.</p>
                      )}
                    </div>
                  </div>
                </div>

                {/* RIGHT SIDEBAR COLUMN (1/3 width) */}
                <div className="space-y-6">
                  {/* CARD 1: CONTACT INFORMATION */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between" ref={contactMenuRef}>
                      <h2 className="text-sm font-bold text-slate-900">Contact information</h2>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setIsContactMenuOpen((v) => !v)}
                          className="text-slate-400 hover:text-slate-700 text-sm font-bold p-1 rounded transition"
                        >
                          •••
                        </button>
                        {isContactMenuOpen && (
                          <div className="absolute right-0 mt-1 w-36 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-30 text-xs">
                            <button
                              type="button"
                              onClick={handleOpenEditCustomer}
                              className="w-full text-left px-3.5 py-2 hover:bg-slate-50 text-slate-700"
                            >
                              Edit contact
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Email link with copy icon */}
                    <div>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`mailto:${customer.email}`}
                          className="text-xs sm:text-sm font-semibold text-blue-600 hover:underline truncate"
                        >
                          {customer.email || "No email address"}
                        </a>
                        {customer.email && (
                          <button
                            type="button"
                            onClick={() => handleCopyEmail(customer.email)}
                            className="text-slate-400 hover:text-slate-700 transition"
                            title="Copy email"
                          >
                            {copiedEmail ? (
                              <Icon name="check" className="h-3.5 w-3.5" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                            )}
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Will receive notifications in English
                      </p>
                    </div>

                    {/* Phone number */}
                    {(customer.phone || defaultAddress?.phone) && (
                      <div className="pt-2 border-t border-slate-100 text-xs text-slate-700">
                        <span className="text-slate-400">Phone: </span>
                        <span>{customer.phone || defaultAddress?.phone}</span>
                      </div>
                    )}
                  </div>

                  {/* CARD 2: DEFAULT ADDRESS */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">Default address</h2>
                      {defaultAddress && canManage && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAddress(defaultAddress);
                            setAddressModalError("");
                            setShowAddressModal(true);
                          }}
                          className="text-xs font-semibold text-slate-600 hover:text-orange-600 hover:underline"
                        >
                          Manage
                        </button>
                      )}
                    </div>

                    {defaultAddress ? (
                      <div className="text-xs text-slate-700 space-y-1 leading-relaxed">
                        <div className="font-semibold text-slate-900">
                          {[defaultAddress.first_name, defaultAddress.last_name]
                            .filter(Boolean)
                            .join(" ") || customerName}
                        </div>
                        {defaultAddress.company && <div>{defaultAddress.company}</div>}
                        {defaultAddress.address_line_1 && defaultAddress.address_line_1 !== "—" && (
                          <div>{defaultAddress.address_line_1}</div>
                        )}
                        {defaultAddress.address_line_2 && (
                          <div>{defaultAddress.address_line_2}</div>
                        )}
                        {([defaultAddress.city, defaultAddress.state, defaultAddress.postal_code]
                          .filter((p) => p && p !== "—")
                          .join(" ") ||
                          null) && (
                          <div>
                            {[defaultAddress.city, defaultAddress.state, defaultAddress.postal_code]
                              .filter((p) => p && p !== "—")
                              .join(" ")}
                          </div>
                        )}
                        {defaultAddress.country && defaultAddress.country !== "—" && (
                          <div>{defaultAddress.country}</div>
                        )}
                        {defaultAddress.phone && (
                          <div className="text-slate-500 mt-1">{defaultAddress.phone}</div>
                        )}
                      </div>
                    ) : (
                      <div>
                        <p className="text-xs text-slate-500 mb-3">No address provided</p>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAddress(null);
                              setAddressModalError("");
                              setShowAddressModal(true);
                            }}
                            className="text-xs font-semibold text-blue-600 hover:underline"
                          >
                            + Add address
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* CARD 3: MARKETING SUBSCRIPTIONS */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-2">
                    <h2 className="text-sm font-bold text-slate-900">Marketing subscriptions</h2>
                    <p className="text-xs font-medium text-slate-700">
                      {customer.email_subscription_status === "subscribed"
                        ? "Email"
                        : "Not subscribed to any channels"}
                    </p>
                  </div>

                  {/* CARD 4: TAX DETAILS */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-2">
                    <h2 className="text-sm font-bold text-slate-900">Tax details</h2>
                    <p className="text-xs text-slate-700">Collect tax</p>
                  </div>

                  {/* CARD 5: STORE CREDIT */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-2">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">Store credit</h2>
                      <button
                        type="button"
                        onClick={() => showToast("Store credit balance is $0.00.")}
                        className="text-slate-400 hover:text-slate-700 transition"
                        title="Edit store credit"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                    </div>
                    <p className="text-xs text-slate-500">None</p>
                  </div>

                  {/* CARD 6: TAGS */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">Tags</h2>
                      <button
                        type="button"
                        onClick={() => setShowTagInput((v) => !v)}
                        className="text-slate-400 hover:text-slate-700 transition font-bold"
                        title="Add tag"
                      >
                        <Icon name="plus" className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Tag list */}
                    <div className="flex flex-wrap gap-1.5">
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200"
                        >
                          <span>{t}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(t)}
                            className="text-slate-400 hover:text-slate-700"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>

                    {showTagInput && (
                      <div className="pt-2">
                        <input
                          type="text"
                          value={tagInput}
                          onChange={(e) => setTagInput(e.target.value)}
                          onKeyDown={handleAddTag}
                          placeholder="Type tag & press enter"
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-300 text-slate-900 outline-none focus:border-slate-500 bg-white"
                        />
                      </div>
                    )}
                  </div>

                  {/* CARD 7: NOTES */}
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">Notes</h2>
                      <button
                        type="button"
                        onClick={() => {
                          setNotesInput(notes);
                          setIsEditingNotes((v) => !v);
                        }}
                        className="text-slate-400 hover:text-slate-700 transition"
                        title="Edit note"
                      >
                        <Pencil className="w-3.5 h-3.5" strokeWidth={2} />
                      </button>
                    </div>

                    {isEditingNotes ? (
                      <div className="space-y-2">
                        <textarea
                          value={notesInput}
                          onChange={(e) => setNotesInput(e.target.value)}
                          rows={3}
                          placeholder="Add customer note..."
                          className="w-full p-2.5 text-xs rounded-lg border border-slate-300 text-slate-900 outline-none focus:border-slate-500 bg-white"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setIsEditingNotes(false)}
                            className="px-3 py-1 text-xs text-slate-600 hover:text-orange-600 font-medium"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveNotes}
                            className="px-3 py-1 text-xs font-semibold bg-orange-600 text-white rounded-md hover:bg-orange-600/90"
                          >
                            Save
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 leading-relaxed whitespace-pre-wrap">
                        {notes || "None"}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* MODAL 1: VIEW EMAIL MODAL */}
          {activeEmailOrder && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-fade-in">
              <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">Order Confirmation email</h3>
                  <button
                    type="button"
                    onClick={() => setActiveEmailOrder(null)}
                    className="text-slate-400 hover:text-slate-700 text-lg font-bold p-1"
                  >
                    <Icon name="x" className="h-4 w-4" />
                  </button>
                </div>

                <div className="p-6 overflow-y-auto space-y-4 text-xs">
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-slate-600 space-y-1">
                    <div>
                      <span className="font-semibold text-slate-800">Subject: </span>
                      Order #{activeEmailOrder.order_number} confirmed
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">From: </span>
                      Store Notifications &lt;store@vendra.com&gt;
                    </div>
                    <div>
                      <span className="font-semibold text-slate-800">To: </span>
                      {customer?.email}
                    </div>
                  </div>

                  <div className="border border-slate-200 rounded-xl p-6 space-y-4 bg-white">
                    <div className="border-b border-slate-100 pb-4">
                      <h4 className="text-lg font-bold text-slate-900">
                        Thank you for your purchase!
                      </h4>
                      <p className="text-xs text-slate-500 mt-1">
                        Hi {customer?.first_name || "there"}, we're getting your order ready to be
                        shipped. We will notify you when it has been sent.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="font-semibold text-slate-800">
                        Order #{activeEmailOrder.order_number}
                      </div>
                      <div className="divide-y divide-slate-100">
                        {Array.isArray(activeEmailOrder.items) &&
                        activeEmailOrder.items.length > 0 ? (
                          activeEmailOrder.items.map((it, i) => (
                            <div key={i} className="py-2 flex justify-between items-center text-xs">
                              <span className="text-slate-800 font-medium">
                                {it.product_name}{" "}
                                <span className="text-slate-400">× {it.quantity}</span>
                              </span>
                              <span className="font-semibold text-slate-900">
                                {formatAmount(it.total || it.unit_price || 0, storeCurrency)}
                              </span>
                            </div>
                          ))
                        ) : (
                          <div className="py-2 text-slate-500">Test items included in order</div>
                        )}
                      </div>
                      <div className="pt-2 border-t border-slate-200 flex justify-between items-center font-bold text-sm text-slate-900">
                        <span>Total:</span>
                        <span>{formatAmount(activeEmailOrder.total || 0, storeCurrency)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="px-6 py-3 border-t border-slate-100 bg-slate-50 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setActiveEmailOrder(null)}
                    className="px-4 py-2 text-xs font-semibold bg-orange-600 text-white rounded-lg hover:bg-orange-600/90 transition"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL 2: BLOCKS MODAL */}
          {showBlocksModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
              <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-xl p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
                  <LayoutGrid className="w-6 h-6" strokeWidth={2} />
                </div>
                <h3 className="text-base font-bold text-slate-900">Customer Blocks</h3>
                <p className="text-xs text-slate-500">
                  Custom customer blocks allow displaying app extensions, loyalty data, and custom
                  metadata directly on the profile.
                </p>
                <button
                  type="button"
                  onClick={() => setShowBlocksModal(false)}
                  className="w-full py-2 text-xs font-semibold bg-orange-600 text-white rounded-xl hover:bg-orange-600/90 transition"
                >
                  Close
                </button>
              </div>
            </div>
          )}

          {/* MODAL 3: EDIT CUSTOMER MODAL */}
          {showEditCustomerModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
              <div className="bg-white rounded-2xl max-w-md w-full border border-slate-200 shadow-2xl p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                  <h3 className="text-base font-bold text-slate-900">Edit Customer</h3>
                  <button
                    type="button"
                    onClick={() => setShowEditCustomerModal(false)}
                    className="text-slate-400 hover:text-slate-700 text-lg font-bold"
                  >
                    <Icon name="x" className="h-4 w-4" />
                  </button>
                </div>

                {editCustomerError && (
                  <div className="p-3 text-xs bg-red-50 text-red-600 rounded-lg border border-red-200">
                    {editCustomerError}
                  </div>
                )}

                <form onSubmit={handleSaveCustomerEdit} className="space-y-3.5 text-xs">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">First name</label>
                    <input
                      type="text"
                      value={editFormData.first_name}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, first_name: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 outline-none focus:border-slate-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Last name</label>
                    <input
                      type="text"
                      value={editFormData.last_name}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, last_name: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 outline-none focus:border-slate-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Email address</label>
                    <input
                      type="email"
                      value={editFormData.email}
                      onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 outline-none focus:border-slate-500 bg-white"
                    />
                  </div>

                  <div>
                    <label className="block font-medium text-slate-700 mb-1">Phone number</label>
                    <div className="flex items-center gap-2">
                      <div className="relative" ref={editDropdownRef}>
                        <button
                          type="button"
                          onClick={() => setIsEditCountryDropdownOpen((prev) => !prev)}
                          className={`flex items-center gap-1.5 h-9.5 px-3 border rounded-lg bg-white text-sm hover:border-slate-400 focus:outline-none transition cursor-pointer select-none ${
                            isEditCountryDropdownOpen
                              ? "border-orange-600 ring-1 ring-orange-600"
                              : "border-slate-300"
                          }`}
                          title={`${editSelectedCountry.name} (${editSelectedCountry.callingCode})`}
                          aria-haspopup="listbox"
                          aria-expanded={isEditCountryDropdownOpen}
                        >
                          <span className="text-base leading-none">{editSelectedCountry.flag}</span>
                          <span className="font-mono text-xs font-semibold text-slate-700">
                            {editSelectedCountry.callingCode}
                          </span>
                          <Icon name="chevron-down" className="h-3 w-3 text-slate-400" />
                        </button>

                        {isEditCountryDropdownOpen && (
                          <div className="absolute left-0 top-full mt-1.5 w-72 max-h-72 bg-white border border-slate-200 rounded-xl shadow-xl z-50 flex flex-col overflow-hidden text-xs">
                            <div className="p-2 border-b border-slate-100 bg-slate-50 sticky top-0 z-10">
                              <div className="relative flex items-center">
                                <span className="absolute left-2.5 text-slate-400 pointer-events-none">
                                  <Icon name="search" className="h-3.5 w-3.5" />
                                </span>
                                <input
                                  ref={editSearchInputRef}
                                  type="text"
                                  value={editCountrySearch}
                                  onChange={(e) => setEditCountrySearch(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      if (filteredEditCountries.length > 0) {
                                        handleSelectEditCountry(filteredEditCountries[0]);
                                      }
                                    } else if (e.key === "Escape") {
                                      setIsEditCountryDropdownOpen(false);
                                    }
                                  }}
                                  placeholder="Search country or code..."
                                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg outline-none focus:border-orange-600 focus:ring-1 focus:ring-orange-600 text-slate-800"
                                />
                              </div>
                            </div>

                            <div className="overflow-y-auto max-h-56 py-1 divide-y divide-slate-50">
                              {filteredEditCountries.length === 0 ? (
                                <div className="py-4 text-center text-slate-400">
                                  No countries found
                                </div>
                              ) : (
                                filteredEditCountries.map((c) => {
                                  const isSelected = c.code === editSelectedCountry.code;
                                  return (
                                    <button
                                      key={c.code}
                                      type="button"
                                      onClick={() => handleSelectEditCountry(c)}
                                      className={`w-full flex items-center justify-between px-3 py-2 text-left hover:bg-slate-50 transition cursor-pointer ${
                                        isSelected
                                          ? "bg-amber-50/70 font-semibold text-slate-900"
                                          : "text-slate-700"
                                      }`}
                                    >
                                      <div className="flex items-center gap-2 min-w-0 pr-2">
                                        <span className="text-base leading-none shrink-0">
                                          {c.flag}
                                        </span>
                                        <span className="truncate">{c.name}</span>
                                        <span className="text-[10px] text-slate-400 shrink-0 uppercase">
                                          ({c.code})
                                        </span>
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        <span className="font-mono text-[11px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                                          {c.callingCode}
                                        </span>
                                        {isSelected && (
                                          <Icon
                                            name="check"
                                            className="h-3.5 w-3.5 text-orange-600"
                                          />
                                        )}
                                      </div>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      <input
                        type="tel"
                        value={editPhoneNumber}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditPhoneNumber(val);
                          if (editPhoneError) {
                            const check = validatePhone(val, editSelectedCountry.code);
                            if (check.valid || !val.trim()) {
                              setEditPhoneError("");
                            }
                          }
                        }}
                        onBlur={() => {
                          if (editPhoneNumber.trim()) {
                            const check = validatePhone(editPhoneNumber, editSelectedCountry.code);
                            setEditPhoneError(check.valid ? "" : check.error);
                          }
                        }}
                        placeholder={editSelectedCountry.placeholder || "412 345 678"}
                        className={`flex-1 px-3 py-2 text-sm rounded-lg border bg-white transition outline-none ${
                          editPhoneError
                            ? "border-red-400 bg-red-50/20 focus:border-red-500"
                            : "border-slate-300 text-slate-900 focus:border-orange-600 focus:ring-1 focus:ring-orange-600"
                        }`}
                      />
                    </div>
                    {editPhoneError ? (
                      <p className="mt-1 text-xs text-red-500">{editPhoneError}</p>
                    ) : null}
                  </div>

                  <div className="pt-2">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={editFormData.email_subscription_status === "subscribed"}
                        onChange={(e) =>
                          setEditFormData({
                            ...editFormData,
                            email_subscription_status: e.target.checked
                              ? "subscribed"
                              : "not_subscribed",
                          })
                        }
                        className="h-4 w-4 rounded border-slate-300 accent-orange-600"
                      />
                      <span className="text-slate-700 font-medium">
                        Customer agreed to receive marketing emails
                      </span>
                    </label>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setShowEditCustomerModal(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-orange-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingCustomer}
                      className="px-4 py-2 text-xs font-semibold bg-orange-600 text-white rounded-xl hover:bg-orange-600/90 disabled:opacity-50 transition"
                    >
                      {savingCustomer ? "Saving..." : "Save changes"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* MODAL 4: DELETE CUSTOMER CONFIRMATION MODAL */}
          {showDeleteModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
              <div className="bg-white rounded-2xl max-w-sm w-full border border-slate-200 shadow-2xl p-6 text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
                  <Trash2 className="w-6 h-6" strokeWidth={2} />
                </div>
                <h3 className="text-base font-bold text-slate-900">Delete customer?</h3>
                <p className="text-xs text-slate-500">
                  Are you sure you want to delete {customerName}? This action cannot be undone.
                </p>
                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowDeleteModal(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleDeleteCustomer}
                    className="px-4 py-2 text-xs font-semibold bg-red-600 text-white rounded-xl hover:bg-red-700 disabled:opacity-50 transition"
                  >
                    {isDeleting ? "Deleting..." : "Delete customer"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* MODAL 5: ADDRESS MODAL */}
          {showAddressModal && (
            <AddressModal
              isOpen={showAddressModal}
              onClose={() => {
                setShowAddressModal(false);
                setEditingAddress(null);
              }}
              onSave={handleSaveAddress}
              initialData={editingAddress}
              title={editingAddress ? "Edit Default Address" : "Add Default Address"}
              saving={savingAddress}
              apiError={addressModalError}
            />
          )}
        </main>
      </div>
    </div>
  );
}
