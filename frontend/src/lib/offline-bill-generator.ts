/**
 * Offline Bill & Invoice Generator.
 * Generates client-side tax invoices when POS/staff device is disconnected.
 */

export interface OfflineOrderItem {
  dish_id: string;
  name: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export interface OfflineInvoice {
  offline_invoice_number: string;
  table_number: string;
  created_at: string;
  payment_method: "CASH" | "UPI_PENDING";
  items: OfflineOrderItem[];
  subtotal: number;
  cgst: number;
  sgst: number;
  service_charge: number;
  grand_total: number;
  is_offline_draft: true;
}

export class OfflineBillGenerator {
  static generateOfflineInvoice(
    items: OfflineOrderItem[],
    tableNumber: string = "Takeaway",
    paymentMethod: "CASH" | "UPI_PENDING" = "CASH",
    serviceChargePct: number = 0
  ): OfflineInvoice {
    const subtotal = items.reduce((acc, item) => acc + (item.subtotal || item.quantity * item.unit_price), 0);
    const cgst = parseFloat((subtotal * 0.025).toFixed(2));
    const sgst = parseFloat((subtotal * 0.025).toFixed(2));
    const serviceCharge = parseFloat((subtotal * (serviceChargePct / 100)).toFixed(2));
    const grandTotal = Math.round(subtotal + cgst + sgst + serviceCharge);

    // Format: OFF-20260907-XXXX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const invoiceNumber = `OFF-${dateStr}-${randSuffix}`;

    return {
      offline_invoice_number: invoiceNumber,
      table_number: tableNumber,
      created_at: new Date().toISOString(),
      payment_method: paymentMethod,
      items,
      subtotal,
      cgst,
      sgst,
      service_charge: serviceCharge,
      grand_total: grandTotal,
      is_offline_draft: true,
    };
  }
}
