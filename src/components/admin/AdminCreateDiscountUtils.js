export const TYPE_CONFIG = {
  "amount-off-products": {
    id: "amount-off-products",
    title: "Amount off products",
    shortTitle: "Product discount",
    backendType: "percentage",
  },
  "buy-x-get-y": {
    id: "buy-x-get-y",
    title: "Buy X get Y",
    shortTitle: "Buy X get Y",
    backendType: "percentage",
  },
  "amount-off-order": {
    id: "amount-off-order",
    title: "Amount off order",
    shortTitle: "Order discount",
    backendType: "percentage",
  },
  "free-shipping": {
    id: "free-shipping",
    title: "Free shipping",
    shortTitle: "Free shipping",
    backendType: "fixed_amount",
  },
};

export const inputClass =
  "w-full h-11 rounded-lg border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-orange-600 focus:bg-white focus:ring-4 focus:ring-ink/[0.07]";
export const numberInputClass = `${inputClass} no-spin-input`;

export const cardClass = "rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm";

export function generateDiscountCode(prefix = "") {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let random = "";
  for (let i = 0; i < 7; i++) {
    random += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return prefix ? `${prefix.toUpperCase()}-${random}` : random;
}
