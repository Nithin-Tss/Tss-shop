import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Star,
  Plus,
  SlidersHorizontal,
  Share2,
  ChevronLeft,
  ChevronDown,
  Upload,
  AlertTriangle,
  Loader2,
  Info,
} from "lucide-react";
import AdminSidebar, { AdminHeader } from "@/components/AdminSidebar";
import { EXTRA_FIELDS, emptyExtraFields, useFieldLabels, withLabels } from "@/lib/productFields";
import { apiDelete, apiGet, apiPatch, apiPost, apiUpload, storeBaseUrl } from "@/lib/api";
import { can, getActiveStore, useSession } from "@/lib/auth";
import RichTextEditor, { plainText, sanitizeHtml } from "@/components/RichTextEditor";
import Icon from "@/components/Icons";
import {
  NAVY,
  PRODUCTS_URL,
  inputClass,
  PHOTO_TYPES,
  MAX_PHOTO_SIZE,
  photoError,
  formatFileSize,
  calculateAspectRatio,
  getImageFormat,
  getFilenameFromUrl,
  slugify,
  cleanHandle,
  STATUSES,
  PAGE_LAYOUTS,
  TARGET_SALES_CHANNELS,
  listOf,
  categoryOptions,
} from "@/components/admin/AdminAddProductUtils";
import {
  Card,
  Field,
  FieldError,
  withError,
  currencyGlyph,
  MoneyInput,
  sameText,
  CircleAddButton,
  ChipBox,
  AddValuePopover,
  ChevronSelect,
  uniqueText,
} from "@/components/admin/AdminAddProductFormFields";
import { firstFields, formatStorePrice } from "@/components/admin/AdminAddProductVariantUtils";
import { Modal, outlineButton, primaryButton } from "@/components/admin/AdminAddProductModalParts";
import VariantsSection from "@/components/admin/AdminAddProductVariantsSection";

const formatDate = (value) => (value ? new Date(value).toLocaleString() : "-");

// The "Add product" page
const currencyName = (code) => {
  try {
    return new Intl.DisplayNames(["en"], { type: "currency" }).of(code) || code;
  } catch {
    return code;
  }
};

// Custom dropdown (same look as the FilterDropdown on the Orders page)
function TemplateDropdown({ value, onChange, options, hasError }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const current = options.find((o) => o.value === value);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex w-full items-center justify-between gap-2 rounded-lg border bg-white px-3.5 py-2 text-[14px] leading-5 font-medium transition cursor-pointer shadow-2xs ${
          hasError
            ? "border-red-400"
            : open
              ? "border-slate-300 bg-slate-50 text-slate-900"
              : "border-slate-300 text-charcoal-navy hover:bg-slate-50 hover:border-slate-400"
        }`}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <span className="min-w-0 truncate whitespace-nowrap">
          {current ? current.label : "Select template"}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${
            open ? "rotate-180 text-slate-700" : ""
          }`}
          strokeWidth={2}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="absolute left-0 mt-1.5 w-full rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg z-50">
          {options.map((o) => (
            <button
              key={o.value}
              type="button"
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
              className={`flex w-full items-center rounded-lg px-3 py-2 text-[12.5px] sm:text-[14px] leading-5 transition cursor-pointer ${
                o.value === value
                  ? "bg-orange-50 font-medium text-orange-700"
                  : "text-slate-700 hover:bg-orange-50 hover:text-orange-700"
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function AdminAddProduct() {
  return <ProductForm />;
}

// One form for adding a product and for editing one (`productId` set)
export function ProductForm({ productId }) {
  const fieldLabels = useFieldLabels();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const editing = Boolean(productId);

  // Opened by "Edit product" in the customizer: where to go back to (same page, section, block, part, mode, scroll)
  const customizerBackUrl = (() => {
    if (searchParams.get("return") !== "customizer") return "";
    const path = searchParams.get("cpath") || "";
    // Only an admin page of this site, never another address
    if (!path.startsWith("/admin/") || path.startsWith("//")) return "";
    const back = new URLSearchParams(searchParams);
    back.delete("return");
    back.delete("cpath");
    const query = back.toString();
    return `${path}${query ? `?${query}` : ""}`;
  })();

  const backToCustomizer = () => {
    if (dirty && !window.confirm("Leave without saving? Your changes will be lost.")) return;
    // Opened in a new tab: focus the customizer tab and close this one
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.focus();
        window.close();
      }
    } catch {
      // fall through to the navigation below
    }
    // Could not close (not opened by the customizer, or the browser refused): go to the same place here
    window.setTimeout(() => {
      window.location.assign(customizerBackUrl);
    }, 150);
  };
  const session = useSession();
  const activeStore = getActiveStore(session);

  // The store's own currency, for the Pricing hint (INR until the store loads)
  const [storeCurrency, setStoreCurrency] = useState("INR");
  // The store's weight unit (Settings > General), shown next to the Weight input
  const [storeWeightUnit, setStoreWeightUnit] = useState("kg");
  useEffect(() => {
    if (!session?.storeId) return;
    let cancelled = false;
    apiGet(`/api/v1/stores/${session.storeId}/`).then((res) => {
      const code = res?.ok && (res.data?.currency || res.data?.data?.currency);
      if (!cancelled && code) setStoreCurrency(String(code).toUpperCase());
      const unit = res?.ok && (res.data?.weightUnit || res.data?.data?.weightUnit);
      if (!cancelled && unit) setStoreWeightUnit(String(unit));
    });
    return () => {
      cancelled = true;
    };
  }, [session?.storeId]);

  // What the user's roles allow (the backend checks each of these too)
  const canEdit = can(session, "products.manage");
  const canDelete = can(session, "products.delete");
  const canSeeStock = can(session, "inventory.view");
  const canSetStock = can(session, "inventory.manage");
  const canSeeSales = can(session, "reports.view");

  // 1 Basic info
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");

  // 2 Photos: [{ id, file, url (preview), uploadedUrl, isSaved, name, size }], in display order
  const [photos, setPhotos] = useState([]);
  const [dragging, setDragging] = useState(false);
  const [photoErrors, setPhotoErrors] = useState([]); // [{ name, message }] from the last upload
  const [uploadingPhotoId, setUploadingPhotoId] = useState(null);
  const [brokenImages, setBrokenImages] = useState([]);
  const mainFileInputRef = useRef(null);
  const replaceFileInputRef = useRef(null);
  const [replacingPhotoId, setReplacingPhotoId] = useState(null);

  // 2.1 Photo metadata & inspection
  const [imageMetadata, setImageMetadata] = useState({});
  const [inspectingPhotoId, setInspectingPhotoId] = useState(null);
  const inspectingPhoto = photos.find((p) => p.id === inspectingPhotoId);

  const loadImageMetadata = useCallback((photo) => {
    if (!photo?.url) return;
    const photoId = photo.id;

    setImageMetadata((prev) => {
      if (prev[photoId]?.width) return prev;
      return {
        ...prev,
        [photoId]: {
          ...(prev[photoId] || {}),
          loading: true,
        },
      };
    });

    if (!photo.size && photo.uploadedUrl) {
      try {
        fetch(photo.uploadedUrl, { method: "HEAD" })
          .then((res) => {
            const cl = res.headers.get("content-length");
            if (cl) {
              const bytes = parseInt(cl, 10);
              if (bytes > 0) {
                setImageMetadata((prev) => ({
                  ...prev,
                  [photoId]: {
                    ...(prev[photoId] || {}),
                    size: bytes,
                  },
                }));
              }
            }
          })
          .catch(() => {});
      } catch {
        // Ignore CORS/fetch errors silently
      }
    }

    const img = new Image();
    img.onload = () => {
      const width = img.naturalWidth;
      const height = img.naturalHeight;
      const format = getImageFormat(photo.file, photo.url, photo.name);
      const aspectRatio = calculateAspectRatio(width, height);
      const size = photo.size || photo.file?.size || null;

      setImageMetadata((prev) => ({
        ...prev,
        [photoId]: {
          ...(prev[photoId] || {}),
          width,
          height,
          format,
          aspectRatio,
          size: size || prev[photoId]?.size || null,
          loading: false,
        },
      }));
    };

    img.onerror = () => {
      setImageMetadata((prev) => ({
        ...prev,
        [photoId]: {
          ...(prev[photoId] || {}),
          loading: false,
          error: "Could not load image dimensions",
        },
      }));
    };

    img.src = photo.url;
  }, []);

  useEffect(() => {
    photos.forEach((photo) => {
      if (!imageMetadata[photo.id] || imageMetadata[photo.id].loading === undefined) {
        loadImageMetadata(photo);
      }
    });
  }, [photos, loadImageMetadata, imageMetadata]);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      photos.forEach((p) => {
        if (p.file && p.url) {
          URL.revokeObjectURL(p.url);
        }
      });
    };
  }, [photos]);

  // 3 Pricing
  const [price, setPrice] = useState("");
  const [compareAt, setCompareAt] = useState("");
  const [costPerItem, setCostPerItem] = useState("");
  const [showDisplayPrices, setShowDisplayPrices] = useState(false);
  const [isTaxable, setIsTaxable] = useState(true);

  // 4 Stock
  const [sku, setSku] = useState("");
  const [weight, setWeight] = useState("");
  const [locationId, setLocationId] = useState("");
  const [quantity, setQuantity] = useState("");

  // 5 Organize
  const [categoryId, setCategoryId] = useState("");
  const [productType, setProductType] = useState("");
  const [vendor, setVendor] = useState("");
  const [collections, setCollections] = useState([]); // collection names
  const [tags, setTags] = useState([]);

  // 6 Visibility
  const [status, setStatus] = useState("draft");

  // 7 Sales channels (ids)
  const [channelIds, setChannelIds] = useState([]);

  // Sidebar: channel modal, the shared "+" popover, known types/vendors and recent sales
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [channelDraft, setChannelDraft] = useState([]);
  const [adding, setAdding] = useState(null); // "type" | "vendor" | "collections" | "tags"
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState("");
  const [knownTypes, setKnownTypes] = useState([]);
  const [knownVendors, setKnownVendors] = useState([]);
  const [sales, setSales] = useState(null);

  // Types and vendors already used by the store's products, for the dropdowns
  useEffect(() => {
    let cancelled = false;
    apiGet("/api/v1/catalog/products/").then((res) => {
      if (cancelled || !res.ok) return;
      setKnownTypes(uniqueText(listOf(res).map((p) => p.product_type)));
      setKnownVendors(uniqueText(listOf(res).map((p) => p.vendor)));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Net sales of this product over the last 30 days, from the Reports API
  useEffect(() => {
    if (!editing || !canSeeSales) return undefined;
    let cancelled = false;
    apiGet(`/api/v1/reports/net-sales-by-product/?product=${productId}`).then((res) => {
      if (!cancelled)
        setSales(res.ok ? res.data : { error: res.error || "Sales couldn't be loaded." });
    });
    return () => {
      cancelled = true;
    };
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps

  // 8 Page layout
  const [pageLayout, setPageLayout] = useState("default");

  // 9 Google preview
  const [editingSeo, setEditingSeo] = useState(false);
  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [extra, setExtra] = useState(emptyExtraFields); // the ten extra text fields, by key
  const [handle, setHandle] = useState(""); // URL handle: products/<handle>

  // The active store's own lists
  const [locations, setLocations] = useState([]);
  const [categories, setCategories] = useState([]);
  const [storeCollections, setStoreCollections] = useState([]);
  // Automated collections fill themselves from their conditions: shown here, not picked
  const [automatedCollections, setAutomatedCollections] = useState([]);
  const [channels, setChannels] = useState([]);
  const displayedChannels = useMemo(() => {
    return TARGET_SALES_CHANNELS.map((target) => {
      const found = channels.find(
        (c) =>
          (c.type && c.type.toLowerCase() === target.type.toLowerCase()) ||
          (c.name && c.name.trim().toLowerCase() === target.name.toLowerCase())
      );
      return found ? { ...found, name: target.name } : null;
    }).filter(Boolean);
  }, [channels]);
  // Lists that failed to load: saving leaves those fields alone instead of clearing them
  const [failedLists, setFailedLists] = useState([]);

  // Edit mode: the saved product's variants, its stock per location id, and its dates
  const [variants, setVariants] = useState([]);
  // Edit mode: saved option names and value order, unsaved Variants edits, and a counter that reloads its stock
  const [productOptions, setProductOptions] = useState([]);
  const [variantsDirty, setVariantsDirty] = useState(false);
  const [stockVersion, setStockVersion] = useState(0);
  const [stockByLocation, setStockByLocation] = useState({});
  // Edit mode: the first variant's full stock levels per location id (on hand, committed...)
  const [levels, setLevels] = useState({});
  const [savedStatus, setSavedStatus] = useState("draft");
  const [dates, setDates] = useState({ createdAt: null, updatedAt: null });
  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState("");

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [savedMessage, setSavedMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  // Unsaved changes: the form differs from how it was when loaded or last saved
  const [baseline, setBaseline] = useState(null);
  const [needsBaseline, setNeedsBaseline] = useState(false);

  // Put a saved product (API shape) into the form
  const fill = (p) => {
    const first = p.variants?.[0];
    setName(p.title || "");
    setAbout(p.description || "");
    setPhotos(
      [...(p.images || [])]
        .sort((a, b) => a.position - b.position)
        .map((img, i) => ({
          id: `saved-${i}-${img.url}`,
          url: img.url,
          uploadedUrl: img.url,
          isSaved: true,
          name: getFilenameFromUrl(img.url),
          size: null,
        }))
    );
    const firstValues = firstFields(first);
    setPrice(firstValues.price);
    setCompareAt(firstValues.compareAt);
    setCostPerItem(firstValues.costPerItem);
    setShowDisplayPrices(firstValues.compareAt !== "");
    setIsTaxable(p.is_taxable ?? true);
    setSku(firstValues.sku);
    setWeight(firstValues.weight);
    setCategoryId(p.category_id || "");
    setProductType(p.product_type || "");
    setVendor(p.vendor || "");
    setCollections(p.collections || []);
    setTags(p.tags || []);
    setStatus(p.status || "draft");
    setSavedStatus(p.status || "draft");
    setChannelIds(p.sales_channels || []);
    setPageLayout(p.theme_template || "default");
    setSeoTitle(p.seo_title || "");
    setSeoDescription(p.seo_description || "");
    setExtra(Object.fromEntries(EXTRA_FIELDS.map((f) => [f.key, p[f.key] || ""])));
    setHandle(p.handle || slugify(p.title));
    setVariants(p.variants || []);
    setProductOptions(p.options || []);
    setDates({ createdAt: p.createdAt, updatedAt: p.updatedAt });
  };

  useEffect(() => {
    let cancelled = false;

    // Without inventory access there's no stock to show: skip those requests instead of reporting them as failed
    const noStock = { ok: true, data: [] };

    Promise.all([
      canSeeStock ? apiGet("/api/v1/inventory/locations/") : noStock,
      apiGet("/api/v1/catalog/categories/"),
      apiGet("/api/v1/catalog/collections/"),
      apiGet("/api/v1/catalog/sales-channels/"),
      editing ? apiGet(`/api/v1/catalog/products/${productId}/`) : null,
      editing && canSeeStock ? apiGet(`/api/v1/inventory/items/?product=${productId}`) : noStock,
    ]).then(([locationsRes, categoriesRes, collectionsRes, channelsRes, productRes, stockRes]) => {
      if (cancelled) return;
      const locationList = listOf(locationsRes);
      const channelList = listOf(channelsRes);

      setLocations(locationList);
      setCategories(listOf(categoriesRes));
      const storeCollectionList = listOf(collectionsRes);
      setStoreCollections(
        storeCollectionList.filter((c) => c.type !== "automated").map((c) => c.name)
      );
      setAutomatedCollections(
        storeCollectionList.filter((c) => c.type === "automated").map((c) => c.name)
      );
      setChannels(channelList);

      const lists = {
        locations: locationsRes,
        categories: categoriesRes,
        collections: collectionsRes,
        channels: channelsRes,
      };
      const failed = Object.keys(lists).filter((key) => !lists[key].ok);
      setFailedLists(failed);
      if (failed.length) {
        setError(
          `Some of your store's lists couldn't be loaded: ${lists[failed[0]].error} Reload the page to try again.`
        );
      }

      if (!editing) {
        setLocationId(locationList[0]?.id || "");
        // New products go on the online store by default
        setChannelIds(channelList.filter((c) => c.type === "online").map((c) => c.id));
        setNeedsBaseline(true);
        return;
      }

      setLoading(false);
      if (!productRes.ok) {
        setLoadError(productRes.error || "We couldn't load this product.");
        return;
      }
      fill(productRes.data);

      // Stock of the product's first variant, per location; the form opens on the first stocked location
      const firstVariant = productRes.data.variants?.[0]?.id;
      const stock = {};
      const stockLevels = {};
      listOf(stockRes)
        .filter((item) => item.variant === firstVariant)
        .forEach((item) => {
          stock[item.location] = item.available;
          stockLevels[item.location] = item;
        });
      if (!stockRes.ok) setError(`The stock couldn't be loaded: ${stockRes.error}`);
      const stockedLocation = Object.keys(stock)[0];
      setStockByLocation(stock);
      setLevels(stockLevels);
      setLocationId(stockedLocation || locationList[0]?.id || "");
      setQuantity(stockedLocation ? String(stock[stockedLocation]) : "");
      setNeedsBaseline(true);
    });

    return () => {
      cancelled = true;
    };
  }, [productId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => photos.forEach((p) => p.file && URL.revokeObjectURL(p.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const snapshot = JSON.stringify([
    name,
    about,
    photos.map((p) => p.id),
    // Edit mode compares these with the saved first variant instead (firstDirty), so Variants saves keep them in step
    editing ? null : [price, compareAt, costPerItem, sku, weight],
    isTaxable,
    locationId,
    quantity,
    categoryId,
    productType,
    vendor,
    collections,
    tags,
    status,
    channelIds,
    pageLayout,
    seoTitle,
    seoDescription,
    handle,
    extra,
  ]);
  if (needsBaseline) {
    setBaseline(snapshot);
    setNeedsBaseline(false);
  }
  const savedFirst = firstFields(variants[0]);
  const firstDirty =
    editing &&
    Boolean(variants[0]) &&
    (price !== savedFirst.price ||
      compareAt !== savedFirst.compareAt ||
      costPerItem !== savedFirst.costPerItem ||
      sku !== savedFirst.sku ||
      weight !== savedFirst.weight);
  const dirty = (baseline !== null && snapshot !== baseline) || firstDirty || variantsDirty;

  // The Variants section saved: take its fresh variants, and refresh any first-variant field the user hasn't edited
  const variantsSaved = (fresh, options) => {
    const before = firstFields(variants[0]);
    const after = firstFields(fresh[0]);
    if (fresh[0] && variants[0] && fresh[0].id === variants[0].id) {
      if (price === before.price) setPrice(after.price);
      if (compareAt === before.compareAt) setCompareAt(after.compareAt);
      if (costPerItem === before.costPerItem) setCostPerItem(after.costPerItem);
      if (sku === before.sku) setSku(after.sku);
      if (weight === before.weight) setWeight(after.weight);
    }
    setVariants(fresh);
    if (options) setProductOptions(options);
  };

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const categoryRows = useMemo(() => categoryOptions(categories), [categories]);
  const statusInfo = STATUSES.find((s) => s.value === status) || STATUSES[1];

  // What a product needs before it can go Active
  const missingForActive = [
    price === "" && "A selling price",
    photos.length === 0 && "At least one main image",
  ].filter(Boolean);

  const leave = () => {
    if (!dirty || window.confirm("Leave without saving? Your changes will be lost.")) {
      navigate(PRODUCTS_URL);
    }
  };

  // Edit mode: switching location shows the stock already kept there
  const chooseLocation = (id) => {
    setLocationId(id);
    if (editing) setQuantity(id in stockByLocation ? String(stockByLocation[id]) : "");
  };

  /* photos */
  const addPhotos = (fileList) => {
    const images = [];
    const rejected = [];
    Array.from(fileList || []).forEach((file) => {
      const message = photoError(file);
      if (message) {
        let detailedMsg = message;
        if (file.size > MAX_PHOTO_SIZE) {
          detailedMsg = `File size (${formatFileSize(file.size)}) exceeds the 2MB limit. Image is too large. Maximum size is 2MB per image.`;
        } else if (!file.type || !PHOTO_TYPES.includes(file.type)) {
          detailedMsg = `Unsupported format (${file.type || file.name.split(".").pop() || "unknown"}). Please use JPG, PNG, or WEBP.`;
        }
        rejected.push({ name: file.name, message: detailedMsg });
      } else {
        images.push(file);
      }
    });

    setPhotoErrors(rejected);
    if (!images.length) return;

    setPhotos((prev) => [
      ...prev,
      ...images.map((file) => ({
        id: `${file.name}-${file.lastModified}-${Math.random()}`,
        file,
        url: URL.createObjectURL(file),
        isSaved: false,
        name: file.name,
        size: file.size,
      })),
    ]);
  };

  const removePhoto = (id) =>
    setPhotos((prev) => {
      const photo = prev.find((p) => p.id === id);
      if (photo?.file) URL.revokeObjectURL(photo.url);
      setBrokenImages((b) => b.filter((item) => item !== id));
      setImageMetadata((m) => {
        const copy = { ...m };
        delete copy[id];
        return copy;
      });
      setInspectingPhotoId((curr) => (curr === id ? null : curr));
      return prev.filter((p) => p.id !== id);
    });

  const replacePhoto = (id, file) => {
    if (!file) return;
    const message = photoError(file);
    if (message) {
      let detailedMsg = message;
      if (file.size > MAX_PHOTO_SIZE) {
        detailedMsg = `File size (${formatFileSize(file.size)}) exceeds the 2MB limit. Image is too large. Maximum size is 2MB per image.`;
      } else if (!file.type || !PHOTO_TYPES.includes(file.type)) {
        detailedMsg = `Unsupported format (${file.type || file.name.split(".").pop() || "unknown"}). Please use JPG, PNG, or WEBP.`;
      }
      setPhotoErrors([{ name: file.name, message: detailedMsg }]);
      return;
    }
    setPhotoErrors([]);

    setPhotos((prev) => {
      const index = prev.findIndex((p) => p.id === id);
      if (index === -1) return prev;
      const oldPhoto = prev[index];
      if (oldPhoto?.file) URL.revokeObjectURL(oldPhoto.url);
      setBrokenImages((b) => b.filter((item) => item !== id));
      setImageMetadata((m) => {
        const copy = { ...m };
        delete copy[id];
        return copy;
      });

      const updated = [...prev];
      const newPhoto = {
        id: `${file.name}-${file.lastModified}-${Math.random()}`,
        file,
        url: URL.createObjectURL(file),
        isSaved: false,
        name: file.name,
        size: file.size,
      };
      updated[index] = newPhoto;
      setInspectingPhotoId((curr) => (curr === id ? newPhoto.id : curr));
      return updated;
    });
  };

  const handleStartReplace = (id) => {
    setReplacingPhotoId(id);
    if (replaceFileInputRef.current) {
      replaceFileInputRef.current.value = "";
      replaceFileInputRef.current.click();
    }
  };

  const handleReplaceFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file && replacingPhotoId) {
      replacePhoto(replacingPhotoId, file);
    }
    setReplacingPhotoId(null);
    e.target.value = "";
  };

  const handleImageError = (id) => {
    setBrokenImages((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const makeCover = (id) =>
    setPhotos((prev) => [prev.find((p) => p.id === id), ...prev.filter((p) => p.id !== id)]);

  const isChannelChecked = (ch) => {
    if (channelIds.includes(ch.id)) return true;
    const matchingChannels = channels.filter(
      (c) =>
        (c.type && ch.type && c.type.toLowerCase() === ch.type.toLowerCase()) ||
        (c.name && ch.name && c.name.trim().toLowerCase() === ch.name.trim().toLowerCase())
    );
    return matchingChannels.some((c) => channelIds.includes(c.id));
  };

  const toggleChannel = (ch) => {
    const matchingChannels = channels.filter(
      (c) =>
        (c.type && ch.type && c.type.toLowerCase() === ch.type.toLowerCase()) ||
        (c.name && ch.name && c.name.trim().toLowerCase() === ch.name.trim().toLowerCase())
    );
    const matchingIds = matchingChannels.map((c) => c.id);
    const checked = isChannelChecked(ch);
    if (checked) {
      setChannelIds((prev) => prev.filter((id) => !matchingIds.includes(id) && id !== ch.id));
    } else {
      setChannelIds((prev) => [...prev.filter((id) => !matchingIds.includes(id)), ch.id]);
    }
  };

  const fail = (message, errors = {}) => {
    setSaving(false);
    setFieldErrors(errors);
    setError(message);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Upload any photos not sent yet, keeping their order; returns the urls, or null on failure
  const uploadPhotos = async () => {
    const urls = [];
    const updated = [...photos];

    for (let i = 0; i < updated.length; i += 1) {
      const photo = updated[i];
      if (!photo.uploadedUrl) {
        setUploadingPhotoId(photo.id);
        const res = await apiUpload("/api/v1/catalog/products/images/", "image", photo.file);
        if (!res.ok) {
          setUploadingPhotoId(null);
          setPhotos(updated);
          return { error: `${photo.name || photo.file.name}: ${res.error}` };
        }
        updated[i] = { ...photo, uploadedUrl: res.data.url, isSaved: true };
      }
      urls.push(updated[i].uploadedUrl);
    }

    setUploadingPhotoId(null);
    setPhotos(updated);
    return { urls };
  };

  /* save */
  const handleSave = async () => {
    const errors = {};
    if (!name.trim()) errors.title = "Give your product a name.";
    if (price !== "" && !(parseFloat(price) >= 0)) errors.price = "Enter a price of 0 or more.";
    if (compareAt !== "" && !(parseFloat(compareAt) >= 0))
      errors.compareAt = "Enter a compare-at price of 0 or more.";
    if (costPerItem !== "" && !(parseFloat(costPerItem) >= 0))
      errors.costPerItem = "Enter a cost of 0 or more.";
    if (quantity !== "" && !(Number.isInteger(Number(quantity)) && Number(quantity) >= 0)) {
      errors.quantity = "Enter a whole number of 0 or more.";
    }
    if (quantity !== "" && !locationId) {
      errors.location = locations.length
        ? "Choose a location for this stock."
        : "This store has no location yet. Add one under Inventory, or clear the quantity.";
    }
    // Only blocks going Active; an already Active product can still be saved
    if (status === "active" && savedStatus !== "active" && missingForActive.length) {
      errors.status = `Before making this product Active, add: ${missingForActive.join(", ").toLowerCase()}.`;
    }

    if (Object.keys(errors).length) {
      const messages = Object.values(errors);
      fail(messages.length === 1 ? messages[0] : "Please fix the highlighted fields.", errors);
      return;
    }

    setSaving(true);
    setError("");
    setSavedMessage("");
    setFieldErrors({});

    const uploaded = await uploadPhotos();
    if (uploaded.error) {
      fail("A photo couldn't be uploaded.", { images: uploaded.error });
      return;
    }

    // Edit mode only writes stock that actually changed
    // Roles without inventory rights never send stock
    const stockChanged =
      canSetStock &&
      quantity !== "" &&
      (!editing || Number(quantity) !== stockByLocation[locationId]);

    // Sent for the active store: lib/api adds its id to every request (X-Store-Id)
    const payload = {
      title: name.trim(),
      description: sanitizeHtml(about).trim(),
      images: uploaded.urls,
      location: stockChanged ? locationId || null : null,
      quantity: stockChanged ? Number(quantity) : null,
      product_type: productType.trim(),
      vendor: vendor.trim(),
      collections,
      tags,
      status,
      theme_template: pageLayout,
      seo_title: seoTitle.trim(),
      seo_description: seoDescription.trim(),
      handle: (handle || slugify(name)).trim(),
      ...Object.fromEntries(EXTRA_FIELDS.map((f) => [f.key, extra[f.key].trim()])),
    };
    payload.is_taxable = isTaxable;
    if (!failedLists.includes("categories")) payload.category_id = categoryId || null;
    if (!failedLists.includes("channels")) payload.sales_channels = channelIds;

    if (editing) {
      // The price and SKU fields belong to the first variant. They're saved on that variant alone, and the
      // product PATCH carries no variant list, so no other variant can be removed by this save
      if (firstDirty) {
        const firstRes = await apiPatch(`/api/v1/catalog/variants/${variants[0].id}/`, {
          sku: sku.trim(),
          ...(price !== "" && { price }),
          compare_at_price: compareAt === "" ? null : compareAt,
          cost_per_item: costPerItem === "" ? null : costPerItem,
          weight: weight === "" ? "0" : weight,
        });
        if (!firstRes.ok) {
          const fe = firstRes.fieldErrors || {};
          fail(firstRes.formError || Object.values(fe)[0] || "Please fix the highlighted fields.", {
            sku: fe.sku,
            price: fe.price,
            compareAt: fe.compare_at_price,
            costPerItem: fe.cost_per_item,
            weight: fe.weight,
          });
          return;
        }
      }
    } else {
      payload.price = price === "" ? null : price;
      payload.compare_at_price = compareAt === "" ? null : compareAt;
      payload.cost_per_item = costPerItem === "" ? null : costPerItem;
      payload.sku = sku.trim();
      payload.weight = weight === "" ? "0" : weight;
    }

    // Edit mode updates this product (PATCH, scoped to the active store), never creates another
    const res = editing
      ? await apiPatch(`/api/v1/catalog/products/${productId}/`, payload)
      : await apiPost("/api/v1/catalog/products/", payload);

    if (!res.ok) {
      const firstFieldErr = Object.values(res.fieldErrors || {})[0];
      fail(
        res.formError || firstFieldErr || "Please fix the highlighted fields.",
        res.fieldErrors || {}
      );
      return;
    }

    setSaving(false);
    if (!editing) {
      navigate(PRODUCTS_URL);
      return;
    }

    fill(res.data);
    if (stockChanged) {
      // Reload the levels: the saved quantity may have created this location's first stock row
      setStockByLocation((prev) => ({ ...prev, [locationId]: Number(quantity) }));
      const stockRes = await apiGet(`/api/v1/inventory/items/?product=${productId}`);
      if (stockRes.ok) {
        const firstVariant = res.data.variants?.[0]?.id;
        const stockLevels = {};
        listOf(stockRes)
          .filter((item) => item.variant === firstVariant)
          .forEach((item) => (stockLevels[item.location] = item));
        setLevels(stockLevels);
      }
      setStockVersion((n) => n + 1);
    }
    setNeedsBaseline(true);
    setSavedMessage("Changes saved.");
  };

  const handleDelete = async () => {
    if (
      !window.confirm(
        `Delete "${name.trim() || "this product"}"? This can't be undone.\n\nTo hide it but keep its records, cancel and set its status to Archived instead.`
      )
    )
      return;
    setDeleting(true);
    setError("");
    setSavedMessage("");
    let res = await apiDelete(`/api/v1/catalog/products/${productId}/`);
    const confirmMsg = Array.isArray(res.data?.confirm_stock)
      ? res.data.confirm_stock[0]
      : res.data?.confirm_stock;
    if (!res.ok && confirmMsg) {
      if (!window.confirm(`${confirmMsg}\n\nDelete it anyway?`)) {
        setDeleting(false);
        return;
      }
      res = await apiDelete(`/api/v1/catalog/products/${productId}/?confirm_stock=true`);
    }
    setDeleting(false);
    if (!res.ok) {
      setError(res.error);
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    navigate(PRODUCTS_URL);
  };

  // The handle follows the name until the owner edits it
  const changeName = (value) => {
    if (!handle || handle === slugify(name)) setHandle(slugify(value));
    setName(value);
  };

  const storeBrand = (activeStore?.storeName || "SIPNOW").toUpperCase();
  const storeDomain = storeBaseUrl(activeStore);
  const currentHandle = handle || slugify(name) || "product-handle";
  const shownSeoTitle = seoTitle || name || "Your product name";
  const shownSeoDescription =
    seoDescription ||
    plainText(about) ||
    "Add a short description so shoppers know what makes this product special.";

  if (loading || loadError) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <AdminHeader />
        <div className="flex min-h-[calc(100vh-56px)] md:min-h-screen">
          <AdminSidebar />
          <main className="flex-1 min-w-0 bg-white px-4 sm:px-6 py-10 admin-help-pad">
            {loading ? (
              <p className="text-[14px] leading-5 text-slate-500">Loading product...</p>
            ) : (
              <>
                <p className="text-[14px] leading-5 text-red-700">{loadError}</p>
                <Link
                  to={PRODUCTS_URL}
                  className="mt-3 inline-block text-[14px] leading-5 font-medium underline"
                >
                  Back to products
                </Link>
              </>
            )}
          </main>
        </div>
      </div>
    );
  }

  // Right sidebar. Status also shows near the top on phones (statusSection("main"))
  const statusSection = (key) => (
    <div>
      <label
        htmlFor={`status-${key}`}
        className="mb-2 block text-[15px] font-semibold tracking-[-0.01em] text-slate-900"
      >
        Status
      </label>
      <ChevronSelect id={`status-${key}`} value={status} onChange={setStatus}>
        {STATUSES.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </ChevronSelect>
      <p className="mt-2 text-[12.5px] text-slate-500">{statusInfo.text}</p>
      {status === "active" && missingForActive.length > 0 && (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-[12.5px] text-amber-900"
        >
          <p className="font-semibold">
            <Icon name="alert" className="mr-1 inline h-4 w-4" />
            Before this product can be Active, add:
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {missingForActive.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </div>
      )}
      <FieldError message={fieldErrors.status} />
    </div>
  );

  const checkedChannels = displayedChannels.filter(isChannelChecked).length;
  const channelSummary = !displayedChannels.length
    ? "Channels not connected yet"
    : checkedChannels === displayedChannels.length
      ? "All channels"
      : checkedChannels === 0
        ? "No channels"
        : `${checkedChannels} of ${displayedChannels.length} channels`;

  const openChannels = () => {
    setChannelDraft(displayedChannels.filter(isChannelChecked).map((c) => c.id));
    setChannelsOpen(true);
  };

  // Done: apply the ticked channels. Only the channels change, never the status
  const applyChannels = () => {
    displayedChannels.forEach((ch) => {
      if (channelDraft.includes(ch.id) !== isChannelChecked(ch)) toggleChannel(ch);
    });
    setChannelsOpen(false);
  };

  const closeAdding = () => {
    setAdding(null);
    setAddError("");
  };

  // A value picked or typed in the "+" popover. Type, vendor and tags save with the product;
  // a new collection is created straight away, after the user confirms
  const addValue = async (field, raw) => {
    const value = raw.trim();
    if (!value) return;
    if (field === "type") {
      setProductType(value);
      setKnownTypes((prev) => uniqueText([...prev, value]));
    } else if (field === "vendor") {
      setVendor(value);
      setKnownVendors((prev) => uniqueText([...prev, value]));
    } else if (field === "tags") {
      if (!tags.some((t) => sameText(t, value))) setTags([...tags, value]);
    } else {
      const existing = [...storeCollections, ...automatedCollections].find((c) =>
        sameText(c, value)
      );
      if (existing) {
        if (
          !automatedCollections.includes(existing) &&
          !collections.some((c) => sameText(c, existing))
        ) {
          setCollections([...collections, existing]);
        }
      } else {
        if (
          !window.confirm(
            `Create a new collection called "${value}"? It's created now, before you save the product. Collections don't apply discounts.`
          )
        )
          return;
        setAddBusy(true);
        setAddError("");
        const res = await apiPost("/api/v1/catalog/collections/", { name: value });
        setAddBusy(false);
        if (!res.ok) {
          setAddError(res.error || "The collection couldn't be created.");
          return;
        }
        const created = res.data?.name || value;
        setStoreCollections((prev) => uniqueText([...prev, created]));
        setCollections((prev) => [...prev, created]);
      }
    }
    closeAdding();
  };

  // Label row with a "+" button that opens the shared search popover
  const addRow = (field, label, options, selected) => (
    <div className="relative mb-2 flex items-center justify-between">
      <span className="text-[15px] font-semibold tracking-[-0.01em] text-slate-900">{label}</span>
      <CircleAddButton
        label={`Add ${label.toLowerCase()}`}
        onClick={() => (adding === field ? closeAdding() : setAdding(field))}
      />
      {adding === field && (
        <AddValuePopover
          title={label}
          options={options}
          selected={selected}
          onPick={(value) => addValue(field, value)}
          onClose={closeAdding}
          busy={addBusy}
          error={addError}
        />
      )}
    </div>
  );

  const manualCollections = collections.filter((c) => !automatedCollections.includes(c));
  const typeOptions = uniqueText([...knownTypes, productType]);
  const vendorOptions = uniqueText([...knownVendors, vendor]);
  const salesRow = sales?.rows?.[0];
  const formatMoney = (value) =>
    new Intl.NumberFormat("en-AU", {
      style: "currency",
      currency: sales?.currency_code || "AUD",
    }).format(Number(value) || 0);

  const sidebar = (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(24,24,27,0.05)]">
      <section className="hidden p-5 xl:block">{statusSection("side")}</section>

      <section className="p-5 xl:border-t xl:border-slate-200">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-slate-900">
            Publishing
          </h2>
          <button
            type="button"
            onClick={openChannels}
            disabled={!displayedChannels.length}
            aria-label="Manage sales channels"
            title="Manage sales channels"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <SlidersHorizontal className="h-5 w-5" strokeWidth={1.6} />
          </button>
        </div>
        {/* No issue-count badge: the backend doesn't report channel issues */}
        <p className="flex items-center gap-2 text-[14px] leading-5 font-medium text-slate-800">
          <Share2 className="h-4.5 w-4.5" strokeWidth={1.6} aria-hidden="true" />
          {channelSummary}
        </p>
        <FieldError message={fieldErrors.sales_channels} />
      </section>

      <section className="border-t border-slate-200 px-5 py-5">
        <h2 className="mb-2 text-[15px] font-semibold tracking-[-0.01em] text-slate-900">Sales</h2>
        {!editing ? (
          <p className="text-[14px] leading-5 text-slate-600">No recent sales of this product</p>
        ) : !canSeeSales ? (
          <p className="text-[14px] leading-5 text-slate-500">Your role can't view sales.</p>
        ) : sales === null ? (
          <p className="text-[14px] leading-5 text-slate-500">Loading sales...</p>
        ) : sales.error ? (
          <p className="text-[14px] leading-5 text-red-600">{sales.error}</p>
        ) : !salesRow || !Number(salesRow.units) ? (
          <p className="text-[14px] leading-5 text-slate-600">No recent sales of this product</p>
        ) : (
          <>
            <p className="text-[14px] leading-5 text-slate-800">
              <span className="font-semibold">{salesRow.units}</span> units sold ·{" "}
              <span className="font-semibold">{formatMoney(salesRow.net_sales)}</span> net sales
            </p>
            <p className="mt-1 text-[12.5px] text-slate-500">
              Last 30 days. Net sales = gross sales minus discounts.
            </p>
          </>
        )}
        {editing && canSeeSales && (
          <Link
            to="/admin/online-store/reports/net-sales-by-product"
            className="mt-3 inline-block text-[14px] leading-5 font-medium text-blue-700 hover:underline"
          >
            View details
          </Link>
        )}
      </section>

      <section className="space-y-5 border-t border-slate-200 px-5 py-5">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-slate-900">
          Product organization
          <span
            tabIndex={0}
            title="Type, vendor, collections and tags help staff and shoppers find and sort products. Being in a collection doesn't apply a discount."
            aria-label="Type, vendor, collections and tags help staff and shoppers find and sort products. Being in a collection doesn't apply a discount."
            className="inline-flex h-4.5 w-4.5 cursor-help items-center justify-center rounded-full border-[1.5px] border-slate-600 text-[11px] font-bold text-slate-700"
          >
            i
          </span>
        </h2>

        <div>
          <label
            htmlFor="product-category"
            className="mb-2 block text-[15px] font-semibold tracking-[-0.01em] text-slate-900"
          >
            Category
          </label>
          <ChevronSelect id="product-category" value={categoryId} onChange={setCategoryId}>
            <option value="">{categoryRows.length ? "No category" : "No categories yet"}</option>
            {categoryRows.map((row) => (
              <option key={row.id} value={row.id}>
                {row.label}
              </option>
            ))}
          </ChevronSelect>
          <FieldError message={fieldErrors.category_id} />
        </div>

        <div>
          {addRow("type", "Type", typeOptions, [])}
          <ChevronSelect value={productType} onChange={setProductType} label="Type">
            <option value="">No type</option>
            {typeOptions.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </ChevronSelect>
          <FieldError message={fieldErrors.product_type} />
        </div>

        <div>
          {addRow("vendor", "Vendor", vendorOptions, [])}
          <ChevronSelect value={vendor} onChange={setVendor} label="Vendor">
            <option value="">No vendor</option>
            {vendorOptions.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </ChevronSelect>
          <FieldError message={fieldErrors.vendor} />
        </div>

        <div>
          {addRow("collections", "Collections", storeCollections, collections)}
          <ChipBox
            values={manualCollections}
            onRemove={(c) => setCollections(collections.filter((x) => x !== c))}
            empty="No collections"
          />
          {collections.some((c) => automatedCollections.includes(c)) && (
            <p className="mt-1.5 text-[12px] text-slate-500">
              Also in, by their conditions:{" "}
              {collections.filter((c) => automatedCollections.includes(c)).join(", ")}
            </p>
          )}
          <FieldError message={fieldErrors.collections} />
        </div>

        <div>
          {addRow("tags", "Tags", [], tags)}
          <ChipBox
            values={tags}
            onRemove={(t) => setTags(tags.filter((x) => x !== t))}
            empty="No tags"
          />
          <FieldError message={fieldErrors.tags} />
        </div>
      </section>

      {channelsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && setChannelsOpen(false)}
          onKeyDown={(e) => e.key === "Escape" && setChannelsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="channels-title"
            className="w-full max-w-sm rounded-2xl bg-white shadow-xl"
          >
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 id="channels-title" className="text-[16px] font-semibold text-slate-900">
                Manage sales channels
              </h2>
              <p className="mt-1 text-[12.5px] text-slate-500">
                Choosing a channel doesn't change the product's status. A Draft product stays hidden
                until it's Active.
              </p>
            </div>
            <div className="space-y-1 px-5 py-3">
              {displayedChannels.map((ch, i) => (
                <label
                  key={ch.id}
                  className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-[14px] leading-5 hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    autoFocus={i === 0}
                    checked={channelDraft.includes(ch.id)}
                    onChange={(e) =>
                      setChannelDraft((prev) =>
                        e.target.checked ? [...prev, ch.id] : prev.filter((id) => id !== ch.id)
                      )
                    }
                    className="h-4 w-4 accent-orange-600"
                  />
                  {ch.name}
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
              <button
                type="button"
                onClick={() => setChannelsOpen(false)}
                className="h-9 rounded-full px-4 text-[14px] leading-5 font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={applyChannels}
                className="h-9 rounded-full px-5 text-[14px] leading-5 font-semibold text-white"
                style={{ backgroundColor: NAVY }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AdminHeader />

      <div className="flex min-h-[calc(100vh-56px)] md:min-h-screen">
        <AdminSidebar />

        <main className="flex-1 min-w-0 overflow-x-clip bg-slate-50 admin-help-pad">
          {/* STICKY ACTION BAR */}
          <div className="sticky top-14 z-30 border-b border-slate-200 bg-slate-50 md:top-0">
            {customizerBackUrl && (
              <div className="border-b border-slate-200 bg-white px-3 py-2 sm:px-6">
                <button
                  type="button"
                  onClick={backToCustomizer}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-slate-900 px-4 text-[14px] leading-5 font-semibold text-white hover:bg-slate-700"
                >
                  <Icon name="arrow-left" className="h-4 w-4" /> Back to customizer
                </button>
              </div>
            )}
            <div className="flex items-center justify-between gap-3 px-3 py-3 sm:px-6">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={leave}
                  aria-label="Back to products"
                  title="Back to products"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-700 shadow-[0_1px_2px_rgba(24,24,27,0.05)] transition hover:bg-slate-100"
                >
                  <ChevronLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={leave}
                  className="text-[14px] leading-5 font-medium text-slate-600 hover:text-orange-600"
                >
                  Products
                </button>
                {dirty && (
                  <span className="hidden md:inline text-[12.5px] font-medium text-amber-700">
                    ● Unsaved changes
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {!canEdit && (
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-[12.5px] font-semibold text-slate-600">
                    View only
                  </span>
                )}
                {editing && canEdit && (
                  <button
                    type="button"
                    onClick={leave}
                    disabled={saving || deleting}
                    className="h-9 rounded-full px-4 text-[14px] leading-5 font-medium text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                  >
                    Cancel
                  </button>
                )}
                {editing ? (
                  canDelete && (
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={deleting || saving}
                      className="h-9 rounded-full border border-red-200 px-4 text-[14px] leading-5 font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      {deleting ? "Deleting..." : "Delete"}
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    onClick={leave}
                    className="h-9 rounded-full px-4 text-[14px] leading-5 font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Discard
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving || deleting}
                    className="h-9 rounded-full px-5 text-[14px] leading-5 font-semibold text-white shadow-sm transition hover:opacity-90 disabled:opacity-50"
                    style={{ backgroundColor: NAVY }}
                  >
                    {saving ? "Saving..." : editing ? "Save changes" : "Save product"}
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="mx-auto max-w-300 px-4 py-6 sm:px-6">
            <div className="mb-6">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="min-w-0 break-words text-[26px] font-semibold leading-tight tracking-[-0.02em] text-slate-900">
                  {name.trim() || (editing ? "Product" : "New product")}
                </h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${statusInfo.badge}`}
                >
                  {statusInfo.label}
                </span>
              </div>
              {(!canEdit || !editing) && (
                <p className="mt-1 text-[14px] leading-5 text-slate-500">
                  {!canEdit
                    ? "Your role can view this product but not change it."
                    : "Only the title is required. You can come back and fill in the rest later."}
                </p>
              )}
            </div>

            {error && (
              <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[14px] leading-5 text-red-700">
                {error}
              </div>
            )}
            {savedMessage && (
              <div
                role="status"
                className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[14px] leading-5 text-emerald-800"
              >
                {savedMessage}
              </div>
            )}

            {/* View-only roles: every field and button inside is disabled */}
            <fieldset disabled={!canEdit} className="m-0 min-w-0 border-0 p-0">
              <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_310px] xl:items-start">
                <div className="min-w-0 space-y-5">
                  {/* 1 BASIC INFO */}
                  <Card>
                    <div className="space-y-4">
                      <Field label="Title" error={fieldErrors.title}>
                        <input
                          value={name}
                          onChange={(e) => changeName(e.target.value)}
                          placeholder="e.g. Zonzo Chardonnay 2023 750ml"
                          className={`${inputClass} ${withError(fieldErrors.title)}`}
                          autoFocus
                        />
                      </Field>

                      <Field
                        as="div"
                        label="Description"
                        help={`${plainText(about).length} characters`}
                        error={fieldErrors.description}
                      >
                        <RichTextEditor
                          id="product-description"
                          value={about}
                          onChange={setAbout}
                          placeholder="Tell shoppers what it is, what it's made of and why they'll love it."
                          error={fieldErrors.description}
                        />
                      </Field>
                    </div>
                  </Card>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.05)] xl:hidden">
                    {statusSection("main")}
                  </div>

                  {/* 2 MEDIA */}
                  <Card
                    title="Media"
                    hint="Add clear photos of your product (recommended: 1024 × 1280 px, up to 2 MB). The first photo is the primary cover shoppers see."
                    action={
                      <button
                        type="button"
                        onClick={() => mainFileInputRef.current?.click()}
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[12.5px] font-semibold text-charcoal-navy shadow-2xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Upload className="h-3.5 w-3.5" strokeWidth={2.5} />
                        Add media
                      </button>
                    }
                  >
                    {/* Hidden file input for adding multiple images */}
                    <input
                      ref={mainFileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      multiple
                      className="hidden"
                      disabled={saving}
                      onChange={(e) => {
                        addPhotos(e.target.files);
                        e.target.value = "";
                      }}
                    />

                    {/* Hidden file input for replacing an individual image */}
                    <input
                      ref={replaceFileInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={saving}
                      onChange={handleReplaceFileChange}
                    />

                    {/* Photos Grid or Empty Drag & Drop Area */}
                    {photos.length === 0 ? (
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragging(true);
                        }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragging(false);
                          if (!saving) addPhotos(e.dataTransfer.files);
                        }}
                        className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition ${
                          dragging
                            ? "border-orange-600 bg-slate-100"
                            : "border-slate-200 bg-slate-50 hover:bg-slate-50"
                        }`}
                      >
                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
                          <Upload className="h-6 w-6 text-slate-400" strokeWidth={1.7} />
                        </div>
                        <p className="text-[14px] leading-5 font-semibold text-charcoal-navy">
                          Upload product images
                        </p>
                        <p className="mt-1 text-[12.5px] text-slate-500">
                          Drag and drop images here, or browse files from your computer
                        </p>
                        <p className="mt-0.5 text-[12px] text-slate-400">
                          Accepted formats: JPG, PNG, WEBP • Recommended: 1024 × 1280 px (4:5 ratio,
                          up to 2 MB)
                        </p>
                        <button
                          type="button"
                          onClick={() => mainFileInputRef.current?.click()}
                          disabled={saving}
                          className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-orange-600 px-4 py-2 text-[12.5px] font-semibold text-white shadow-xs transition hover:bg-brand-navy-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Upload className="h-3.5 w-3.5" strokeWidth={2.5} />
                          Select images
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                        {photos.map((photo, i) => {
                          const isCover = i === 0;
                          const isBroken = brokenImages.includes(photo.id);
                          const isUploading = uploadingPhotoId === photo.id;
                          const meta = imageMetadata[photo.id];
                          const aspectClass =
                            meta?.width && meta?.height
                              ? meta.height > meta.width * 1.05
                                ? "aspect-[3/4]"
                                : meta.width > meta.height * 1.05
                                  ? "aspect-[4/3]"
                                  : "aspect-square"
                              : "aspect-square";

                          return (
                            <div
                              key={photo.id}
                              onClick={() => !isUploading && setInspectingPhotoId(photo.id)}
                              className={`group relative flex items-center justify-center ${aspectClass} cursor-pointer overflow-hidden rounded-xl border bg-slate-50 p-1.5 transition ${
                                isCover
                                  ? "border-orange-600 ring-2 ring-ink/15 col-span-2 row-span-2"
                                  : "border-slate-200 hover:border-slate-400"
                              }`}
                              title="Click to view image information & preview"
                            >
                              {/* Image or Broken fallback */}
                              {isBroken ? (
                                <div className="flex h-full w-full flex-col items-center justify-center p-3 text-center text-slate-400">
                                  <AlertTriangle
                                    className="mb-1 h-7 w-7 text-slate-300"
                                    strokeWidth={1.5}
                                  />
                                  <span className="text-[12px] font-medium text-slate-600">
                                    Image unavailable
                                  </span>
                                  <span className="truncate max-w-30 text-[11px] text-slate-400">
                                    {photo.name}
                                  </span>
                                </div>
                              ) : (
                                <img
                                  src={photo.url}
                                  alt={photo.name || "Product image"}
                                  loading="lazy"
                                  onError={() => handleImageError(photo.id)}
                                  className="h-full w-full object-contain object-center transition duration-200 group-hover:scale-102"
                                />
                              )}

                              {/* Uploading Spinner Overlay */}
                              {isUploading && (
                                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/60 text-white backdrop-blur-2xs">
                                  <Loader2 className="mb-1.5 h-6 w-6 animate-spin text-white" />
                                  <span className="text-[12px] font-semibold">Uploading…</span>
                                </div>
                              )}

                              {/* Top Badges */}
                              <div className="absolute left-2 top-2 z-10 flex flex-wrap gap-1.5 pointer-events-none">
                                {isCover && (
                                  <span className="rounded-md bg-orange-600 px-2 py-0.5 text-[11px] font-bold text-white shadow-xs">
                                    <Icon name="star" className="inline h-3 w-3" /> Primary
                                  </span>
                                )}
                                {photo.isSaved ? (
                                  <span className="rounded-md border border-emerald-200 bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 shadow-2xs">
                                    Saved
                                  </span>
                                ) : (
                                  <span className="rounded-md bg-violet-600 px-1.5 py-0.5 text-[11px] font-semibold text-white shadow-xs">
                                    New preview
                                  </span>
                                )}
                              </div>

                              {/* Hover Action Buttons */}
                              <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-end gap-1.5 p-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100 bg-linear-to-t from-black/60 to-transparent">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setInspectingPhotoId(photo.id);
                                  }}
                                  disabled={saving}
                                  className="rounded-md bg-white/95 hover:bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 shadow-sm transition disabled:opacity-50 inline-flex items-center gap-1"
                                  title="View image details and metadata"
                                >
                                  <Info className="h-3 w-3" strokeWidth={2} />
                                  Info
                                </button>
                                {!isCover && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      makeCover(photo.id);
                                    }}
                                    disabled={saving}
                                    className="rounded-md bg-white/95 hover:bg-white px-2 py-1 text-[11px] font-semibold text-charcoal-navy shadow-sm transition disabled:opacity-50"
                                    title="Set as primary product image"
                                  >
                                    Make primary
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleStartReplace(photo.id);
                                  }}
                                  disabled={saving}
                                  className="rounded-md bg-white/95 hover:bg-white px-2 py-1 text-[11px] font-semibold text-slate-800 shadow-sm transition disabled:opacity-50"
                                  title="Replace with another image"
                                >
                                  Replace
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    removePhoto(photo.id);
                                  }}
                                  disabled={saving}
                                  className="rounded-md bg-red-600/95 hover:bg-red-600 px-2 py-1 text-[11px] font-semibold text-white shadow-sm transition disabled:opacity-50"
                                  title="Remove this image"
                                >
                                  Remove
                                </button>
                              </div>
                            </div>
                          );
                        })}

                        {/* Add More Drop Target inside Grid */}
                        <div
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDragging(true);
                          }}
                          onDragLeave={() => setDragging(false)}
                          onDrop={(e) => {
                            e.preventDefault();
                            setDragging(false);
                            if (!saving) addPhotos(e.dataTransfer.files);
                          }}
                          onClick={() => {
                            if (!saving) mainFileInputRef.current?.click();
                          }}
                          className={`flex aspect-square cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-3 text-center transition ${
                            dragging
                              ? "border-orange-600 bg-slate-100"
                              : "border-slate-200 bg-slate-50 hover:border-slate-400 hover:bg-slate-50"
                          } ${saving ? "pointer-events-none opacity-50" : ""}`}
                        >
                          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-200/80 text-charcoal-navy">
                            <Plus className="h-4 w-4" strokeWidth={2.5} />
                          </div>
                          <span className="text-[12.5px] font-semibold text-charcoal-navy">
                            Add image
                          </span>
                          <span className="text-[11px] text-slate-400">or drop here</span>
                        </div>
                      </div>
                    )}

                    {/* Validation Error Alerts */}
                    {photoErrors.length > 0 && (
                      <div
                        role="alert"
                        className="mt-3 flex items-start justify-between rounded-lg border border-red-200 bg-red-50 p-3 text-[14px] leading-5 text-red-700"
                      >
                        <div>
                          <p className="font-semibold text-red-800">
                            {photoErrors.length === 1
                              ? "1 file could not be added:"
                              : `${photoErrors.length} files could not be added:`}
                          </p>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[12.5px]">
                            {photoErrors.map((item, i) => (
                              <li key={`${item.name}-${i}`}>
                                <span className="font-medium break-all">{item.name}</span>:{" "}
                                {item.message}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPhotoErrors([])}
                          className="ml-3 inline-flex h-5 w-5 items-center justify-center rounded text-red-500 hover:bg-red-100 hover:text-red-700"
                          aria-label="Dismiss errors"
                        >
                          <Icon name="x" className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                    <FieldError message={fieldErrors.images} />
                  </Card>

                  {/* Image Information / Metadata Modal */}
                  {inspectingPhoto && (
                    <Modal
                      title="Image Information"
                      onClose={() => setInspectingPhotoId(null)}
                      wide
                      footer={
                        <div className="flex w-full flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            {photos[0]?.id !== inspectingPhoto.id && (
                              <button
                                type="button"
                                onClick={() => {
                                  makeCover(inspectingPhoto.id);
                                  setInspectingPhotoId(null);
                                }}
                                className={outlineButton}
                              >
                                Make primary
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const idToReplace = inspectingPhoto.id;
                                setInspectingPhotoId(null);
                                handleStartReplace(idToReplace);
                              }}
                              className={outlineButton}
                            >
                              Replace image
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const idToRemove = inspectingPhoto.id;
                                setInspectingPhotoId(null);
                                removePhoto(idToRemove);
                              }}
                              className="h-8 rounded-full border border-red-200 bg-white px-3.5 text-[12.5px] font-semibold text-red-600 hover:bg-red-50"
                            >
                              Remove
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setInspectingPhotoId(null)}
                            className={primaryButton}
                          >
                            Close
                          </button>
                        </div>
                      }
                    >
                      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                        {/* Left Column: Image Preview */}
                        <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-900/5 p-4 md:col-span-6">
                          <div className="relative flex max-h-[360px] w-full items-center justify-center overflow-hidden rounded-lg">
                            <img
                              src={inspectingPhoto.url}
                              alt={inspectingPhoto.name || "Product image"}
                              className="max-h-[340px] max-w-full rounded-md object-contain shadow-xs"
                            />
                          </div>
                          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                            {photos[0]?.id === inspectingPhoto.id && (
                              <span className="inline-flex items-center rounded-md bg-orange-600 px-2.5 py-0.5 text-[12.5px] font-bold text-white shadow-xs">
                                <Star className="inline-block h-3.5 w-3.5 mr-1 fill-current" />
                                Primary Cover
                              </span>
                            )}
                            {inspectingPhoto.isSaved ? (
                              <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[12.5px] font-semibold text-emerald-700">
                                Saved on server
                              </span>
                            ) : (
                              <span className="rounded-md bg-violet-600 px-2.5 py-0.5 text-[12.5px] font-semibold text-white shadow-xs">
                                New Upload
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Right Column: Metadata Details */}
                        <div className="flex flex-col justify-between space-y-4 md:col-span-6">
                          <div>
                            <h3 className="text-[12.5px] font-bold uppercase tracking-wider text-slate-500">
                              File Metadata
                            </h3>
                            <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/60 text-[12.5px]">
                              {/* File Name */}
                              <div className="flex items-center justify-between px-3.5 py-2.5">
                                <span className="font-medium text-slate-500">File Name</span>
                                <span
                                  className="max-w-[200px] truncate font-semibold text-slate-900"
                                  title={inspectingPhoto.name}
                                >
                                  {inspectingPhoto.name || "image"}
                                </span>
                              </div>

                              {/* File Size */}
                              <div className="flex items-center justify-between px-3.5 py-2.5">
                                <span className="font-medium text-slate-500">File Size</span>
                                <div className="text-right">
                                  <span className="font-semibold text-slate-900">
                                    {inspectingPhoto.size || imageMetadata[inspectingPhoto.id]?.size
                                      ? formatFileSize(
                                          inspectingPhoto.size ||
                                            imageMetadata[inspectingPhoto.id]?.size
                                        )
                                      : inspectingPhoto.isSaved
                                        ? "Stored on server"
                                        : "Unknown"}
                                  </span>
                                  <span className="block text-[11px] text-slate-400">
                                    Max recommended: 2 MB
                                  </span>
                                </div>
                              </div>

                              {/* Dimensions */}
                              <div className="flex items-center justify-between px-3.5 py-2.5">
                                <span className="font-medium text-slate-500">Dimensions</span>
                                <div className="text-right">
                                  <span className="font-semibold text-slate-900">
                                    {imageMetadata[inspectingPhoto.id]?.loading ? (
                                      <span className="text-slate-400">Loading dimensions…</span>
                                    ) : imageMetadata[inspectingPhoto.id]?.width &&
                                      imageMetadata[inspectingPhoto.id]?.height ? (
                                      `${imageMetadata[inspectingPhoto.id].width} × ${imageMetadata[inspectingPhoto.id].height} px`
                                    ) : (
                                      <span className="text-slate-400">Unavailable</span>
                                    )}
                                  </span>
                                  <span className="block text-[11px] text-slate-400">
                                    Recommended: 1024 × 1280 px
                                  </span>
                                </div>
                              </div>

                              {/* Format */}
                              <div className="flex items-center justify-between px-3.5 py-2.5">
                                <span className="font-medium text-slate-500">Format</span>
                                <span className="inline-flex items-center rounded-md bg-slate-200/80 px-2 py-0.5 font-bold uppercase text-slate-800">
                                  {imageMetadata[inspectingPhoto.id]?.format ||
                                    getImageFormat(
                                      inspectingPhoto.file,
                                      inspectingPhoto.url,
                                      inspectingPhoto.name
                                    )}
                                </span>
                              </div>

                              {/* Aspect Ratio */}
                              <div className="flex items-center justify-between px-3.5 py-2.5">
                                <span className="font-medium text-slate-500">Aspect Ratio</span>
                                <div className="text-right">
                                  <span className="font-semibold text-slate-900">
                                    {imageMetadata[inspectingPhoto.id]?.aspectRatio ||
                                      (imageMetadata[inspectingPhoto.id]?.loading
                                        ? "Calculating…"
                                        : "—")}
                                  </span>
                                  <span className="block text-[11px] text-slate-400">
                                    Recommended: 4:5
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </Modal>
                  )}

                  {/* 3 PRICING */}
                  <Card
                    title="Pricing"
                    hint={`What customers pay, in ${currencyName(storeCurrency)} (${storeCurrency}).`}
                  >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <Field
                        label={`Selling price (${storeCurrency || "—"})`}
                        error={fieldErrors.price}
                      >
                        <MoneyInput
                          value={price}
                          onChange={setPrice}
                          error={fieldErrors.price}
                          symbol={currencyGlyph(storeCurrency)}
                        />
                      </Field>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowDisplayPrices((v) => !v)}
                      aria-expanded={showDisplayPrices}
                      className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-charcoal-navy hover:underline"
                    >
                      Additional display prices
                      <ChevronDown
                        className={`h-4 w-4 transition-transform ${showDisplayPrices ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    {showDisplayPrices && (
                      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <span className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-charcoal-navy">
                            Compare-at price
                            <span
                              title="To show a reduced price, move the product's original price into Compare-at price. Enter a lower value into Price."
                              aria-label="To show a reduced price, move the product's original price into Compare-at price. Enter a lower value into Price."
                              className="inline-flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-slate-400 text-[11px] font-bold text-slate-500"
                            >
                              ?
                            </span>
                          </span>
                          <MoneyInput
                            value={compareAt}
                            onChange={setCompareAt}
                            error={fieldErrors.compareAt}
                            symbol={currencyGlyph(storeCurrency)}
                          />
                          <FieldError message={fieldErrors.compareAt} />
                          {!fieldErrors.compareAt &&
                            compareAt !== "" &&
                            parseFloat(compareAt) >= 0 &&
                            !(parseFloat(compareAt) > (parseFloat(price) || 0)) && (
                              <span className="mt-1 block text-[12.5px] text-amber-600">
                                Compare-at price should be higher than Price to show a discount
                              </span>
                            )}
                        </div>
                      </div>
                    )}
                    <label className="mt-4 flex items-center gap-2 text-[13px] text-charcoal-navy">
                      <input
                        type="checkbox"
                        checked={isTaxable}
                        onChange={(e) => setIsTaxable(e.target.checked)}
                      />
                      Charge GST on this product
                    </label>

                    <div className="mt-5 border-t border-slate-200 pt-4">
                      <p className="text-[13px] font-semibold text-charcoal-navy">
                        Internal costs{" "}
                        <span className="font-normal text-slate-500">
                          (never shown to customers)
                        </span>
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <Field label="Cost per item" error={fieldErrors.costPerItem}>
                          <MoneyInput
                            value={costPerItem}
                            onChange={setCostPerItem}
                            error={fieldErrors.costPerItem}
                            symbol={currencyGlyph(storeCurrency)}
                          />
                        </Field>
                        {(() => {
                          const cost = parseFloat(costPerItem);
                          const sell = parseFloat(price);
                          const ok = costPerItem !== "" && !isNaN(cost) && !isNaN(sell);
                          const profit = ok ? sell - cost : null;
                          const margin = ok && sell > 0 ? (profit / sell) * 100 : null;
                          return (
                            <>
                              <Field label="Profit">
                                <input
                                  readOnly
                                  value={profit === null ? "" : profit.toFixed(2)}
                                  placeholder="--"
                                  className={`${inputClass} bg-slate-50 text-slate-600`}
                                />
                              </Field>
                              <Field label="Margin">
                                <input
                                  readOnly
                                  value={margin === null ? "" : `${margin.toFixed(2)}%`}
                                  placeholder="--"
                                  className={`${inputClass} bg-slate-50 text-slate-600`}
                                />
                              </Field>
                            </>
                          );
                        })()}
                      </div>
                    </div>
                  </Card>

                  <VariantsSection
                    productId={editing ? productId : null}
                    productTitle={name}
                    productImage={photos[0]?.url || null}
                    options={productOptions}
                    variants={variants}
                    locations={locations}
                    canEdit={canEdit}
                    canSeeStock={canSeeStock}
                    canSetStock={canSetStock}
                    stockVersion={stockVersion}
                    channelCount={checkedChannels}
                    onSaved={variantsSaved}
                    onDirtyChange={setVariantsDirty}
                  />

                  {/* 4 STOCK */}
                  <Card
                    title="Inventory"
                    hint="Your stock codes, and how many you have at each location."
                    action={
                      canSeeStock && (
                        <Link
                          to="/admin/online-store/inventory"
                          className="inline-flex h-8 items-center rounded-full border border-charcoal-navy/20 bg-white px-3.5 text-[12.5px] font-semibold text-charcoal-navy hover:bg-orange-600/90 hover:text-white"
                        >
                          Adjust stock and history
                        </Link>
                      )
                    }
                  >
                    {variants.length > 1 && (
                      <p className="mb-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[12.5px] text-slate-600">
                        This product has {variants.length} variants. The SKU, price and stock here
                        are for the first one ({variants[0].sku || "no SKU"}). Each variant keeps
                        its own stock; manage them all in Variants above.
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <Field label="SKU" help="Your own stock code" error={fieldErrors.sku}>
                        <input
                          value={sku}
                          onChange={(e) => {
                            setSku(e.target.value);
                            if (fieldErrors.sku) {
                              setFieldErrors((prev) => ({ ...prev, sku: undefined }));
                            }
                          }}
                          placeholder="e.g. WINE-ZC-750"
                          className={`${inputClass} ${withError(fieldErrors.sku)}`}
                        />
                      </Field>
                      <Field label="Barcode" help="GTIN, EAN or UPC">
                        <input
                          disabled
                          placeholder="Not available yet"
                          className={`${inputClass} disabled:bg-slate-50 disabled:text-slate-400`}
                        />
                      </Field>
                      <Field
                        label="Weight"
                        help="Per item, in your store's weight unit. Used for shipping rates."
                        error={fieldErrors.weight}
                      >
                        <div className="relative">
                          <input
                            type="number"
                            min="0"
                            step="0.001"
                            value={weight}
                            onChange={(e) => setWeight(e.target.value)}
                            placeholder="0"
                            className={`${inputClass} ${withError(fieldErrors.weight)} pr-12`}
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[14px] leading-5 text-slate-500">
                            {storeWeightUnit}
                          </span>
                        </div>
                      </Field>
                      {!canSeeStock ? (
                        <p className="text-[14px] leading-5 text-slate-500 sm:col-span-2 sm:self-end">
                          Stock levels are managed by people with inventory access.
                        </p>
                      ) : (
                        <>
                          <div>
                            <Field
                              label="Location"
                              help={locations.length ? "Where this stock is kept" : undefined}
                              error={fieldErrors.location}
                            >
                              <select
                                value={locationId}
                                onChange={(e) => chooseLocation(e.target.value)}
                                disabled={!locations.length}
                                className={`${inputClass} disabled:bg-slate-50 disabled:text-slate-400 ${withError(fieldErrors.location)}`}
                              >
                                {locations.length ? (
                                  locations.map((l) => (
                                    <option key={l.id} value={l.id}>
                                      {l.name}
                                    </option>
                                  ))
                                ) : (
                                  <option value="">No locations yet</option>
                                )}
                              </select>
                            </Field>
                            {!locations.length && !fieldErrors.location && (
                              <span className="mt-1 block text-[12.5px] text-slate-500">
                                Add one under{" "}
                                <Link
                                  to="/admin/online-store/inventory"
                                  className="font-medium text-charcoal-navy underline"
                                >
                                  Inventory
                                </Link>
                              </span>
                            )}
                          </div>
                          <Field
                            label="Available quantity"
                            help={
                              canSetStock
                                ? "Units that can be sold now"
                                : "Your role can see stock but not change it"
                            }
                            error={fieldErrors.quantity}
                          >
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={quantity}
                              onChange={(e) => setQuantity(e.target.value)}
                              disabled={!canSetStock}
                              placeholder="0"
                              className={`${inputClass} disabled:bg-slate-50 disabled:text-slate-400 ${withError(fieldErrors.quantity)}`}
                            />
                          </Field>
                        </>
                      )}
                    </div>

                    {canSeeStock && editing && (
                      <div className="mt-5 border-t border-slate-200 pt-4">
                        {!Object.keys(levels).length ? (
                          <p className="text-[14px] leading-5 text-slate-600">
                            <span className="mr-2 rounded-full bg-slate-100 px-2.5 py-0.5 text-[12.5px] font-semibold text-slate-700">
                              Not tracked
                            </span>
                            This variant has no stock records yet, so it never blocks a sale. Enter
                            an available quantity and save to start tracking it.
                          </p>
                        ) : !levels[locationId] ? (
                          <p className="text-[14px] leading-5 text-slate-600">
                            No stock is kept at this location yet.
                          </p>
                        ) : (
                          <>
                            <div className="mb-3 flex items-center gap-2">
                              <span className="text-[13px] font-semibold text-charcoal-navy">
                                Stock at {levels[locationId].location_name}
                              </span>
                              {(() => {
                                const a = levels[locationId].available;
                                const [label, cls] =
                                  a < 0
                                    ? ["Oversold", "bg-red-100 text-red-800"]
                                    : a === 0
                                      ? ["Out of stock", "bg-red-50 text-red-700"]
                                      : ["In stock", "bg-emerald-100 text-emerald-800"];
                                return (
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-[12.5px] font-semibold ${cls}`}
                                  >
                                    {label}
                                  </span>
                                );
                              })()}
                            </div>
                            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                              {[
                                ["On hand", "on_hand", "All physical units here"],
                                ["Available", "available", "Can be sold now"],
                                ["Committed", "committed", "Reserved for unfulfilled orders"],
                                ["Unavailable", "unavailable", "Held back or damaged"],
                                ["Incoming", "incoming", "Expected, not received yet"],
                              ].map(([label, key, help]) => (
                                <div
                                  key={key}
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2"
                                  title={help}
                                >
                                  <dt className="text-[12px] font-medium text-slate-500">
                                    {label}
                                  </dt>
                                  <dd className="text-lg font-bold text-charcoal-navy">
                                    {levels[locationId][key] ?? "Unavailable"}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                            <p className="mt-2 text-[12.5px] text-slate-500">
                              On hand = Available + Committed + Unavailable. Incoming isn't counted
                              until it's received. Reorder threshold and target stock: not available
                              yet.
                            </p>
                          </>
                        )}
                      </div>
                    )}
                  </Card>

                  {/* EXTRA DETAILS */}
                  <Card
                    title="Additional details"
                    hint="Optional notes about this product. Fill in only what applies; empty fields are left out."
                  >
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {withLabels(fieldLabels).map((f) => (
                        <Field key={f.key} label={f.label} error={fieldErrors[f.key]}>
                          <textarea
                            value={extra[f.key]}
                            onChange={(e) =>
                              setExtra((prev) => ({ ...prev, [f.key]: e.target.value }))
                            }
                            rows={2}
                            className={`${inputClass} h-auto resize-y py-2.5 leading-relaxed ${withError(fieldErrors[f.key])}`}
                          />
                        </Field>
                      ))}
                    </div>
                  </Card>

                  {/* 9 GOOGLE PREVIEW */}
                  <Card
                    title="Search engine listing"
                    hint="An illustrative preview only. Search engines decide how the product actually appears."
                    action={
                      <button
                        type="button"
                        onClick={() => setEditingSeo((v) => !v)}
                        className="h-8 rounded-full border border-charcoal-navy/20 bg-white px-3.5 text-[12.5px] font-semibold text-charcoal-navy hover:bg-orange-600/90 hover:text-white"
                      >
                        {editingSeo ? "Done" : "Edit"}
                      </button>
                    }
                  >
                    <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                      <p className="text-[14px] leading-5 font-semibold uppercase tracking-wide text-slate-800">
                        {storeBrand}
                      </p>
                      <p className="break-all text-[12.5px] text-slate-600">
                        {storeDomain} › products › {currentHandle}
                      </p>
                      <p className="mt-0.5 truncate text-lg text-[#B08D57]">{shownSeoTitle}</p>
                      <p className="line-clamp-2 text-[14px] leading-5 text-slate-600">
                        {shownSeoDescription}
                      </p>
                      {price !== "" && !isNaN(Number(price)) && (
                        <p className="mt-1 text-[12.5px] text-slate-500">
                          {formatStorePrice(price, storeCurrency)}
                        </p>
                      )}
                    </div>

                    {(editingSeo ||
                      fieldErrors.seo_title ||
                      fieldErrors.seo_description ||
                      fieldErrors.handle) && (
                      <div className="mt-4 space-y-4">
                        <Field
                          label="SEO title"
                          help={`${seoTitle.length} of 70 characters`}
                          error={fieldErrors.seo_title}
                        >
                          <input
                            value={seoTitle}
                            maxLength={70}
                            onChange={(e) => setSeoTitle(e.target.value)}
                            placeholder={name}
                            className={`${inputClass} ${withError(fieldErrors.seo_title)}`}
                          />
                        </Field>
                        <Field
                          label="SEO description"
                          help={`${seoDescription.length} of 160 characters`}
                          error={fieldErrors.seo_description}
                        >
                          <textarea
                            value={seoDescription}
                            maxLength={160}
                            rows={3}
                            onChange={(e) => setSeoDescription(e.target.value)}
                            className={`${inputClass} h-auto resize-none py-2.5 ${withError(fieldErrors.seo_description)}`}
                          />
                        </Field>
                        <Field
                          label="URL handle"
                          help={`${storeDomain}/products/${currentHandle}`}
                          error={fieldErrors.handle}
                        >
                          <div
                            className={`flex h-11 items-center rounded-lg border border-slate-200 bg-slate-50 px-3.5 transition focus-within:border-slate-500 focus-within:ring-2 focus-within:ring-slate-900/10 ${withError(fieldErrors.handle)}`}
                          >
                            <span className="select-none text-[14px] leading-5 text-slate-500">
                              products/
                            </span>
                            <input
                              value={handle}
                              onChange={(e) => setHandle(cleanHandle(e.target.value))}
                              placeholder={slugify(name)}
                              className="w-full bg-transparent text-[14px] leading-5 text-slate-900 outline-none"
                            />
                          </div>
                        </Field>
                      </div>
                    )}
                  </Card>
                </div>

                <aside className="min-w-0 space-y-5">
                  {sidebar}
                  <Card
                    title="Page layout"
                    hint="Choose which product page template your store uses for this product."
                  >
                    <div className="grid grid-cols-1 gap-4">
                      <Field label="Product page template" error={fieldErrors.theme_template}>
                        <TemplateDropdown
                          value={pageLayout}
                          onChange={setPageLayout}
                          options={PAGE_LAYOUTS}
                          hasError={!!fieldErrors.theme_template}
                        />
                      </Field>
                    </div>
                  </Card>
                  {editing && (
                    <>
                      <Card title="Activity">
                        <dl className="space-y-1 text-[12.5px] text-slate-600">
                          <div className="flex justify-between gap-3">
                            <dt>Created</dt>
                            <dd>{formatDate(dates.createdAt)}</dd>
                          </div>
                          <div className="flex justify-between gap-3">
                            <dt>Last updated</dt>
                            <dd>{formatDate(dates.updatedAt)}</dd>
                          </div>
                        </dl>
                        <p className="mt-3 text-[12.5px] text-slate-500">
                          A detailed history of who changed what is not available on this page yet.
                        </p>
                      </Card>
                    </>
                  )}
                </aside>
              </div>
            </fieldset>
          </div>
        </main>
      </div>
    </div>
  );
}
