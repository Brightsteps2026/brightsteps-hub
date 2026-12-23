// Uniform items, prices and sizes (Myri, 23 Dec 2026). Prices are the ones on bischoolci.org.
// The database sets the price and total itself: change supabase/uniform-sales.sql at the same time.
// No imports: the receipt email (supabase/functions/notify-uniform-receipt) uses a copy of this file.
export const ITEMS = {
  polo: { en: "School polo shirt", fr: "Polo de l'école", price: 10000 },
  jersey: { en: "PE sports jersey", fr: "Maillot de sport (EPS)", price: 12000 }
};
export const POLO_COLORS = {
  white: { en: "white", fr: "blanc" },
  maroon: { en: "maroon", fr: "bordeaux" },
  navy: { en: "navy blue", fr: "bleu marine" },
  mustard: { en: "mustard yellow", fr: "jaune moutarde" }
};
export const SIZES = [["4", "4"], ["6", "6"], ["8", "8"], ["10", "10"], ["12", "12"], ["14", "14"], ["16", "16"], ["S", "Small adult"], ["M", "Medium adult"]];
export const METHODS = ["Cash", "Wave", "Orange Money", "Cheque", "Bank transfer", "Direct deposit"];

const SIZE_BOTH = { S: "Small adult / Adulte S", M: "Medium adult / Adulte M" };
const METHOD_FR = { Cash: "Espèces", Cheque: "Chèque", "Bank transfer": "Virement bancaire", "Direct deposit": "Versement bancaire" };

export const uniformReceiptNo = (n) => `BIS-U-${String(n ?? 0).padStart(4, "0")}`;
export const lineTotal = (i) => (ITEMS[i.item]?.price || 0) * (Number(i.qty) || 0);
export const saleTotal = (items) => items.reduce((n, i) => n + lineTotal(i), 0);
export const lineReady = (i) => !!ITEMS[i.item] && (i.item !== "polo" || !!POLO_COLORS[i.color]) && SIZES.some(([v]) => v === i.size) && Number.isInteger(Number(i.qty)) && Number(i.qty) >= 1 && Number(i.qty) <= 99;

// What the shared receipt design (receiptHtml.js) needs, from one uniform_sales row.
export function uniformReceipt(sale, student) {
  return {
    title: "Uniform receipt", titleFr: "Reçu d'uniforme",
    no: uniformReceiptNo(sale.receipt_no), date: sale.paid_on, cancelled: !!sale.cancelled_at,
    from: sale.payer_name || "", student: student?.full_name || "", grade: student?.grade || "",
    method: METHOD_FR[sale.method] ? `${sale.method} / ${METHOD_FR[sale.method]}` : sale.method,
    items: (sale.items || []).map((i) => {
      const it = ITEMS[i.item] || { en: i.item, fr: i.item }, c = POLO_COLORS[i.color];
      return { en: it.en + (c ? `, ${c.en}` : ""), fr: it.fr + (c ? `, ${c.fr}` : ""), size: SIZE_BOTH[i.size] || i.size, qty: i.qty, amount: i.qty * i.price };
    }),
    total: sale.total
  };
}
