import React, { useState, useEffect } from 'react';
import axiosInstance from '../config/axiosConfig';
import { X, Loader } from 'lucide-react';
import { Invoice } from '../types';

interface InvoiceEditModalProps {
  invoice: Invoice;
  onClose: () => void;
  onSave: (updated: Invoice) => void;
}

const InvoiceEditModal: React.FC<InvoiceEditModalProps> = ({ invoice, onClose, onSave }) => {
  const [form, setForm] = useState({
    customerName: invoice.customerName || '',
    customerEmail: invoice.customerEmail || '',
    customerPhone: invoice.customerPhone || '',
    receiverCompany: invoice.receiverCompany || '',
    receiverAddress: invoice.receiverAddress || '',
    orderRef: invoice.orderRef || '',
    payment: invoice.payment || 'cash',
    items: invoice.items.map(item => ({ ...item })),
  });
  const [globalDiscountPercent, setGlobalDiscountPercent] = useState(() => {
    const value = Number(invoice.totalDiscountPercentage ?? 0);
    return Number.isFinite(value) && value > 0 ? String(value) : '';
  });
  const [globalDiscount, setGlobalDiscount] = useState(() => {
    const totalDiscount = Number(invoice.totalDiscount ?? 0);
    const itemDiscounts = invoice.items.reduce((sum, item) => sum + Number(item.discount ?? 0), 0);
    const initialPercent = Number(invoice.totalDiscountPercentage ?? 0);
    return initialPercent > 0 ? Math.max(totalDiscount - itemDiscounts, 0) : 0;
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setForm({
      customerName: invoice.customerName || '',
      customerEmail: invoice.customerEmail || '',
      customerPhone: invoice.customerPhone || '',
      receiverCompany: invoice.receiverCompany || '',
      receiverAddress: invoice.receiverAddress || '',
      orderRef: invoice.orderRef || '',
      payment: invoice.payment || 'cash',
      items: invoice.items.map(item => ({ ...item })),
    });
    const value = Number(invoice.totalDiscountPercentage ?? 0);
    const itemDiscounts = invoice.items.reduce((sum, item) => sum + Number(item.discount ?? 0), 0);
    const fixedDiscount = value > 0 ? Math.max(Number(invoice.totalDiscount ?? 0) - itemDiscounts, 0) : 0;
    setGlobalDiscountPercent(Number.isFinite(value) && value > 0 ? String(value) : '');
    setGlobalDiscount(fixedDiscount);
  }, [invoice]);

  const formatPercentage = (value: number | string | undefined) => {
    const num = Number(value ?? 0);
    if (!Number.isFinite(num)) return '0';
    return num.toFixed(2).replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
  };

  const recalcItem = (item: any) => {
    const quantity = Number(item.quantity) || 0;
    const mrp = Number(item.mrp) || 0;
    const storedPercent = Number(item.discountPercentage ?? 0);
    const storedDiscount = Number(item.discount ?? 0);

    if (storedPercent <= 0 && storedDiscount > 0 && mrp > 0) {
      const remainingTotal = Math.max(mrp * quantity - storedDiscount, 0);
      const netUnitPrice = quantity > 0 ? remainingTotal / quantity : mrp;
      const total = remainingTotal;

      return {
        ...item,
        quantity,
        discountPercentage: 0,
        discount: storedDiscount,
        unitPrice: netUnitPrice,
        total,
      };
    }

    const discountPercentage = storedPercent;
    const discountPerUnit = mrp * (discountPercentage / 100);
    const netUnitPrice = mrp - discountPerUnit;
    const discountAmount = discountPerUnit * quantity;
    const total = netUnitPrice * quantity;

    return {
      ...item,
      quantity,
      discountPercentage,
      discount: discountAmount,
      unitPrice: netUnitPrice,
      total,
    };
  };

  const handleItemQtyChange = (idx: number, value: string) => {
    setForm(prev => {
      const items = prev.items.map((item, i) =>
        i === idx ? recalcItem({ ...item, quantity: Number(value) || 0 }) : item
      );
      return { ...prev, items };
    });
  };

  const handleFieldChange = (field: string, value: string) => {
    setForm(prev => ({ ...prev, [field]: value }));
  };

  const subtotal = form.items.reduce((sum, item) => sum + (Number(item.mrp) * Number(item.quantity)), 0);
  const itemDiscounts = form.items.reduce((sum, item) => sum + Number(item.discount), 0);
  const overallDiscount = globalDiscount;
  const total = subtotal - itemDiscounts - overallDiscount;
  const showWholeDiscount = globalDiscount > 0 || (globalDiscountPercent !== '' && Number(globalDiscountPercent) > 0);

  const handleSave = async () => {
    setIsSubmitting(true);
    try {
      const normalizedItems = form.items.map(item => recalcItem(item));
      const refreshedSubtotal = normalizedItems.reduce((sum, item) => sum + (Number(item.mrp) * Number(item.quantity)), 0);
      const refreshedItemDiscounts = normalizedItems.reduce((sum, item) => sum + Number(item.discount), 0);
      const refreshedOverallDiscount = globalDiscountPercent === '' || globalDiscountPercent === '0' ? 0 : globalDiscount;
      const refreshedTotal = refreshedSubtotal - refreshedItemDiscounts - refreshedOverallDiscount;

      const itemsWithPrevQty = normalizedItems.map(item => {
        const original = invoice.items.find(orig => orig.productId === item.productId);
        return {
          ...item,
          previousQuantity: original ? original.quantity : undefined
        };
      });

      const updated: Invoice = {
        ...invoice,
        customerName: form.customerName,
        customerEmail: form.customerEmail,
        customerPhone: form.customerPhone,
        receiverCompany: form.receiverCompany,
        receiverAddress: form.receiverAddress,
        orderRef: form.orderRef,
        payment: form.payment,
        items: itemsWithPrevQty,
        subtotal: refreshedSubtotal,
        totalDiscount: refreshedItemDiscounts + refreshedOverallDiscount,
        totalDiscountPercentage: globalDiscountPercent === '' ? 0 : Number(globalDiscountPercent),
        total: refreshedTotal,
      };

      await axiosInstance.put(`/invoices/${invoice.id}`, updated);
      onSave(updated);
    } catch (err) {
      alert('Failed to update invoice.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b border-gray-200 bg-gray-50 rounded-t-xl">
          <h2 className="text-2xl font-bold text-gray-900">Edit Invoice</h2>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors duration-200">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Customer Name</label>
              <input className="w-full border rounded px-2 py-1" value={form.customerName} onChange={e => handleFieldChange('customerName', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Email Address</label>
              <input className="w-full border rounded px-2 py-1" value={form.customerEmail} onChange={e => handleFieldChange('customerEmail', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone Number</label>
              <input className="w-full border rounded px-2 py-1" value={form.customerPhone} onChange={e => handleFieldChange('customerPhone', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Receiver Company</label>
              <input className="w-full border rounded px-2 py-1" value={form.receiverCompany} onChange={e => handleFieldChange('receiverCompany', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Receiver Address</label>
              <input className="w-full border rounded px-2 py-1" value={form.receiverAddress} onChange={e => handleFieldChange('receiverAddress', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Order Ref</label>
              <input className="w-full border rounded px-2 py-1" value={form.orderRef} onChange={e => handleFieldChange('orderRef', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Payment</label>
              <select className="w-full border rounded px-2 py-1" value={form.payment} onChange={e => handleFieldChange('payment', e.target.value)}>
                <option value="cash">Cash</option>
                <option value="credit">Credit</option>
              </select>
            </div>
          </div>

          <div className="bg-gray-50 p-4 rounded-lg mt-4">
            <div className="mb-3">
              <div className="text-lg font-semibold text-gray-900">Order Summary</div>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="font-medium">Subtotal:</span>
                <span>Rs.{subtotal.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-medium">Item Discounts:</span>
                <span className="text-red-600">Rs.{itemDiscounts.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="font-medium">Discount (%):</span>
                <span className="text-gray-700">{globalDiscountPercent && Number(globalDiscountPercent) > 0 ? formatPercentage(globalDiscountPercent) : '0'}</span>
              </div>
              {showWholeDiscount && (
                <div className="flex justify-between text-sm">
                  <span className="font-medium">Total Discount:</span>
                  <span className="text-red-600">Rs.{overallDiscount.toFixed(2)}{globalDiscountPercent && Number(globalDiscountPercent) > 0 ? ` (${formatPercentage(globalDiscountPercent)}%)` : ''}</span>
                </div>
              )}
              <div className="border-t pt-3 mt-2">
                <div className="flex justify-between text-xl font-bold">
                  <span>Total Amount:</span>
                  <span className="text-emerald-600">Rs.{total.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-gray-900 mb-2 border-b border-gray-200 pb-1">Items</h3>
            <table className="w-full border-collapse border border-gray-300 text-xs">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border px-1 py-2">Code</th>
                  <th className="border px-1 py-2">Name</th>
                  <th className="border px-1 py-2">Qty</th>
                  <th className="border px-1 py-2">MRP</th>
                  <th className="border px-1 py-2">Rate</th>
                  <th className="border px-1 py-2">Discount %</th>
                  <th className="border px-1 py-2">Discount</th>
                  <th className="border px-1 py-2">Total</th>
                </tr>
              </thead>
              <tbody>
                {form.items.map((item, idx) => {
                  const recalculated = recalcItem(item);
                  return (
                    <tr key={idx}>
                      <td className="border px-1 py-2">{item.productCode}</td>
                      <td className="border px-1 py-2">{item.productName}</td>
                      <td className="border px-1 py-2">
                        <input
                          type="number"
                          className="w-16 border rounded px-1 py-0.5"
                          value={item.quantity}
                          min={0}
                          onChange={e => handleItemQtyChange(idx, e.target.value)}
                        />
                      </td>
                      <td className="border px-1 py-2">{item.mrp}</td>
                      <td className="border px-1 py-2">{Number(recalculated.unitPrice ?? item.mrp).toFixed(2)}</td>
                      <td className="border px-1 py-2">{formatPercentage(recalculated.discountPercentage)}</td>
                      <td className="border px-1 py-2">{Number(recalculated.discount).toFixed(2)}</td>
                      <td className="border px-1 py-2">{Number(recalculated.total).toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex justify-end gap-2 p-4 border-t bg-gray-50 rounded-b-xl">
          <button onClick={onClose} disabled={isSubmitting} className="px-4 py-2 rounded bg-gray-200 text-gray-700 font-semibold hover:bg-gray-300 disabled:bg-gray-100 disabled:cursor-not-allowed">Cancel</button>
          <button onClick={handleSave} disabled={isSubmitting} className="px-4 py-2 rounded bg-blue-600 text-white font-semibold hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center justify-center space-x-2">
            {isSubmitting ? (
              <>
                <Loader className="h-4 w-4 animate-spin" />
                <span>Saving...</span>
              </>
            ) : (
              <span>Save</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default InvoiceEditModal;
