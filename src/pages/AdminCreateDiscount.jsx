import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import AdminSidebar, { AdminHeader } from "@/components/AdminSidebar";
import { apiGet, apiPatch, apiPost } from "@/lib/api";
import { ALL_COUNTRIES } from "@/lib/countries";
import Icon from "@/components/Icons";
import {
  TYPE_CONFIG,
  inputClass,
  numberInputClass,
  cardClass,
  generateDiscountCode,
} from "@/components/admin/AdminCreateDiscountUtils";
import { ItemPickerModal } from "@/components/admin/AdminCreateDiscountItemPickerModal";

export default function AdminCreateDiscount({ initialType }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { discountType: routeParamType, discountId } = useParams();
  const isEdit = Boolean(discountId);
  const [editType, setEditType] = useState("");
  const [searchParams] = useSearchParams();

  // Resolve discount type
  const resolvedType = useMemo(() => {
    if (isEdit && editType) return editType;
    const raw = initialType || routeParamType || searchParams.get("type") || "";
    if (raw.includes("buy-x") || raw.includes("buy_x")) return "buy-x-get-y";
    if (raw.includes("order")) return "amount-off-order";
    if (raw.includes("ship")) return "free-shipping";
    if (raw.includes("product")) return "amount-off-products";
    if (location.pathname.includes("buy-x-get-y")) return "buy-x-get-y";
    if (location.pathname.includes("amount-off-order")) return "amount-off-order";
    if (location.pathname.includes("free-shipping")) return "free-shipping";
    return "amount-off-products";
  }, [isEdit, editType, initialType, routeParamType, searchParams, location.pathname]);

  const typeConfig = TYPE_CONFIG[resolvedType] || TYPE_CONFIG["amount-off-products"];

  // Form State: Method & Identity
  const [method, setMethod] = useState("code"); // 'code' | 'automatic'
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");

  // Form State: Value (Amount off products / Amount off order)
  const [valueType, setValueType] = useState("percentage"); // 'percentage' | 'fixed_amount'
  const [discountValue, setDiscountValue] = useState("");

  // Form State: Applies to (Amount off products)
  const [appliesToType, setAppliesToType] = useState("products"); // 'products' | 'collections'
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [selectedCollections, setSelectedCollections] = useState([]);
  const [oncePerOrder, setOncePerOrder] = useState(false);

  // Form State: Buy X get Y
  const [buyRequirementType] = useState("quantity"); // 'quantity' | 'amount'
  const [buyRequirementValue, setBuyRequirementValue] = useState("1");
  const [buySourceType, setBuySourceType] = useState("products"); // 'products' | 'collections'
  const [buySelectedProducts, setBuySelectedProducts] = useState([]);
  const [buySelectedCollections, setBuySelectedCollections] = useState([]);

  const [getYQuantity, setGetYQuantity] = useState("1");
  const [getYSourceType, setGetYSourceType] = useState("products");
  const [getYSelectedProducts, setGetYSelectedProducts] = useState([]);
  const [getYSelectedCollections, setGetYSelectedCollections] = useState([]);
  const [getYDiscountType] = useState("free"); // 'percentage' | 'amount' | 'free'
  const [getYDiscountValue] = useState("");
  const [hasMaxUsesPerOrder, setHasMaxUsesPerOrder] = useState(false);
  const [maxUsesPerOrder, setMaxUsesPerOrder] = useState("1");

  // Form State: Free Shipping
  const [countryScope, setCountryScope] = useState("all"); // 'all' | 'selected'
  const [selectedCountries, setSelectedCountries] = useState([]);
  const [countrySearch, setCountrySearch] = useState("");
  const [showCountryDropdown, setShowCountryDropdown] = useState(false);
  const [excludeShippingOver, setExcludeShippingOver] = useState(false);
  const [excludeShippingRateAmount, setExcludeShippingRateAmount] = useState("");

  // Form State: Minimum purchase requirements
  const [minRequirement, setMinRequirement] = useState("none"); // 'none' | 'amount' | 'quantity'
  const [minAmount, setMinAmount] = useState("");
  const [minQuantity, setMinQuantity] = useState("");

  // Form State: Customer eligibility
  const [eligibility, setEligibility] = useState("all"); // 'all' | 'segments' | 'customers'
  const [selectedSegment, setSelectedSegment] = useState("purchased");
  const [specificCustomers, setSpecificCustomers] = useState([]);

  // Form State: Maximum usage limits
  const [limitTotalUses, setLimitTotalUses] = useState(false);
  const [totalUsesLimit, setTotalUsesLimit] = useState("");
  const [limitOnePerCustomer, setLimitOnePerCustomer] = useState(false);

  // Form State: Combinations
  const [combinesWithProducts, setCombinesWithProducts] = useState(false);
  const [combinesWithOrders, setCombinesWithOrders] = useState(false);
  const [combinesWithShipping, setCombinesWithShipping] = useState(false);

  // Form State: Active Dates
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState("00:00");
  const [hasEndDate, setHasEndDate] = useState(false);
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("23:59");

  // Form State: Sidebar (Sales Channels & Tags)
  const [channelOnlineStore, setChannelOnlineStore] = useState(true);
  const [channelPOS, setChannelPOS] = useState(true);
  const [tags, setTags] = useState([]);
  const [tagInput, setTagInput] = useState("");

  // UI / Item Picker Modal State
  const [pickerModalOpen, setPickerModalOpen] = useState(false);
  const [pickerMode, setPickerMode] = useState("products"); // 'products' | 'collections' | 'customers'
  const [pickerTarget, setPickerTarget] = useState("applies_to"); // 'applies_to' | 'buy_x' | 'get_y'

  // Available data from backend
  const [availableProducts, setAvailableProducts] = useState([]);
  const [availableCollections, setAvailableCollections] = useState([]);
  const [availableCustomers, setAvailableCustomers] = useState([]);
  const [loadingData, setLoadingData] = useState(false);

  // Submission State
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverMessage, setServerMessage] = useState({ type: "", text: "" });

  const containerRef = useRef(null);

  // Prevent browser's native number input stepping on mouse wheel or trackpad scroll
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleWheel = (e) => {
      if (e.target && e.target.tagName === "INPUT" && e.target.type === "number") {
        e.preventDefault();
        e.target.blur();
      }
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", handleWheel);
    };
  }, []);

  // Fetch catalog data for pickers
  // Re-run on mount, whenever a picker opens, and when the tab regains focus, so a product
  // renamed elsewhere (another tab, the product page) always shows its latest title.
  const catalogRequestId = useRef(0);
  const loadCatalog = useCallback(async () => {
    const requestId = ++catalogRequestId.current;
    setLoadingData(true);
    const [prodRes, colRes, custRes] = await Promise.all([
      apiGet("/api/v1/catalog/products/"),
      apiGet("/api/v1/catalog/collections/"),
      apiGet("/api/v1/customers/"),
    ]);
    if (requestId !== catalogRequestId.current) return; // a newer load superseded this one

    if (prodRes.ok && Array.isArray(prodRes.data?.results || prodRes.data)) {
      const products = prodRes.data?.results || prodRes.data;
      setAvailableProducts(products);
      // Selected items are snapshots taken from an earlier list: refresh their titles by id
      const byId = new Map(products.map((p) => [p.id, p]));
      const refresh = (list) => {
        let changed = false;
        const next = list.map((p) => {
          const latest = byId.get(p.id);
          if (latest && latest.title !== p.title) {
            changed = true;
            return { ...p, ...latest };
          }
          return p;
        });
        return changed ? next : list;
      };
      setSelectedProducts(refresh);
      setBuySelectedProducts(refresh);
      setGetYSelectedProducts(refresh);
    }
    if (colRes.ok && Array.isArray(colRes.data?.results || colRes.data)) {
      setAvailableCollections(colRes.data?.results || colRes.data);
    }
    if (custRes.ok && Array.isArray(custRes.data?.results || custRes.data)) {
      setAvailableCustomers(custRes.data?.results || custRes.data);
    }
    setLoadingData(false);
  }, []);

  useEffect(() => {
    loadCatalog();
    window.addEventListener("focus", loadCatalog);
    return () => {
      window.removeEventListener("focus", loadCatalog);
      catalogRequestId.current++; // ignore any load still in flight
    };
  }, [loadCatalog]);

  // Edit mode: load the existing discount and prefill the form
  const [loadingDiscount, setLoadingDiscount] = useState(isEdit);
  useEffect(() => {
    if (!isEdit) return undefined;
    let active = true;
    (async () => {
      setLoadingDiscount(true);
      const res = await apiGet(`/api/v1/discounts/${discountId}/`);
      if (!active) return;
      setLoadingDiscount(false);
      if (!res.ok || !res.data) {
        setServerMessage({ type: "error", text: "Could not load this discount." });
        return;
      }
      const d = res.data;
      const stubs = (ids) =>
        (Array.isArray(ids) ? ids : []).map((p) => (typeof p === "object" ? p : { id: p }));
      const hasCodes = Array.isArray(d.codes) && d.codes.length > 0;
      const products = stubs(d.products);
      const numericValue = Number(d.value) || 0;

      if (d.discount_type === "buy_x_get_y") setEditType("buy-x-get-y");
      else if (d.discount_type === "fixed_amount" && numericValue === 0)
        setEditType("free-shipping");
      else if (products.length > 0) setEditType("amount-off-products");
      else setEditType("amount-off-order");

      setMethod(hasCodes ? "code" : "automatic");
      setCode(hasCodes ? d.codes[0] : "");
      setTitle(hasCodes ? "" : d.name || "");
      setValueType(d.discount_type === "fixed_amount" ? "fixed_amount" : "percentage");
      setDiscountValue(numericValue ? String(numericValue) : "");
      setSelectedProducts(products);
      setBuyRequirementValue(String(d.buy_quantity || 1));
      setGetYQuantity(String(d.get_quantity || 1));
      setBuySelectedProducts(stubs(d.buy_products));
      setGetYSelectedProducts(stubs(d.get_products));
      if (d.minimum_order_amount) {
        setMinRequirement("amount");
        setMinAmount(String(Number(d.minimum_order_amount)));
      }
      if (d.usage_limit) {
        setLimitTotalUses(true);
        setTotalUsesLimit(String(d.usage_limit));
      }
      setLimitOnePerCustomer(Boolean(d.per_customer_limit));
      const customerStubs = stubs(d.customers);
      if (customerStubs.length > 0) {
        setEligibility("customers");
        setSpecificCustomers(customerStubs);
      }
      if (d.starts_at) {
        setStartDate(d.starts_at.slice(0, 10));
        setStartTime(d.starts_at.slice(11, 16) || "00:00");
      }
      if (d.ends_at) {
        setHasEndDate(true);
        setEndDate(d.ends_at.slice(0, 10));
        setEndTime(d.ends_at.slice(11, 16) || "23:59");
      }
      loadCatalog(); // resolve product titles for the prefilled ids
    })();
    return () => {
      active = false;
    };
  }, [isEdit, discountId, loadCatalog]);

  // Tag chip handler
  const handleAddTag = (e) => {
    if ((e.key === "Enter" || e.key === ",") && tagInput.trim()) {
      e.preventDefault();
      const clean = tagInput.trim().replace(/^,|,$/g, "");
      if (clean && !tags.includes(clean)) {
        setTags([...tags, clean]);
      }
      setTagInput("");
    }
  };

  const handleRemoveTag = (t) => {
    setTags(tags.filter((item) => item !== t));
  };

  // Open item picker modal
  const openPicker = (mode, target) => {
    setPickerMode(mode);
    setPickerTarget(target);
    setPickerModalOpen(true);
    loadCatalog(); // fetch the latest product titles each time the picker opens
  };

  // Validation
  const validateForm = () => {
    const errs = {};
    if (method === "code" && !code.trim()) {
      errs.code = "Discount code cannot be empty.";
    }
    if (method === "automatic" && !title.trim()) {
      errs.title = "Discount title cannot be empty.";
    }

    if (resolvedType === "amount-off-products" || resolvedType === "amount-off-order") {
      if (!discountValue || Number(discountValue) <= 0) {
        errs.value = "Enter a valid discount value greater than 0.";
      }
      if (valueType === "percentage" && Number(discountValue) > 100) {
        errs.value = "Percentage discount cannot exceed 100%.";
      }
    }

    if (resolvedType === "amount-off-products") {
      if (appliesToType === "products" && selectedProducts.length === 0) {
        errs.appliesTo = "Select at least one product.";
      }
      if (appliesToType === "collections" && selectedCollections.length === 0) {
        errs.appliesTo = "Select at least one collection.";
      }
    }

    if (resolvedType === "buy-x-get-y") {
      if (!buyRequirementValue || Number(buyRequirementValue) < 1) {
        errs.buyQuantity = "Enter a buy quantity of at least 1.";
      }
      if (!getYQuantity || Number(getYQuantity) < 1) {
        errs.getYQuantity = "Enter a get quantity of at least 1.";
      }
      if (buySelectedProducts.length === 0) {
        errs.buyItems = "Select at least one product for 'Customer buys'.";
      }
      if (getYSelectedProducts.length === 0) {
        errs.getYItems = "Select at least one product for 'Customer gets'.";
      }
    }

    if (eligibility === "customers" && specificCustomers.length === 0) {
      errs.customers = "Select at least one customer, or choose 'All customers'.";
    }

    if (hasEndDate && endDate && startDate && endDate < startDate) {
      errs.endDate = "End date must be after the start date.";
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Submit Handler
  const handleSave = async (e) => {
    e?.preventDefault();
    if (!validateForm()) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    setSaving(true);
    setServerMessage({ type: "", text: "" });

    const finalName = method === "code" ? code.trim().toUpperCase() : title.trim();
    const finalCodes = method === "code" ? [code.trim().toUpperCase()] : [];

    // Map to backend DiscountSerializer fields
    const backendDiscountType =
      resolvedType === "buy-x-get-y"
        ? "buy_x_get_y"
        : resolvedType === "free-shipping"
          ? "fixed_amount"
          : valueType === "fixed_amount"
            ? "fixed_amount"
            : "percentage";

    const numericValue =
      resolvedType === "free-shipping" || resolvedType === "buy-x-get-y"
        ? 0
        : Number(discountValue) || 0;

    let targetProductIds = [];
    if (resolvedType === "amount-off-products" && appliesToType === "products") {
      targetProductIds = selectedProducts.map((p) => p.id);
    } else if (resolvedType === "amount-off-products" && appliesToType === "collections") {
      // The backend scopes a discount by product ids only, so expand each chosen collection
      // into its products (using the freshest copy from the collections list).
      const latestById = new Map(availableCollections.map((c) => [c.id, c]));
      const ids = new Set();
      selectedCollections.forEach((c) => {
        const full = latestById.get(c.id) || c;
        // effective_product_ids covers included collections and exclusions; `products` is only the collection's own
        const memberIds = Array.isArray(full.effective_product_ids)
          ? full.effective_product_ids
          : Array.isArray(full.products)
            ? full.products
            : [];
        memberIds.forEach((p) => ids.add(typeof p === "object" ? p.id : p));
      });
      targetProductIds = [...ids];
      if (targetProductIds.length === 0) {
        // Sending an empty list would apply the discount to the whole order.
        setSaving(false);
        setErrors((prev) => ({
          ...prev,
          appliesTo: "The selected collections have no products to discount.",
        }));
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    const payload = {
      name: finalName,
      discount_type: backendDiscountType,
      value: numericValue,
      ...(isEdit ? {} : { is_active: true }),
      codes: finalCodes,
      products: targetProductIds,
      usage_limit: limitTotalUses && totalUsesLimit ? Number(totalUsesLimit) : null,
      per_customer_limit: limitOnePerCustomer ? 1 : null,
      customers: eligibility === "customers" ? specificCustomers.map((c) => c.id) : [],
      starts_at: startDate ? `${startDate}T${startTime}:00Z` : new Date().toISOString(),
      ends_at: hasEndDate && endDate ? `${endDate}T${endTime}:00Z` : null,
      minimum_order_amount:
        resolvedType === "buy-x-get-y"
          ? null
          : minRequirement === "amount" && minAmount
            ? Number(minAmount)
            : null,
      ...(resolvedType === "buy-x-get-y"
        ? {
            buy_quantity: Number(buyRequirementValue) || 1,
            get_quantity: Number(getYQuantity) || 1,
            buy_products: buySelectedProducts.map((p) => p.id),
            get_products: getYSelectedProducts.map((p) => p.id),
          }
        : {}),
    };

    try {
      const res = isEdit
        ? await apiPatch(`/api/v1/discounts/${discountId}/`, payload)
        : await apiPost("/api/v1/discounts/", payload);
      if (res.ok) {
        setServerMessage({
          type: "success",
          text: `Discount "${finalName}" saved successfully.`,
        });
        setTimeout(() => {
          navigate("/admin/online-store/discounts");
        }, 800);
      } else {
        // Handle server error response cleanly
        const errDetail =
          res.formError ||
          (res.fieldErrors && Object.values(res.fieldErrors)[0]) ||
          res.data?.detail ||
          "Failed to save discount to server.";
        setServerMessage({
          type: "error",
          text: String(errDetail),
        });
      }
    } catch {
      setServerMessage({
        type: "error",
        text: "Network or server connection issue while saving discount.",
      });
    } finally {
      setSaving(false);
    }
  };

  // Dynamic Summary Computations
  const summaryTitle = method === "code" ? code || "No code yet" : title || "No title yet";
  const summaryMethodLabel = method === "code" ? "Code" : "Automatic";

  const summaryDetails = useMemo(() => {
    const lines = [];

    // 1. Offer value
    if (resolvedType === "amount-off-products") {
      const valStr = discountValue
        ? valueType === "percentage"
          ? `${discountValue}% off`
          : `$${discountValue} off`
        : "Discount off";
      const targetStr =
        appliesToType === "products"
          ? `${selectedProducts.length} product${selectedProducts.length === 1 ? "" : "s"}`
          : `${selectedCollections.length} collection${selectedCollections.length === 1 ? "" : "s"}`;
      lines.push(`${valStr} ${targetStr}`);
      if (oncePerOrder) lines.push("Applies once per order");
    } else if (resolvedType === "buy-x-get-y") {
      const buyStr =
        buyRequirementType === "quantity"
          ? `Buy ${buyRequirementValue || 1} item${buyRequirementValue === "1" ? "" : "s"}`
          : `Spend $${buyRequirementValue || "0.00"}`;
      const getValStr =
        getYDiscountType === "free"
          ? "free"
          : getYDiscountType === "percentage"
            ? `${getYDiscountValue || 0}% off`
            : `$${getYDiscountValue || 0} off`;
      lines.push(`${buyStr}, get ${getYQuantity || 1} item ${getValStr}`);
    } else if (resolvedType === "amount-off-order") {
      const valStr = discountValue
        ? valueType === "percentage"
          ? `${discountValue}% off entire order`
          : `$${discountValue} off entire order`
        : "Discount off order";
      lines.push(valStr);
    } else if (resolvedType === "free-shipping") {
      const countryStr =
        countryScope === "all"
          ? "All countries"
          : `${selectedCountries.length} selected countr${selectedCountries.length === 1 ? "y" : "ies"}`;
      lines.push(`Free shipping for ${countryStr}`);
      if (excludeShippingOver && excludeShippingRateAmount) {
        lines.push(`Excludes shipping rates over $${excludeShippingRateAmount}`);
      }
    }

    // 2. Minimum requirements
    if (resolvedType !== "buy-x-get-y") {
      if (minRequirement === "amount" && minAmount) {
        lines.push(`Minimum purchase of $${minAmount}`);
      } else if (minRequirement === "quantity" && minQuantity) {
        lines.push(`Minimum purchase of ${minQuantity} items`);
      } else {
        lines.push("No minimum requirements");
      }
    }

    // 3. Customer eligibility
    if (eligibility === "all") {
      lines.push("For all customers");
    } else if (eligibility === "segments") {
      lines.push("For selected customer segments");
    } else if (eligibility === "customers") {
      lines.push(
        `For ${specificCustomers.length} selected customer${specificCustomers.length === 1 ? "" : "s"}`
      );
    }

    // 4. Usage limits
    if (limitTotalUses && totalUsesLimit) {
      lines.push(`Limit of ${totalUsesLimit} uses in total`);
    }
    if (limitOnePerCustomer) {
      lines.push("One use per customer");
    }

    // 5. Combinations
    const activeCombos = [];
    if (combinesWithProducts) activeCombos.push("Product");
    if (combinesWithOrders) activeCombos.push("Order");
    if (combinesWithShipping && resolvedType !== "free-shipping") activeCombos.push("Shipping");
    if (activeCombos.length > 0) {
      lines.push(`Combines with ${activeCombos.join(", ")} discounts`);
    } else {
      lines.push("Can't combine with other discounts");
    }

    // 6. Active dates
    if (startDate) {
      const startFormatted = new Date(`${startDate}T00:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
      if (hasEndDate && endDate) {
        const endFormatted = new Date(`${endDate}T00:00:00`).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        lines.push(`Active from ${startFormatted} to ${endFormatted}`);
      } else {
        lines.push(`Active from ${startFormatted}`);
      }
    }

    return lines;
  }, [
    resolvedType,
    discountValue,
    valueType,
    appliesToType,
    selectedProducts,
    selectedCollections,
    oncePerOrder,
    buyRequirementType,
    buyRequirementValue,
    getYQuantity,
    getYDiscountType,
    getYDiscountValue,
    countryScope,
    selectedCountries,
    excludeShippingOver,
    excludeShippingRateAmount,
    minRequirement,
    minAmount,
    minQuantity,
    eligibility,
    specificCustomers,
    limitTotalUses,
    totalUsesLimit,
    limitOnePerCustomer,
    combinesWithProducts,
    combinesWithOrders,
    combinesWithShipping,
    startDate,
    hasEndDate,
    endDate,
  ]);

  return (
    <div
      ref={containerRef}
      className="min-h-screen overflow-x-clip bg-slate-100"
      style={{ overflowX: "clip" }}
    >
      <AdminHeader />

      <div className="flex min-h-[calc(100vh-56px)] lg:min-h-screen">
        <AdminSidebar />

        <main className="min-w-0 max-w-full flex-1 pb-16 admin-help-pad">
          {/* HEADER WITH BACK NAVIGATION & ACTIONS */}
          <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-slate-100/95 px-6 py-4 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <Link
                to="/admin/online-store/discounts"
                aria-label="Back to discounts"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 transition hover:bg-slate-100 hover:text-orange-600"
              >
                <ArrowLeft className="h-5 w-5" strokeWidth={2} />
              </Link>
              <div>
                <h1 className="text-xl font-semibold text-charcoal-navy">{typeConfig.title}</h1>
                <p className="text-xs text-slate-500">
                  {isEdit ? "Edit discount" : "Create discount"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate("/admin/online-store/discounts")}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Discard
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || loadingDiscount}
                className="rounded-lg bg-orange-600 px-5 py-2 text-sm font-semibold text-white transition hover:bg-black disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save discount"}
              </button>
            </div>
          </header>

          {/* SERVER MESSAGES */}
          {serverMessage.text && (
            <div className="mx-6 mt-4">
              <div
                className={`flex items-center gap-2 rounded-xl p-4 text-sm font-medium ${
                  serverMessage.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-red-50 text-red-800 border border-red-200"
                }`}
              >
                <Icon
                  name={serverMessage.type === "success" ? "check" : "alert"}
                  className="h-4 w-4"
                />
                {serverMessage.text}
              </div>
            </div>
          )}

          {/* MAIN FORM GRID */}
          <div className="p-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
              {/* LEFT COLUMN: FORM CARDS */}
              <div className="space-y-6">
                {/* CARD 1: METHOD & NAME */}
                <section className={cardClass}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-900">{typeConfig.title}</h2>
                    <span className="text-xs font-medium text-slate-500">Method</span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setMethod("code")}
                      className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                        method === "code"
                          ? "border-orange-600 bg-slate-50/70 ring-2 ring-ink/10"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-medium text-slate-900 text-sm">
                        <input
                          type="radio"
                          name="method"
                          checked={method === "code"}
                          onChange={() => setMethod("code")}
                          className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                        />
                        Discount code
                      </div>
                      <p className="mt-1 text-xs text-slate-500 pl-6">
                        Customers will enter this code at checkout
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMethod("automatic")}
                      className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition ${
                        method === "automatic"
                          ? "border-orange-600 bg-slate-50/70 ring-2 ring-ink/10"
                          : "border-slate-200 bg-white hover:border-slate-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-medium text-slate-900 text-sm">
                        <input
                          type="radio"
                          name="method"
                          checked={method === "automatic"}
                          onChange={() => setMethod("automatic")}
                          className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                        />
                        Automatic discount
                      </div>
                      <p className="mt-1 text-xs text-slate-500 pl-6">
                        Applied in cart and checkout automatically
                      </p>
                    </button>
                  </div>

                  {method === "code" ? (
                    <div className="mt-4">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                          Discount code
                        </label>
                        <button
                          type="button"
                          onClick={() => setCode(generateDiscountCode("PROMO"))}
                          className="text-xs font-medium text-charcoal-navy hover:underline"
                        >
                          Generate random code
                        </button>
                      </div>
                      <input
                        type="text"
                        value={code}
                        onChange={(e) => setCode(e.target.value.toUpperCase())}
                        placeholder="e.g. SUMMER2026"
                        className={`mt-1.5 ${inputClass} font-mono uppercase ${
                          errors.code ? "border-red-400 ring-2 ring-red-100" : ""
                        }`}
                      />
                      {errors.code && <p className="mt-1 text-xs text-red-600">{errors.code}</p>}
                      <p className="mt-1.5 text-xs text-slate-500">
                        Customers will enter this code at checkout.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4">
                      <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Title
                      </label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Summer promotion"
                        className={`mt-1.5 ${inputClass} ${
                          errors.title ? "border-red-400 ring-2 ring-red-100" : ""
                        }`}
                      />
                      {errors.title && <p className="mt-1 text-xs text-red-600">{errors.title}</p>}
                      <p className="mt-1.5 text-xs text-slate-500">
                        Customers will see this in their cart and at checkout.
                      </p>
                    </div>
                  )}
                </section>

                {/* CARD 2: VALUE & DETAILS (SPECIFIC TO EACH DISCOUNT TYPE) */}

                {/* TYPE 1: AMOUNT OFF PRODUCTS */}
                {resolvedType === "amount-off-products" && (
                  <section className={cardClass}>
                    <h2 className="text-base font-semibold text-slate-900">Value</h2>

                    {/* Value Type & Amount */}
                    <div className="mt-4 flex flex-col sm:flex-row gap-3">
                      <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1 h-11 shrink-0">
                        <button
                          type="button"
                          onClick={() => setValueType("percentage")}
                          className={`rounded-md px-3.5 text-xs font-semibold transition ${
                            valueType === "percentage"
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-orange-600"
                          }`}
                        >
                          Percentage (%)
                        </button>
                        <button
                          type="button"
                          onClick={() => setValueType("fixed_amount")}
                          className={`rounded-md px-3.5 text-xs font-semibold transition ${
                            valueType === "fixed_amount"
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-orange-600"
                          }`}
                        >
                          Fixed amount ($)
                        </button>
                      </div>

                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                          {valueType === "percentage" ? "%" : "$"}
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={discountValue}
                          onChange={(e) => setDiscountValue(e.target.value)}
                          onWheel={(e) => e.target.blur()}
                          placeholder="0"
                          className={`${numberInputClass} pl-8 ${
                            errors.value ? "border-red-400 ring-2 ring-red-100" : ""
                          }`}
                        />
                      </div>
                    </div>
                    {errors.value && <p className="mt-1 text-xs text-red-600">{errors.value}</p>}

                    {/* Applies to */}
                    <div className="mt-6 border-t border-slate-100 pt-5">
                      <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Applies to
                      </label>
                      <div className="mt-2.5 space-y-2">
                        <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="radio"
                            name="appliesTo"
                            checked={appliesToType === "collections"}
                            onChange={() => setAppliesToType("collections")}
                            className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                          />
                          Specific collections
                        </label>
                        <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="radio"
                            name="appliesTo"
                            checked={appliesToType === "products"}
                            onChange={() => setAppliesToType("products")}
                            className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                          />
                          Specific products
                        </label>
                      </div>

                      {/* Browse items button */}
                      <div className="mt-4 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => openPicker(appliesToType, "applies_to")}
                          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                        >
                          Browse {appliesToType}
                        </button>
                        <span className="text-xs text-slate-500">
                          {appliesToType === "products"
                            ? `${selectedProducts.length} product(s) selected`
                            : `${selectedCollections.length} collection(s) selected`}
                        </span>
                      </div>
                      {errors.appliesTo && (
                        <p className="mt-1.5 text-xs text-red-600">{errors.appliesTo}</p>
                      )}

                      {/* Selected Items List */}
                      {appliesToType === "products" && selectedProducts.length > 0 && (
                        <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                          {selectedProducts.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center justify-between p-3 text-sm bg-slate-50/50"
                            >
                              <div className="flex items-center gap-3 truncate pr-2">
                                <span className="h-8 w-8 shrink-0 rounded bg-slate-200 flex items-center justify-center text-xs text-slate-600 font-medium">
                                  <Icon name="package" className="h-5 w-5" />
                                </span>
                                <span className="font-medium text-slate-900 truncate">
                                  {p.title || p.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedProducts(selectedProducts.filter((x) => x.id !== p.id))
                                }
                                className="text-slate-400 hover:text-red-600 p-1 transition"
                              >
                                <Icon name="x" className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {appliesToType === "collections" && selectedCollections.length > 0 && (
                        <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
                          {selectedCollections.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between p-3 text-sm bg-slate-50/50"
                            >
                              <div className="flex items-center gap-2 truncate pr-2">
                                <Icon name="folder" className="h-4 w-4" />
                                <span className="font-medium text-slate-900 truncate">
                                  {c.title || c.name}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedCollections(
                                    selectedCollections.filter((x) => x.id !== c.id)
                                  )
                                }
                                className="text-slate-400 hover:text-red-600 p-1 transition"
                              >
                                <Icon name="x" className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Checkbox: Once per order */}
                      <div className="mt-5 pt-4 border-t border-slate-100">
                        <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={oncePerOrder}
                            onChange={(e) => setOncePerOrder(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                          />
                          <div>
                            <span className="font-medium">Only apply discount once per order</span>
                            <p className="text-xs text-slate-500">
                              If unchecked, discount applies to each eligible product in an order.
                            </p>
                          </div>
                        </label>
                      </div>
                    </div>
                  </section>
                )}

                {/* TYPE 2: BUY X GET Y */}
                {resolvedType === "buy-x-get-y" && (
                  <div className="space-y-6">
                    {/* CUSTOMER BUYS */}
                    <section className={cardClass}>
                      <h2 className="text-base font-semibold text-slate-900">Customer buys</h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Customer must add the quantity or amount of items specified below to their
                        cart.
                      </p>

                      <div className="mt-4 space-y-2">
                        <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="radio"
                            name="buyReq"
                            checked
                            readOnly
                            className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                          />
                          Minimum quantity of items
                        </label>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Buy X Get Y only supports an item-quantity requirement right now (not a
                        spend amount).
                      </p>

                      <div className="mt-3">
                        <div className="relative max-w-xs">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            inputMode="numeric"
                            value={buyRequirementValue}
                            onChange={(e) => setBuyRequirementValue(e.target.value)}
                            onWheel={(e) => e.target.blur()}
                            placeholder="1"
                            className={numberInputClass}
                          />
                        </div>
                        {errors.buyQuantity && (
                          <p className="mt-1 text-xs text-red-600">{errors.buyQuantity}</p>
                        )}
                      </div>

                      <div className="mt-5 border-t border-slate-100 pt-4">
                        <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                          Any items from
                        </label>
                        <div className="mt-2 flex gap-4">
                          <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                            <input
                              type="radio"
                              name="buySource"
                              checked={buySourceType === "products"}
                              onChange={() => setBuySourceType("products")}
                              className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                            />
                            Specific products
                          </label>
                          <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                            <input
                              type="radio"
                              name="buySource"
                              checked={buySourceType === "collections"}
                              onChange={() => setBuySourceType("collections")}
                              className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                            />
                            Specific collections
                          </label>
                        </div>

                        <div className="mt-3">
                          <button
                            type="button"
                            onClick={() => openPicker(buySourceType, "buy_x")}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                          >
                            Browse {buySourceType} (
                            {buySelectedProducts.length || buySelectedCollections.length} selected)
                          </button>
                          {errors.buyItems && (
                            <p className="mt-1 text-xs text-red-600">{errors.buyItems}</p>
                          )}
                        </div>
                      </div>
                    </section>

                    {/* CUSTOMER GETS */}
                    <section className={cardClass}>
                      <h2 className="text-base font-semibold text-slate-900">Customer gets</h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Specify the items that the customer can get at a discount.
                      </p>

                      <div className="mt-4">
                        <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                          Quantity
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={getYQuantity}
                          onChange={(e) => setGetYQuantity(e.target.value)}
                          onWheel={(e) => e.target.blur()}
                          className={`mt-1 max-w-xs ${numberInputClass}`}
                        />
                        {errors.getYQuantity && (
                          <p className="mt-1 text-xs text-red-600">{errors.getYQuantity}</p>
                        )}
                      </div>

                      <div className="mt-5 border-t border-slate-100 pt-4">
                        <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                          Any items from
                        </label>
                        <div className="mt-2 flex gap-4">
                          <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                            <input
                              type="radio"
                              name="getYSource"
                              checked={getYSourceType === "products"}
                              onChange={() => setGetYSourceType("products")}
                              className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                            />
                            Specific products
                          </label>
                          <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                            <input
                              type="radio"
                              name="getYSource"
                              checked={getYSourceType === "collections"}
                              onChange={() => setGetYSourceType("collections")}
                              className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                            />
                            Specific collections
                          </label>
                        </div>

                        <div className="mt-3">
                          <button
                            type="button"
                            onClick={() => openPicker(getYSourceType, "get_y")}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                          >
                            Browse {getYSourceType} (
                            {getYSelectedProducts.length || getYSelectedCollections.length}{" "}
                            selected)
                          </button>
                          {errors.getYItems && (
                            <p className="mt-1 text-xs text-red-600">{errors.getYItems}</p>
                          )}
                        </div>
                      </div>

                      <div className="mt-5 border-t border-slate-100 pt-4">
                        <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                          At a discounted value
                        </label>
                        <div className="mt-2 space-y-2">
                          <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                            <input
                              type="radio"
                              name="getYDiscount"
                              checked
                              readOnly
                              className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                            />
                            Free
                          </label>
                        </div>
                        <p className="mt-1.5 text-xs text-slate-500">
                          Get Y items are always 100% free right now; partial discounts aren't
                          supported yet.
                        </p>

                        <div className="mt-4 pt-3 border-t border-slate-100">
                          <label className="flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={hasMaxUsesPerOrder}
                              onChange={(e) => setHasMaxUsesPerOrder(e.target.checked)}
                              className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                            />
                            Set a maximum number of uses per order
                          </label>
                          {hasMaxUsesPerOrder && (
                            <div className="mt-2 max-w-xs">
                              <input
                                type="number"
                                min="1"
                                value={maxUsesPerOrder}
                                onChange={(e) => setMaxUsesPerOrder(e.target.value)}
                                onWheel={(e) => e.target.blur()}
                                className={numberInputClass}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    </section>
                  </div>
                )}

                {/* TYPE 3: AMOUNT OFF ORDER */}
                {resolvedType === "amount-off-order" && (
                  <section className={cardClass}>
                    <h2 className="text-base font-semibold text-slate-900">Value</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Discount is applied to the entire order subtotal.
                    </p>

                    <div className="mt-4 flex flex-col sm:flex-row gap-3">
                      <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1 h-11 shrink-0">
                        <button
                          type="button"
                          onClick={() => setValueType("percentage")}
                          className={`rounded-md px-3.5 text-xs font-semibold transition ${
                            valueType === "percentage"
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-orange-600"
                          }`}
                        >
                          Percentage (%)
                        </button>
                        <button
                          type="button"
                          onClick={() => setValueType("fixed_amount")}
                          className={`rounded-md px-3.5 text-xs font-semibold transition ${
                            valueType === "fixed_amount"
                              ? "bg-white text-slate-900 shadow-sm"
                              : "text-slate-600 hover:text-orange-600"
                          }`}
                        >
                          Fixed amount ($)
                        </button>
                      </div>

                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                          {valueType === "percentage" ? "%" : "$"}
                        </span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          inputMode="decimal"
                          value={discountValue}
                          onChange={(e) => setDiscountValue(e.target.value)}
                          onWheel={(e) => e.target.blur()}
                          placeholder="0"
                          className={`${numberInputClass} pl-8 ${
                            errors.value ? "border-red-400 ring-2 ring-red-100" : ""
                          }`}
                        />
                      </div>
                    </div>
                    {errors.value && <p className="mt-1 text-xs text-red-600">{errors.value}</p>}
                  </section>
                )}

                {/* TYPE 4: FREE SHIPPING */}
                {resolvedType === "free-shipping" && (
                  <div className="space-y-6">
                    {/* COUNTRIES */}
                    <section className={cardClass}>
                      <h2 className="text-base font-semibold text-slate-900">Countries</h2>

                      <div className="mt-4 space-y-2">
                        <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="radio"
                            name="countryScope"
                            checked={countryScope === "all"}
                            onChange={() => setCountryScope("all")}
                            className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                          />
                          All countries
                        </label>
                        <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="radio"
                            name="countryScope"
                            checked={countryScope === "selected"}
                            onChange={() => setCountryScope("selected")}
                            className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                          />
                          Selected countries
                        </label>
                      </div>

                      {countryScope === "selected" && (
                        <div className="mt-4 relative">
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={countrySearch}
                              onChange={(e) => {
                                setCountrySearch(e.target.value);
                                setShowCountryDropdown(true);
                              }}
                              onFocus={() => setShowCountryDropdown(true)}
                              placeholder="Search countries..."
                              className={inputClass}
                            />
                          </div>

                          {/* Country Dropdown */}
                          {showCountryDropdown && (
                            <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
                              {ALL_COUNTRIES.filter(
                                (c) =>
                                  !selectedCountries.some((sc) => sc.code === c.code) &&
                                  c.name.toLowerCase().includes(countrySearch.toLowerCase())
                              ).map((c) => (
                                <button
                                  key={c.code}
                                  type="button"
                                  onClick={() => {
                                    setSelectedCountries([...selectedCountries, c]);
                                    setCountrySearch("");
                                    setShowCountryDropdown(false);
                                  }}
                                  className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-slate-50 rounded-lg transition"
                                >
                                  <span>{c.flag}</span>
                                  <span className="font-medium text-slate-900">{c.name}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          {/* Selected Countries Chips */}
                          <div className="mt-3 flex flex-wrap gap-2">
                            {selectedCountries.map((c) => (
                              <span
                                key={c.code}
                                className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800"
                              >
                                <span>{c.flag}</span>
                                {c.name}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedCountries(
                                      selectedCountries.filter((x) => x.code !== c.code)
                                    )
                                  }
                                  className="text-slate-400 hover:text-slate-700 ml-1"
                                >
                                  <Icon name="x" className="h-4 w-4" />
                                </button>
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>

                    {/* SHIPPING RATES */}
                    <section className={cardClass}>
                      <h2 className="text-base font-semibold text-slate-900">Shipping rates</h2>

                      <div className="mt-4">
                        <label className="flex items-start gap-2.5 text-sm text-slate-800 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={excludeShippingOver}
                            onChange={(e) => setExcludeShippingOver(e.target.checked)}
                            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                          />
                          <div>
                            <span className="font-medium">
                              Exclude shipping rates over a certain amount
                            </span>
                            <p className="text-xs text-slate-500">
                              Orders with shipping rates higher than this amount will not qualify
                              for free shipping.
                            </p>
                          </div>
                        </label>

                        {excludeShippingOver && (
                          <div className="mt-3 max-w-xs relative">
                            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                              $
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={excludeShippingRateAmount}
                              onChange={(e) => setExcludeShippingRateAmount(e.target.value)}
                              onWheel={(e) => e.target.blur()}
                              placeholder="0.00"
                              className={`${numberInputClass} pl-7`}
                            />
                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                )}

                {/* CARD 3: MINIMUM PURCHASE REQUIREMENTS (For non-BuyX) */}
                {resolvedType !== "buy-x-get-y" && (
                  <section className={cardClass}>
                    <h2 className="text-base font-semibold text-slate-900">
                      Minimum purchase requirements
                    </h2>

                    <div className="mt-4 space-y-2.5">
                      <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                        <input
                          type="radio"
                          name="minRequirement"
                          checked={minRequirement === "none"}
                          onChange={() => setMinRequirement("none")}
                          className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                        />
                        No minimum requirements
                      </label>

                      <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                        <input
                          type="radio"
                          name="minRequirement"
                          checked={minRequirement === "amount"}
                          onChange={() => setMinRequirement("amount")}
                          className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                        />
                        Minimum purchase amount ($)
                      </label>
                      {minRequirement === "amount" && (
                        <div className="mt-1 pl-6 max-w-xs relative">
                          <span className="pointer-events-none absolute left-9 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                            $
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={minAmount}
                            onChange={(e) => setMinAmount(e.target.value)}
                            onWheel={(e) => e.target.blur()}
                            placeholder="0.00"
                            className={`${numberInputClass} pl-8`}
                          />
                          <p className="mt-1 text-xs text-slate-500">
                            Applies to subtotal of items before taxes and shipping.
                          </p>
                        </div>
                      )}

                      <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                        <input
                          type="radio"
                          name="minRequirement"
                          checked={minRequirement === "quantity"}
                          onChange={() => setMinRequirement("quantity")}
                          className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                        />
                        Minimum quantity of items
                      </label>
                      {minRequirement === "quantity" && (
                        <div className="mt-1 pl-6 max-w-xs">
                          <input
                            type="number"
                            min="1"
                            value={minQuantity}
                            onChange={(e) => setMinQuantity(e.target.value)}
                            onWheel={(e) => e.target.blur()}
                            placeholder="1"
                            className={numberInputClass}
                          />
                          <p className="mt-1 text-xs text-slate-500">
                            Applies to total count of eligible items.
                          </p>
                        </div>
                      )}
                    </div>
                  </section>
                )}

                {/* CARD 4: CUSTOMER ELIGIBILITY */}
                <section className={cardClass}>
                  <h2 className="text-base font-semibold text-slate-900">Customer eligibility</h2>

                  <div className="mt-4 space-y-2.5">
                    <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        name="eligibility"
                        checked={eligibility === "all"}
                        onChange={() => setEligibility("all")}
                        className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                      />
                      All customers
                    </label>

                    <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        name="eligibility"
                        checked={eligibility === "segments"}
                        onChange={() => setEligibility("segments")}
                        className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                      />
                      Specific customer segments
                    </label>
                    {eligibility === "segments" && (
                      <div className="mt-2 pl-6 max-w-sm">
                        <select
                          value={selectedSegment}
                          onChange={(e) => setSelectedSegment(e.target.value)}
                          className={inputClass}
                        >
                          <option value="purchased">Customers who have purchased</option>
                          <option value="subscribers">Email subscribers</option>
                          <option value="abandoned">Abandoned checkouts (last 30 days)</option>
                          <option value="first_time">First-time buyers</option>
                        </select>
                      </div>
                    )}

                    <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        name="eligibility"
                        checked={eligibility === "customers"}
                        onChange={() => setEligibility("customers")}
                        className="h-4 w-4 text-charcoal-navy focus:ring-orange-600"
                      />
                      Specific customers
                    </label>
                    {eligibility === "customers" && (
                      <div className="mt-2 pl-6">
                        <button
                          type="button"
                          onClick={() => openPicker("customers", "eligibility")}
                          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                        >
                          Browse customers ({specificCustomers.length} selected)
                        </button>
                        {errors.customers && (
                          <p className="mt-1 text-xs text-red-600">{errors.customers}</p>
                        )}
                      </div>
                    )}
                  </div>
                </section>

                {/* CARD 5: MAXIMUM USAGE LIMITS */}
                <section className={cardClass}>
                  <h2 className="text-base font-semibold text-slate-900">Maximum discount uses</h2>

                  <div className="mt-4 space-y-3">
                    <div>
                      <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={limitTotalUses}
                          onChange={(e) => setLimitTotalUses(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                        />
                        Limit number of times this discount can be used in total
                      </label>
                      {limitTotalUses && (
                        <div className="mt-2 pl-6 max-w-xs">
                          <input
                            type="number"
                            min="1"
                            value={totalUsesLimit}
                            onChange={(e) => setTotalUsesLimit(e.target.value)}
                            onWheel={(e) => e.target.blur()}
                            placeholder="e.g. 100"
                            className={numberInputClass}
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={limitOnePerCustomer}
                          onChange={(e) => setLimitOnePerCustomer(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                        />
                        Limit to one use per customer
                      </label>
                      <p className="mt-1 pl-6 text-xs text-slate-500">
                        The customer's email or phone number will be checked at checkout.
                      </p>
                    </div>
                  </div>
                </section>

                {/* CARD 6: COMBINATIONS */}
                <section className={cardClass}>
                  <h2 className="text-base font-semibold text-slate-900">Combinations</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    This discount can be combined with:
                  </p>

                  <div className="mt-4 space-y-2.5">
                    <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={combinesWithProducts}
                        onChange={(e) => setCombinesWithProducts(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                      />
                      Product discounts
                    </label>

                    <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={combinesWithOrders}
                        onChange={(e) => setCombinesWithOrders(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                      />
                      Order discounts
                    </label>

                    {resolvedType !== "free-shipping" && (
                      <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={combinesWithShipping}
                          onChange={(e) => setCombinesWithShipping(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                        />
                        Shipping discounts
                      </label>
                    )}
                  </div>

                  <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600 border border-slate-200/70">
                    ℹ️ Eligible discounts will be combined when applied to an order.
                  </div>
                </section>

                {/* CARD 7: ACTIVE DATES */}
                <section className={cardClass}>
                  <h2 className="text-base font-semibold text-slate-900">Active dates</h2>

                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Start date
                      </label>
                      <input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                        className={`mt-1 ${inputClass}`}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Start time
                      </label>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        className={`mt-1 ${inputClass}`}
                      />
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100">
                    <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasEndDate}
                        onChange={(e) => setHasEndDate(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                      />
                      Set end date
                    </label>

                    {hasEndDate && (
                      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                            End date
                          </label>
                          <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className={`mt-1 ${inputClass} ${
                              errors.endDate ? "border-red-400 ring-2 ring-red-100" : ""
                            }`}
                          />
                          {errors.endDate && (
                            <p className="mt-1 text-xs text-red-600">{errors.endDate}</p>
                          )}
                        </div>
                        <div>
                          <label className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                            End time
                          </label>
                          <input
                            type="time"
                            value={endTime}
                            onChange={(e) => setEndTime(e.target.value)}
                            className={`mt-1 ${inputClass}`}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              </div>

              {/* RIGHT COLUMN: SUMMARY, SALES CHANNELS & TAGS */}
              <div className="space-y-6">
                {/* SUMMARY CARD */}
                <section className={cardClass}>
                  <h2 className="text-base font-semibold text-slate-900">Summary</h2>

                  <div className="mt-4 rounded-xl bg-slate-50 p-4 border border-slate-200/80">
                    <div className="text-lg font-bold text-charcoal-navy wrap-break-word">
                      {summaryTitle}
                    </div>
                    <div className="mt-1 inline-flex items-center rounded-md bg-slate-200/80 px-2 py-0.5 text-xs font-semibold text-slate-700">
                      {typeConfig.shortTitle} • {summaryMethodLabel}
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Details
                    </h3>
                    <ul className="space-y-1.5 text-sm text-slate-700">
                      {summaryDetails.map((line, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="text-slate-400 mt-1">•</span>
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 border-t border-slate-100 pt-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Performance
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-600 font-medium">0 used</p>
                    <p className="text-xs text-slate-400">
                      Can't be calculated until discount is active and used.
                    </p>
                  </div>
                </section>

                {/* SALES CHANNELS */}
                <section className={cardClass}>
                  <h2 className="text-base font-semibold text-slate-900">Sales channels</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Select the sales channels where this discount is available.
                  </p>

                  <div className="mt-4 space-y-2.5">
                    <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={channelOnlineStore}
                        onChange={(e) => setChannelOnlineStore(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                      />
                      Online Store
                    </label>

                    <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={channelPOS}
                        onChange={(e) => setChannelPOS(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-charcoal-navy focus:ring-orange-600"
                      />
                      Point of Sale
                    </label>
                  </div>
                </section>

                {/* TAGS */}
                <section className={cardClass}>
                  <h2 className="text-base font-semibold text-slate-900">Tags</h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Categorize and group discounts with tags.
                  </p>

                  <div className="mt-3">
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={handleAddTag}
                      placeholder="Add tag and press Enter"
                      className={inputClass}
                    />

                    {tags.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {tags.map((t) => (
                          <span
                            key={t}
                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800"
                          >
                            {t}
                            <button
                              type="button"
                              onClick={() => handleRemoveTag(t)}
                              className="text-slate-400 hover:text-slate-700 ml-0.5"
                            >
                              <Icon name="x" className="h-4 w-4" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>
          </div>
        </main>
      </div>

      {/* ITEM PICKER MODAL (Products, Collections, Customers) */}
      {pickerModalOpen && (
        <ItemPickerModal
          isOpen={pickerModalOpen}
          mode={pickerMode}
          target={pickerTarget}
          availableProducts={availableProducts}
          availableCollections={availableCollections}
          availableCustomers={availableCustomers}
          loading={loadingData}
          onClose={() => setPickerModalOpen(false)}
          onConfirm={(selectedItems) => {
            if (pickerTarget === "applies_to") {
              if (pickerMode === "products") setSelectedProducts(selectedItems);
              else setSelectedCollections(selectedItems);
            } else if (pickerTarget === "buy_x") {
              if (pickerMode === "products") setBuySelectedProducts(selectedItems);
              else setBuySelectedCollections(selectedItems);
            } else if (pickerTarget === "get_y") {
              if (pickerMode === "products") setGetYSelectedProducts(selectedItems);
              else setGetYSelectedCollections(selectedItems);
            } else if (pickerTarget === "eligibility") {
              setSpecificCustomers(selectedItems);
            }
            setPickerModalOpen(false);
          }}
          initialSelected={
            pickerTarget === "applies_to"
              ? pickerMode === "products"
                ? selectedProducts
                : selectedCollections
              : pickerTarget === "buy_x"
                ? pickerMode === "products"
                  ? buySelectedProducts
                  : buySelectedCollections
                : pickerTarget === "get_y"
                  ? pickerMode === "products"
                    ? getYSelectedProducts
                    : getYSelectedCollections
                  : specificCustomers
          }
        />
      )}
    </div>
  );
}
