import React, { useEffect, useState } from 'react';
import { FiCheckCircle, FiRepeat } from 'react-icons/fi';
import {
  getWhatsAppLink,
  getCourierTrackingUrl,
  isDeliveryExceptionOrder,
  getRepeatLabel,
  getAvailableSizes,
  getSizePrice,
  getSizeStock,
  isSizeOutOfStock
} from '../../utils/helpers';
import { supabase } from '../../utils/supabase';

const isVariantAvailable = (product, size) => {
  if (!product) return false;
  const price = getSizePrice(product, size);
  const stock = getSizeStock(product, size);
  const isOutOfStock = isSizeOutOfStock(product, size);
  return price > 0 && !product.is_out_of_stock && product.in_stock !== false && !isOutOfStock && (stock == null || Number(stock) > 0);
};

const _oldIsVariantAvailable = (product, size) => {
  const is6ml = size === '6ml';
  const price = Number(is6ml ? product.price6mloffer : product.price3mloffer) || 0;
  const stock = is6ml ? product.stock_6ml : product.stock_3ml;
  const isOutOfStock = is6ml ? product.is_out_of_stock_6ml : product.is_out_of_stock_3ml;
  const inStock = is6ml ? product.in_stock_6ml : product.in_stock_3ml;
  return price > 0 && !product.is_out_of_stock && product.in_stock !== false && !isOutOfStock && inStock !== false && (stock == null || Number(stock) > 0);
};

export default function OrderDetailsModal({
  selectedOrder,
  setSelectedOrder,
  orderRepeatMap,
  products = [],
  fetchProducts,
  getOrderDeliveryDate,
  handleUpdateDeliveryDate,
  markMessageAsSent,
  sentMessages,
  handleUpdateDeliveryCharge,
  handleDownloadLabel,
  handleDownloadManifest,
  handleSyncShiprocketOrder,
  generatingLabel,
  generatingManifest,
  syncingShipment,
  requestOrderStatusUpdate,
  fetchOrders,
  setShiprocketOrderId,
  setCourierRates,
  setSelectedCourier,
  setRateError,
  setShipmentError,
  setShiprocketWeight,
  setShiprocketLength,
  setShiprocketWidth,
  setShiprocketHeight,
  setShowShiprocketModal,
  pendingStatusUpdate,
  setPendingStatusUpdate,
  confirmOrderStatusUpdate,
  // ZipyPost props
  setShowZipyPostModal,
  setZipypostOrderId,
  setZipypostCourierRates,
  setSelectedZipyCourier,
  setZipyRateError,
  setZipyShipmentError,
  setZipypostWeight,
  setZipypostLength,
  setZipypostWidth,
  setZipypostHeight,
  handleDownloadZipyLabel,
  handleSyncZipyOrder,
  generatingZipyLabel,
  syncingZipyShipment
}) {
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressDraft, setAddressDraft] = useState({ address: '', city: '', state: '', pincode: '' });
  const [savingAddress, setSavingAddress] = useState(false);
  const [isEditingPhone, setIsEditingPhone] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState('');
  const [savingPhone, setSavingPhone] = useState(false);
  const [productToAdd, setProductToAdd] = useState('');
  const [sizeToAdd, setSizeToAdd] = useState('3ml');
  const [quantityToAdd, setQuantityToAdd] = useState(1);
  const [addingProduct, setAddingProduct] = useState(false);
  const [deletingOrder, setDeletingOrder] = useState(false);

  useEffect(() => {
    setIsEditingAddress(false);
    setIsEditingPhone(false);
  }, [selectedOrder?.id]);

  if (!selectedOrder) return null;

  const savePhone = async () => {
    const rawPhone = phoneDraft.trim();
    const digitCount = rawPhone.replace(/\D/g, '').length;
    if (!rawPhone || digitCount < 10) {
      alert('Please enter a phone number with at least 10 digits.');
      return;
    }
    setSavingPhone(true);
    const { error } = await supabase.from('orders').update({ phone: rawPhone }).eq('id', selectedOrder.id);
    setSavingPhone(false);
    if (error) {
      alert('Failed to update phone number: ' + error.message);
      return;
    }
    setSelectedOrder(prev => ({ ...prev, phone: rawPhone }));
    await fetchOrders();
    setIsEditingPhone(false);
  };

  const isCodOrder = /cod|cash on delivery/i.test(String(selectedOrder.payment_method || ''));
  const canAddProducts = isCodOrder
    && !selectedOrder.is_paid
    && ['Placed', 'Processing'].includes(selectedOrder.status)
    && !selectedOrder.shiprocket_awb
    && !selectedOrder.shiprocket_order_id
    && !selectedOrder.shiprocket_shipment_id
    && !selectedOrder.shipment_details?.zipypost_awb;
  const addableProducts = products.filter(product => getAvailableSizes(product).some(sz => isVariantAvailable(product, sz)));
  const selectedProduct = addableProducts.find(product => String(product.id) === String(productToAdd));
  const selectedSizeStock = selectedProduct ? getSizeStock(selectedProduct, sizeToAdd) : null;
  const selectedVariantAvailable = isVariantAvailable(selectedProduct, sizeToAdd);
  const courierStatusForDisplay = String(
    selectedOrder.shipment_details?.zipypost_status
    || selectedOrder.shipment_details?.shiprocket_status
    || selectedOrder.shiprocket_status
    || ''
  ).trim();
  const isDeliveryException = isDeliveryExceptionOrder(selectedOrder);
  const isRtoOrderStatus = String(selectedOrder.status || '').toLowerCase() === 'rto';
  const displayOrderStatus = isDeliveryException
    ? `${isRtoOrderStatus ? 'RTO ' : ''}${courierStatusForDisplay || 'Exception'}`
    : isRtoOrderStatus && courierStatusForDisplay
      ? courierStatusForDisplay
      : selectedOrder.status;
  const isRtoDisplayStatus = /\brto\b|return to origin|returned to origin|return in transit|return initiated/i.test(String(displayOrderStatus || ''));

  const saveShippingAddress = async () => {
    if (!addressDraft.address.trim() || !addressDraft.city.trim() || !addressDraft.state.trim() || !addressDraft.pincode.trim()) {
      alert('Please complete all address fields.');
      return;
    }
    setSavingAddress(true);
    const updatedAddress = {
      address: addressDraft.address.trim(),
      city: addressDraft.city.trim(),
      state: addressDraft.state.trim(),
      pincode: addressDraft.pincode.trim()
    };
    const { error } = await supabase.from('orders').update(updatedAddress).eq('id', selectedOrder.id);
    setSavingAddress(false);
    if (error) {
      alert('Failed to update address: ' + error.message);
      return;
    }
    setSelectedOrder(prev => ({ ...prev, ...updatedAddress }));
    await fetchOrders();
    setIsEditingAddress(false);
    alert('Shipping address updated. If a courier shipment already exists, update its address separately with the courier.');
  };

  const handleDeleteOrder = async () => {
    if (!window.confirm(`Permanently delete order ${selectedOrder.id}? This cannot be undone.`)) return;

    setDeletingOrder(true);
    const { error } = await supabase.from('orders').delete().eq('id', selectedOrder.id);
    setDeletingOrder(false);

    if (error) {
      alert('Failed to delete order: ' + error.message);
      return;
    }

    setSelectedOrder(null);
    await fetchOrders();
  };

  const handleAddProduct = async () => {
    if (!canAddProducts) {
      alert('Products can only be added to unpaid COD orders before shipment.');
      return;
    }
    if (!selectedProduct) {
      alert('Please select an available product.');
      return;
    }
    const quantity = Math.floor(Number(quantityToAdd));
    if (!Number.isFinite(quantity) || quantity < 1) {
      alert('Enter a valid quantity.');
      return;
    }
    if (selectedSizeStock != null && quantity > Number(selectedSizeStock)) {
      alert(`Only ${selectedSizeStock} piece(s) are available for ${sizeToAdd}.`);
      return;
    }

    const price = Number(getSizePrice(selectedProduct, sizeToAdd)) || 0;
    const productItem = {
      cartItemId: `admin-${selectedProduct.id}-${sizeToAdd}-${Date.now()}`,
      product: { id: selectedProduct.id, name: selectedProduct.name, image: selectedProduct.image || '' },
      quantity,
      selectedSize: sizeToAdd,
      price
    };
    const currentItems = Array.isArray(selectedOrder.items) ? selectedOrder.items : [];
    const updatedItems = [...currentItems, productItem];
    const subtotal = updatedItems.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.quantity) || 1), 0);
    const codFee = isCodOrder ? 30 : 0;
    const updatedOrder = { items: updatedItems, total_amount: Math.round(subtotal + 40 + codFee) };

    if (!confirm(`Add ${quantity} × ${selectedProduct.name} (${sizeToAdd}) and update COD total to Rs. ${updatedOrder.total_amount}?`)) return;
    setAddingProduct(true);
    const { error } = await supabase.from('orders').update(updatedOrder).eq('id', selectedOrder.id);
    setAddingProduct(false);
    if (error) {
      alert('Could not add product: ' + error.message);
      return;
    }
    setSelectedOrder(prev => ({ ...prev, ...updatedOrder }));
    await fetchOrders();
    await fetchProducts?.();
    setProductToAdd('');
    setQuantityToAdd(1);
    alert('Product added and COD total updated.');
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs font-sans">
        <div className="relative bg-white rounded-lg max-w-4xl w-full shadow-2xl overflow-hidden border border-stone-200 animate-fadeIn">
          
          {/* Header */}
          <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between bg-stone-50">
            <div>
              <span className="text-[9px] uppercase font-bold text-stone-400 tracking-widest block">Order Details</span>
              <h3 className="text-sm font-bold text-stone-900 font-mono">{selectedOrder.id}</h3>
            </div>
            <button
              onClick={() => setSelectedOrder(null)}
              className="p-1.5 text-stone-400 hover:text-stone-600 transition-colors cursor-pointer text-lg font-bold"
            >
              &times;
            </button>
          </div>

          {/* Content */}
          <div className="p-6 space-y-6 max-h-[70vh] overflow-y-auto">

            {/* Status & Date */}
            <div className="grid grid-cols-2 gap-4 border-b border-stone-100 pb-4">
              <div>
                <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Order Status</span>
                <span className={`inline-block px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full mt-1 ${
                  isRtoDisplayStatus
                    ? 'bg-orange-100 text-orange-800'
                    : isDeliveryException
                      ? 'bg-amber-100 text-amber-800'
                    : selectedOrder.status === 'Delivered'
                    ? 'bg-green-100 text-green-800'
                    : selectedOrder.status === 'Shipped'
                      ? 'bg-blue-100 text-blue-800'
                      : selectedOrder.status === 'Cancelled'
                        ? 'bg-red-100 text-red-800'
                        : 'bg-yellow-100 text-yellow-800'
                }`}>
                  {displayOrderStatus}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Date & Time</span>
                <span className="text-xs font-semibold text-stone-800 block mt-1">
                  {new Date(selectedOrder.created_at).toLocaleString("en-US", {
                    year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
                  })}
                </span>
              </div>
            </div>

            {selectedOrder.status === 'Delivered' && !isDeliveryException && (
              <div className="bg-green-50/80 p-3 rounded border border-green-200/80 flex items-center justify-between text-xs">
                <div>
                  <span className="text-[9px] uppercase font-bold text-green-800 tracking-wider flex items-center gap-1">
                    <FiCheckCircle className="text-green-600" size={12} />
                    Delivery Date & Time
                  </span>
                  <span className="font-bold text-green-900 block mt-0.5">
                    {getOrderDeliveryDate(selectedOrder)?.toLocaleString("en-US", {
                      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit'
                    }) || 'Delivery date unavailable'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const defaultDate = getOrderDeliveryDate(selectedOrder)?.toISOString().split('T')[0] || '';
                    const inputDate = prompt("Set/Change Delivery Date (YYYY-MM-DD):", defaultDate);
                    if (inputDate) {
                      handleUpdateDeliveryDate(selectedOrder.id, inputDate);
                      alert("Delivery date updated successfully!");
                    }
                  }}
                  className="px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider bg-white border border-green-300 text-green-800 rounded hover:bg-green-100 transition-colors cursor-pointer"
                >
                  Edit Delivery Date
                </button>
              </div>
            )}

            {/* Customer & Shipping Section */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">Customer & Shipping Information</h3>
              <div className="bg-stone-50 p-4 rounded border border-stone-200 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block mb-0.5">Name</span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-stone-900 block">{selectedOrder.customer_name}</span>
                    {orderRepeatMap?.get(String(selectedOrder.id))?.isRepeat && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-purple-100 text-purple-800 border border-purple-200">
                        <FiRepeat size={10} />
                        {getRepeatLabel(orderRepeatMap.get(String(selectedOrder.id)).orderIndex)}
                      </span>
                    )}
                  </div>
                  {orderRepeatMap?.get(String(selectedOrder.id))?.totalOrders > 1 && (
                    <span className="text-[10px] text-purple-700 font-semibold block mt-1">
                      ✨ Total {orderRepeatMap.get(String(selectedOrder.id)).totalOrders} orders placed by this customer.
                    </span>
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider">Phone Number</span>
                    {!isEditingPhone && (
                      <button
                        type="button"
                        onClick={() => {
                          setPhoneDraft(selectedOrder.phone || '');
                          setIsEditingPhone(true);
                        }}
                        className="text-[9px] uppercase font-bold text-blue-700 hover:underline cursor-pointer"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                  {isEditingPhone && (
                    <div className="flex items-center gap-1.5 mt-1 mb-1.5 flex-wrap">
                      <input
                        type="tel"
                        aria-label="Phone Number"
                        value={phoneDraft}
                        onChange={(e) => setPhoneDraft(e.target.value)}
                        placeholder="Minimum 10 digits"
                        className="w-full max-w-[190px] bg-white border border-stone-300 rounded px-2 py-1 text-xs font-mono text-stone-900 focus:outline-none focus:ring-1 focus:ring-[#8c6239]"
                      />
                      <button
                        type="button"
                        disabled={savingPhone}
                        onClick={savePhone}
                        className="px-2.5 py-1 rounded bg-[#8c6239] text-white text-[10px] font-bold uppercase cursor-pointer disabled:opacity-50"
                      >
                        {savingPhone ? 'Saving…' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsEditingPhone(false)}
                        className="px-2 py-1 rounded border border-stone-300 text-stone-600 text-[10px] font-bold uppercase cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <a href={`tel:${selectedOrder.phone}`} className="font-semibold text-[#8c6239] hover:underline">{selectedOrder.phone}</a>
                    <a 
                      href={getWhatsAppLink(selectedOrder)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => markMessageAsSent(selectedOrder.id, selectedOrder.status)}
                      className="inline-flex items-center justify-center bg-green-500 hover:bg-green-600 text-white rounded p-1 transition-colors"
                      title="Message on WhatsApp"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="currentColor" viewBox="0 0 16 16">
                        <path d="M13.601 2.326A7.854 7.854 0 0 0 7.994 0C3.627 0 .068 3.558.064 7.926c0 1.399.366 2.76 1.057 3.965L0 16l4.204-1.102a7.933 7.933 0 0 0 3.79.965h.004c4.368 0 7.926-3.558 7.93-7.93A7.898 7.898 0 0 0 13.6 2.326zM7.994 14.521a6.573 6.573 0 0 1-3.356-.92l-.24-.144-2.494.654.666-2.433-.156-.251a6.56 6.56 0 0 1-1.007-3.505c0-3.626 2.957-6.584 6.591-6.584a6.56 6.56 0 0 1 4.66 1.931 6.557 6.557 0 0 1 1.928 4.66c-.004 3.639-2.961 6.592-6.592 6.592zm3.615-4.934c-.197-.099-1.17-.578-1.353-.646-.182-.065-.315-.099-.445.099-.133.197-.513.646-.627.775-.114.133-.232.148-.43.05-.197-.1-.836-.308-1.592-.985-.59-.525-.985-1.175-1.103-1.372-.114-.198-.011-.304.088-.403.087-.088.197-.232.296-.346.1-.114.133-.198.198-.33.065-.134.034-.248-.015-.347-.05-.099-.445-1.076-.612-1.47-.16-.389-.323-.335-.445-.34-.114-.007-.247-.007-.38-.007a.729.729 0 0 0-.529.247c-.182.198-.691.677-.691 1.654 0 .977.71 1.916.81 2.049.098.133 1.394 2.132 3.383 2.992.47.205.84.326 1.129.418.475.152.904.129 1.246.08.38-.058 1.171-.48 1.338-.943.164-.464.164-.86.114-.943-.049-.084-.182-.133-.38-.232z"/>
                      </svg>
                    </a>
                    
                    {sentMessages[selectedOrder.id]?.[selectedOrder.status === 'Placed' ? 'Processing' : selectedOrder.status] ? (
                      <span className="text-[9px] bg-green-50 border border-green-200 text-green-700 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider flex items-center gap-0.5">
                        ✓ {selectedOrder.status === 'Processing' || selectedOrder.status === 'Placed' ? 'Placed' : selectedOrder.status} MSG Sent
                      </span>
                    ) : (
                      <span className="text-[9px] bg-stone-100 border border-stone-200 text-stone-500 px-1.5 py-0.5 rounded font-medium uppercase tracking-wider">
                        Pending MSG
                      </span>
                    )}
                  </div>
                </div>
                <div className="md:col-span-2">
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider">Shipping Address</span>
                    {!isEditingAddress && <button
                      type="button"
                      onClick={() => {
                        setAddressDraft({
                          address: selectedOrder.address || '',
                          city: selectedOrder.city || '',
                          state: selectedOrder.state || '',
                          pincode: selectedOrder.pincode || ''
                        });
                        setIsEditingAddress(true);
                      }}
                      className="text-[9px] uppercase font-bold text-blue-700 hover:underline cursor-pointer mr-auto ml-3"
                    >
                      Edit Address
                    </button>}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(`${selectedOrder.customer_name}\n${selectedOrder.phone}\n${selectedOrder.address}\n${selectedOrder.city}, ${selectedOrder.state} - ${selectedOrder.pincode}`);
                        alert("Shipping details copied to clipboard!");
                      }}
                      className="text-[9px] uppercase font-bold text-[#8c6239] hover:underline cursor-pointer"
                    >
                      Copy Address Details
                    </button>
                  </div>
                  {isEditingAddress ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-white border border-stone-200 p-3 rounded">
                      <textarea aria-label="Street address" rows={2} value={addressDraft.address} onChange={event => setAddressDraft(prev => ({ ...prev, address: event.target.value }))} placeholder="Full address" className="sm:col-span-2 w-full border border-stone-200 rounded p-2" />
                      <input aria-label="City" value={addressDraft.city} onChange={event => setAddressDraft(prev => ({ ...prev, city: event.target.value }))} placeholder="City" className="w-full border border-stone-200 rounded p-2" />
                      <input aria-label="State" value={addressDraft.state} onChange={event => setAddressDraft(prev => ({ ...prev, state: event.target.value }))} placeholder="State" className="w-full border border-stone-200 rounded p-2" />
                      <input aria-label="Pincode" value={addressDraft.pincode} onChange={event => setAddressDraft(prev => ({ ...prev, pincode: event.target.value }))} placeholder="Pincode" className="w-full border border-stone-200 rounded p-2" />
                      <div className="sm:col-span-2 flex justify-end gap-2">
                        <button type="button" onClick={() => setIsEditingAddress(false)} className="px-3 py-1.5 rounded border border-stone-300">Cancel</button>
                        <button type="button" disabled={savingAddress} onClick={saveShippingAddress} className="px-3 py-1.5 rounded bg-[#8c6239] text-white disabled:opacity-50">{savingAddress ? 'Saving…' : 'Save Address'}</button>
                      </div>
                    </div>
                  ) : (
                    <span className="text-stone-850 font-light block leading-relaxed bg-white border border-stone-150 p-2.5 rounded">
                      {selectedOrder.address}<br />
                      {selectedOrder.city}, {selectedOrder.state} - {selectedOrder.pincode}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Ordered Products Gallery List */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">Ordered Attars</h3>
              <div className="divide-y divide-stone-100 border border-stone-200 rounded overflow-hidden">
                {selectedOrder.items && selectedOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center gap-4 p-3 bg-white hover:bg-stone-50/50 text-xs">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <img
                        src={item.product?.image || "/images/placeholder.jpg"}
                        alt=""
                        className="w-8 h-10 object-cover rounded border border-stone-200 bg-stone-50 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <span className="font-semibold text-stone-900 block truncate">{item.product?.name || "Attar Scent"}</span>
                        <span className="text-[10px] text-stone-400 block mt-0.5">Size: {item.selectedSize || "3ml"} &bull; Price: Rs. {item.price}</span>
                      </div>
                    </div>
                    <div className="text-right pl-2 shrink-0">
                      <span className="text-stone-500 block">Qty: {item.quantity}</span>
                      <span className="font-bold text-stone-900 block mt-0.5">Rs. {item.price * item.quantity}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Add an item to eligible COD orders */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">Add Product to Order</h3>
                {!canAddProducts && <span className="text-[10px] text-amber-700">Only available on unpaid COD orders before shipment</span>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 bg-stone-50 p-3 rounded border border-stone-200">
                <select value={productToAdd} onChange={event => {
                  const product = addableProducts.find(option => String(option.id) === event.target.value);
                  setProductToAdd(event.target.value);
                  if (product) {
                    const sizes = getAvailableSizes(product);
                    const firstAvail = sizes.find(sz => isVariantAvailable(product, sz)) || sizes[0] || '3ml';
                    setSizeToAdd(firstAvail);
                  }
                }} disabled={!canAddProducts || addingProduct} className="sm:col-span-2 border border-stone-200 rounded px-2 py-2 text-xs bg-white">
                  <option value="">Select available product</option>
                  {addableProducts.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}
                </select>
                <select value={sizeToAdd} onChange={event => setSizeToAdd(event.target.value)} disabled={!selectedProduct || addingProduct} className="border border-stone-200 rounded px-2 py-2 text-xs bg-white">
                  {selectedProduct ? getAvailableSizes(selectedProduct).map(sz => (
                    <option key={sz} value={sz} disabled={!isVariantAvailable(selectedProduct, sz)}>
                      {sz} — Rs. {getSizePrice(selectedProduct, sz)}
                    </option>
                  )) : (
                    <option value="">No sizes</option>
                  )}

                </select>
                <input type="number" min="1" max={selectedSizeStock == null ? undefined : selectedSizeStock} value={quantityToAdd} onChange={event => setQuantityToAdd(event.target.value)} disabled={!selectedProduct || addingProduct} className="border border-stone-200 rounded px-2 py-2 text-xs" aria-label="Quantity to add" />
                <div className="sm:col-span-4 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-stone-500">Delivery remains Rs. 40; COD fee Rs. 30. Stock is checked when saving.</span>
                  <button type="button" disabled={!canAddProducts || !selectedProduct || !selectedVariantAvailable || addingProduct} onClick={handleAddProduct} className="shrink-0 px-3 py-2 rounded bg-[#8c6239] text-white text-[10px] font-bold uppercase disabled:opacity-50">{addingProduct ? 'Adding…' : 'Add Product'}</button>
                </div>
              </div>
            </div>

            {/* Pricing Breakdown & Payments */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
              <div className="space-y-2 text-xs">
                <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Payment Information</span>
                <div className="bg-stone-50 p-3 rounded border border-stone-200 font-light space-y-2 text-stone-750">
                  <div className="flex justify-between items-center">
                    <span>Method:</span>
                    <span className="font-bold text-stone-900">{selectedOrder.payment_method}</span>
                  </div>
                  {String(selectedOrder.payment_method || '').toLowerCase().includes('cod') && selectedOrder.status === 'Delivered' && !isDeliveryException && (
                    <div className="pt-2 border-t border-stone-200 flex flex-col gap-1.5">
                      {Boolean(selectedOrder.is_paid) || Boolean(selectedOrder.shipment_details?.cod_remitted) ? (
                        <div className="flex items-center justify-between bg-green-50 border border-green-200 p-2 rounded">
                          <div>
                            <span className="text-[10px] font-bold uppercase text-green-800 block">✓ Bank Payout Received</span>
                            {selectedOrder.shipment_details?.remittance_utr && (
                              <span className="text-[9px] font-mono text-green-700 block">UTR: {selectedOrder.shipment_details.remittance_utr}</span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!confirm("Mark COD payout back as Pending Payout?")) return;
                              const updatedDetails = {
                                ...(selectedOrder.shipment_details || {}),
                                cod_remitted: false
                              };
                              const { error } = await supabase
                                .from('orders')
                                .update({ shipment_details: updatedDetails })
                                .eq('id', selectedOrder.id);
                              if (error) {
                                alert("Failed: " + error.message);
                              } else {
                                alert("Updated to Pending Payout.");
                                await fetchOrders();
                                setSelectedOrder(prev => ({ ...prev, shipment_details: updatedDetails }));
                              }
                            }}
                            className="text-[9px] font-bold text-stone-500 hover:text-stone-800 underline cursor-pointer"
                          >
                            Undo
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={async () => {
                            const utr = prompt("Enter Bank UTR / Reference No. (Optional):", "Bank Remitted");
                            if (utr === null) return;
                            const updatedDetails = {
                              ...(selectedOrder.shipment_details || {}),
                              cod_remitted: true,
                              cod_remitted_at: new Date().toISOString(),
                              remittance_utr: utr || 'Bank Remitted'
                            };
                            const { error } = await supabase
                              .from('orders')
                              .update({ shipment_details: updatedDetails })
                              .eq('id', selectedOrder.id);
                            if (error) {
                              alert("Failed to update status: " + error.message);
                            } else {
                              alert("COD payout marked as Received in Bank!");
                              await fetchOrders();
                              setSelectedOrder(prev => ({ ...prev, shipment_details: updatedDetails }));
                            }
                          }}
                          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold uppercase tracking-wider py-1.5 px-3 rounded transition-colors cursor-pointer text-center"
                        >
                          🏦 Mark COD Amount Received in Bank
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Billing Total</span>
                <div className="bg-stone-50 p-3 rounded border border-stone-200 space-y-1.5 text-stone-750">
                  {(() => {
                    const items = selectedOrder.items || [];
                    const itemsSubtotal = items.reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 1)), 0);
                    const isCod = isCodOrder;
                    const codFee = isCod ? 30 : 0;
                    const deliveryCharge = 40;
                    const actualSubtotal = itemsSubtotal > 0 ? itemsSubtotal : (selectedOrder.total_amount - deliveryCharge - codFee);

                    return (
                      <>
                        <div className="flex justify-between">
                          <span>Subtotal:</span>
                          <span className="font-semibold text-stone-900">Rs. {actualSubtotal}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Delivery Charges:</span>
                          <span className="font-semibold text-stone-900">Rs. {deliveryCharge}</span>
                        </div>
                        {isCod && (
                          <div className="flex justify-between">
                            <span>COD Fee:</span>
                            <span className="font-semibold text-stone-900">Rs. {codFee}</span>
                          </div>
                        )}
                        <div className="flex justify-between border-t border-stone-200 pt-1.5 font-bold text-stone-900">
                          <span>Order Total:</span>
                          <span className="text-[#8c6239]">Rs. {selectedOrder.total_amount}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>

            {/* Shiprocket Tracking Card */}
            {selectedOrder.shiprocket_awb && selectedOrder.shipment_details?.carrier !== 'zipypost' && (
              <div className="bg-purple-50 p-4 rounded border border-purple-200 text-xs space-y-2 mt-4">
                <div className="flex justify-between items-center border-b border-purple-100 pb-2">
                  <span className="text-[10px] uppercase font-bold text-purple-750 tracking-wider">Shiprocket Tracking Details</span>
                  <span className="text-[9px] uppercase font-bold bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full">{selectedOrder.shiprocket_status || 'Shipped'}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Courier Partner</span>
                    <span className="font-semibold text-stone-900 block">{selectedOrder.shiprocket_courier_name}</span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">AWB (Tracking Number)</span>
                    <span className="font-semibold text-stone-900 font-mono block">{selectedOrder.shiprocket_awb}</span>
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Shipment Charge</span>
                      <button
                        type="button"
                        onClick={() => handleUpdateDeliveryCharge(selectedOrder.id, selectedOrder.shiprocket_charge)}
                        className="text-[9px] font-bold uppercase text-purple-700 hover:underline cursor-pointer"
                      >
                        [Edit Charge]
                      </button>
                    </div>
                    <span className="font-semibold text-stone-900 block">
                      Rs. {selectedOrder.shiprocket_charge && Number(selectedOrder.shiprocket_charge) > 0 
                        ? selectedOrder.shiprocket_charge 
                        : (selectedOrder.shipment_details?.assign_awb_response?.response?.data?.freight_charges || 0)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Track Online</span>
                    <a 
                      href={`https://shiprocket.co/tracking/${selectedOrder.shiprocket_awb}`} 
                      target="_blank" 
                      rel="noreferrer" 
                      className="text-purple-600 font-bold hover:underline block"
                    >
                      View Live Tracking &rarr;
                    </a>
                  </div>
                </div>
                <div className="flex gap-2 pt-2 border-t border-purple-100 mt-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleDownloadLabel(selectedOrder)}
                    disabled={generatingLabel}
                    className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all flex items-center gap-1.5"
                  >
                    {generatingLabel ? (
                      <><span className="animate-spin inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full"></span> Generating…</>
                    ) : (
                      <>📄 Download Label</>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadManifest(selectedOrder)}
                    disabled={generatingManifest}
                    className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all flex items-center gap-1.5"
                  >
                    {generatingManifest ? (
                      <><span className="animate-spin inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full"></span> Generating…</>
                    ) : (
                      <>📋 Download Manifest</>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSyncShiprocketOrder(selectedOrder)}
                    disabled={syncingShipment}
                    className="bg-amber-600 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all flex items-center gap-1.5 ml-auto"
                  >
                    {syncingShipment ? (
                      <><span className="animate-spin inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full"></span> Syncing…</>
                    ) : (
                      <>🔄 Sync from Shiprocket</>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* ZipyPost Tracking Card */}
            {(selectedOrder.shipment_details?.carrier === 'zipypost' || selectedOrder.shipment_details?.zipypost_awb) && (() => {
              const zipyAwb = selectedOrder.shipment_details?.zipypost_awb || selectedOrder.shiprocket_awb;
              const zipyCourier = selectedOrder.shipment_details?.zipypost_courier_name || selectedOrder.shiprocket_courier_name || 'ZipyPost Partner';
              const zipyStatus = selectedOrder.shipment_details?.zipypost_status || selectedOrder.status || 'Shipped';
              const zipyCharge = selectedOrder.shipment_details?.zipypost_charge || selectedOrder.shiprocket_charge || 0;

              return (
                <div className="bg-sky-50 p-4 rounded border border-sky-200 text-xs space-y-2 mt-4 animate-fadeIn">
                  <div className="flex justify-between items-center border-b border-sky-100 pb-2">
                    <span className="text-[10px] uppercase font-bold text-sky-800 tracking-wider flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-sky-600 inline-block"></span>
                      ZipyPost Tracking Details
                    </span>
                    <span className="text-[9px] uppercase font-bold bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full">
                      {zipyStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Courier Partner</span>
                      <span className="font-semibold text-stone-900 block">{zipyCourier}</span>
                    </div>
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">AWB (Tracking Number)</span>
                        <button
                          type="button"
                          onClick={async () => {
                            const newAwb = prompt("Update ZipyPost AWB Number:", zipyAwb || '');
                            if (!newAwb || !newAwb.trim()) return;
                            const updatedDetails = {
                              ...(selectedOrder.shipment_details || {}),
                              zipypost_awb: newAwb.trim()
                            };
                            const { error } = await supabase.from('orders').update({ shipment_details: updatedDetails }).eq('id', selectedOrder.id);
                            if (error) alert("Error: " + error.message);
                            else {
                              alert("AWB updated successfully!");
                              await fetchOrders();
                              setSelectedOrder(prev => ({ ...prev, shipment_details: updatedDetails }));
                            }
                          }}
                          className="text-[9px] font-bold uppercase text-sky-700 hover:underline cursor-pointer"
                        >
                          [Edit AWB]
                        </button>
                      </div>
                      <span className="font-semibold text-stone-900 font-mono block">{zipyAwb}</span>
                    </div>
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Shipment Charge</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateDeliveryCharge(selectedOrder.id, zipyCharge)}
                          className="text-[9px] font-bold uppercase text-sky-700 hover:underline cursor-pointer"
                        >
                          [Edit Charge]
                        </button>
                      </div>
                      <span className="font-semibold text-stone-900 block">
                        Rs. {zipyCharge}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-stone-400 tracking-wider block">Track Online</span>
                      <div className="flex items-center gap-2 flex-wrap mt-0.5">
                        <a 
                          href={getCourierTrackingUrl(zipyCourier, zipyAwb)} 
                          target="_blank" 
                          rel="noreferrer" 
                          className="text-sky-700 font-bold hover:underline inline-flex items-center gap-1"
                        >
                          Track on {zipyCourier || 'Courier'} &rarr;
                        </a>
                        <span className="text-stone-300">|</span>
                        <a 
                          href="https://track.zipypost.com" 
                          target="_blank" 
                          rel="noreferrer" 
                          className="text-stone-500 hover:text-stone-800 text-[10px] underline"
                          title="Open ZipyPost Tracking Portal"
                        >
                          ZipyPost Portal
                        </a>
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2 pt-2 border-t border-sky-100 mt-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleDownloadZipyLabel(selectedOrder)}
                      disabled={generatingZipyLabel}
                      className="bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all flex items-center gap-1.5"
                    >
                      {generatingZipyLabel ? (
                        <><span className="animate-spin inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full"></span> Fetching Label…</>
                      ) : (
                        <>📄 Download Label</>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSyncZipyOrder(selectedOrder)}
                      disabled={syncingZipyShipment}
                      className="bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all flex items-center gap-1.5 ml-auto"
                    >
                      {syncingZipyShipment ? (
                        <><span className="animate-spin inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full"></span> Syncing…</>
                      ) : (
                        <>🔄 Sync from ZipyPost</>
                      )}
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Sync Pending Shiprocket Order Banner */}
            {!selectedOrder.shiprocket_awb && (selectedOrder.shiprocket_order_id || selectedOrder.shiprocket_shipment_id) && (
              <div className="bg-amber-50 p-4 rounded border border-amber-300 text-xs space-y-2 mt-4">
                <div className="flex justify-between items-center border-b border-amber-200 pb-2">
                  <span className="text-[10px] uppercase font-bold text-amber-800 tracking-wider">Shiprocket Order Created (AWB Pending / Manual Ship)</span>
                  <span className="text-[9px] uppercase font-bold bg-amber-200 text-amber-900 px-2 py-0.5 rounded-full">Action Needed</span>
                </div>
                <p className="text-stone-700 text-[11px] leading-relaxed">
                  This order was registered on Shiprocket (Order ID: <span className="font-mono font-bold text-amber-900">{selectedOrder.shiprocket_order_id || selectedOrder.shiprocket_shipment_id}</span>). If you shipped it or assigned courier manually in the Shiprocket dashboard, click below to sync AWB and enable Label download.
                </p>
                <div className="flex gap-2 pt-2 flex-wrap items-center">
                  <button
                    type="button"
                    onClick={() => handleSyncShiprocketOrder(selectedOrder)}
                    disabled={syncingShipment}
                    className="bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all flex items-center gap-1.5"
                  >
                    {syncingShipment ? (
                      <><span className="animate-spin inline-block w-3 h-3 border-2 border-white border-t-transparent rounded-full"></span> Syncing with Shiprocket…</>
                    ) : (
                      <>🔄 Sync AWB & Details from Shiprocket</>
                    )}
                  </button>
                  {selectedOrder.shiprocket_shipment_id && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleDownloadLabel(selectedOrder)}
                        disabled={generatingLabel}
                        className="bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all flex items-center gap-1.5"
                      >
                        {generatingLabel ? "Generating…" : "📄 Download Label"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadManifest(selectedOrder)}
                        disabled={generatingManifest}
                        className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all flex items-center gap-1.5"
                      >
                        {generatingManifest ? "Generating…" : "📋 Download Manifest"}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

          </div>

          {/* Footer Actions */}
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-stone-200 bg-stone-50 flex flex-col-reverse sm:flex-row justify-between items-stretch sm:items-start gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {selectedOrder.status !== 'Shipped' && selectedOrder.status !== 'Delivered' && selectedOrder.status !== 'Cancelled' && !selectedOrder.shiprocket_awb && !selectedOrder.shipment_details?.zipypost_awb && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShiprocketOrderId(selectedOrder.id);
                      setCourierRates([]);
                      setSelectedCourier(null);
                      setRateError('');
                      setShipmentError('');
                      setShiprocketWeight('0.5');
                      setShiprocketLength('10');
                      setShiprocketWidth('10');
                      setShiprocketHeight('10');
                      setShowShiprocketModal(true);
                    }}
                    className="bg-purple-600 hover:bg-purple-700 text-white px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all whitespace-nowrap inline-flex items-center justify-center"
                  >
                    Ship with Shiprocket
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setZipypostOrderId(selectedOrder.id);
                      setZipypostCourierRates([]);
                      setSelectedZipyCourier(null);
                      setZipyRateError('');
                      setZipyShipmentError('');
                      setZipypostWeight('0.5');
                      setZipypostLength('10');
                      setZipypostWidth('10');
                      setZipypostHeight('5');
                      setShowZipyPostModal(true);
                    }}
                    className="bg-sky-600 hover:bg-sky-700 text-white px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                  >
                   Ship with ZipyPost
                  </button>
                </>
                
              )}
              {selectedOrder.status !== 'Cancelled' && (
                <button
                  type="button"
                  onClick={async () => {
                    const currentAwb = selectedOrder.shipment_details?.zipypost_awb || selectedOrder.shiprocket_awb || '';
                    const inputAwb = prompt("Enter ZipyPost / Courier AWB Tracking Number:", currentAwb);
                    if (!inputAwb || !inputAwb.trim()) return;

                    const currentCourier = selectedOrder.shipment_details?.zipypost_courier_name || 'Amazon';
                    const inputCourier = prompt("Enter Courier Name (e.g. Amazon, Delhivery, Ekart, Shadowfax):", currentCourier);

                    const updatedDetails = {
                      ...(selectedOrder.shipment_details || {}),
                      carrier: 'zipypost',
                      zipypost_awb: inputAwb.trim(),
                      zipypost_courier_name: (inputCourier || 'Amazon').trim(),
                      zipypost_status: selectedOrder.shipment_details?.zipypost_status || 'Shipped',
                      shipped_at: selectedOrder.shipment_details?.shipped_at || new Date().toISOString()
                    };

                    const { error } = await supabase
                      .from('orders')
                      .update({
                        status: selectedOrder.status === 'Processing' ? 'Shipped' : selectedOrder.status,
                        shipment_details: updatedDetails,
                        shiprocket_courier_name: `ZipyPost (${(inputCourier || 'Amazon').trim()})`
                      })
                      .eq('id', selectedOrder.id);

                    if (error) {
                      alert("Failed to update AWB: " + error.message);
                    } else {
                      alert("AWB linked successfully! Customer can now track this order.");
                      await fetchOrders();
                      setSelectedOrder(prev => ({
                        ...prev,
                        status: selectedOrder.status === 'Processing' ? 'Shipped' : selectedOrder.status,
                        shipment_details: updatedDetails,
                        shiprocket_courier_name: `ZipyPost (${(inputCourier || 'Amazon').trim()})`
                      }));
                    }
                  }}
                  className="bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all whitespace-nowrap inline-flex items-center justify-center gap-1.5"
                  title="Manually link a ZipyPost or courier AWB tracking number to this order"
                >
                   {selectedOrder.shipment_details?.zipypost_awb ? 'Edit AWB' : 'Attach ZipyPost AWB'}
                </button>
              )}
              {selectedOrder.status !== 'Shipped' && selectedOrder.status !== 'Delivered' && selectedOrder.status !== 'Cancelled' && (
                <button
                  onClick={() => requestOrderStatusUpdate(selectedOrder, 'Shipped')}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all whitespace-nowrap inline-flex items-center justify-center"
                >
                  Mark Shipped
                </button>
              )}
              {selectedOrder.status !== 'Delivered' && selectedOrder.status !== 'Cancelled' && !isDeliveryException && (
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm(`Deliver order ${selectedOrder.id} yourself (₹0 Delivery Cost)?`)) return;
                    const updatedDetails = {
                      ...(selectedOrder.shipment_details || {}),
                      custom_delivery_date: new Date().toISOString(),
                      delivered_date: new Date().toISOString()
                    };
                    const { error } = await supabase
                      .from('orders')
                      .update({
                        status: 'Delivered',
                        shiprocket_charge: 0,
                        shiprocket_courier_name: 'Hand Delivered (Direct / Local)',
                        shipment_details: updatedDetails
                      })
                      .eq('id', selectedOrder.id);
                    if (error) {
                      alert("Failed to update order: " + error.message);
                    } else {
                      alert("Order marked as Hand-Delivered (₹0 Delivery Cost)!");
                      await fetchOrders();
                      setSelectedOrder(prev => ({
                        ...prev,
                        status: 'Delivered',
                        shiprocket_charge: 0,
                        shiprocket_courier_name: 'Hand Delivered (Direct / Local)',
                        shipment_details: updatedDetails
                      }));
                    }
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all whitespace-nowrap inline-flex items-center justify-center"
                >
                  Self / Hand Deliver (₹0 Freight)
                </button>
              )}
              {selectedOrder.status !== 'Delivered' && selectedOrder.status !== 'Cancelled' && !isDeliveryException && (
                <button
                  onClick={() => requestOrderStatusUpdate(selectedOrder, 'Delivered')}
                  className="bg-green-600 hover:bg-green-700 text-white px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all whitespace-nowrap inline-flex items-center justify-center"
                >
                  Mark Delivered
                </button>
              )}
              {selectedOrder.status !== 'Delivered' && selectedOrder.status !== 'Cancelled' && (
                <button
                  onClick={() => requestOrderStatusUpdate(selectedOrder, 'Cancelled')}
                  className="bg-red-600 hover:bg-red-700 text-white px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all whitespace-nowrap inline-flex items-center justify-center"
                >
                  Cancel Order
                </button>
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDeleteOrder}
                disabled={deletingOrder}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all whitespace-nowrap shrink-0 inline-flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {deletingOrder ? 'Deleting...' : 'Delete Order'}
              </button>
              <button
                onClick={() => setSelectedOrder(null)}
                disabled={deletingOrder}
                className="px-4 py-2 bg-stone-950 hover:bg-stone-800 text-white text-[10px] font-bold uppercase tracking-wider rounded cursor-pointer transition-all whitespace-nowrap shrink-0 inline-flex items-center justify-center disabled:opacity-50"
              >
                Close
              </button>
            </div>
          </div>

        </div>
      </div>

      {pendingStatusUpdate && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-md border border-stone-200 bg-white shadow-2xl overflow-hidden">
            <div className="border-b border-stone-200 px-5 py-4">
              <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#8c6239]">Confirm Status Update</span>
              <h3 className="mt-1 text-base font-bold text-stone-900">
                Mark order as {pendingStatusUpdate.newStatus}?
              </h3>
            </div>

            <div className="space-y-3 px-5 py-4 text-xs text-stone-600">
              <p>
                This will update order <span className="font-bold text-stone-900">{pendingStatusUpdate.order.id}</span>
                {pendingStatusUpdate.order.customer_name ? (
                  <> for <span className="font-bold text-stone-900">{pendingStatusUpdate.order.customer_name}</span></>
                ) : null}.
              </p>
              <p className="rounded border border-amber-100 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
                Please confirm only after the order has actually reached this stage.
              </p>
            </div>

            <div className="flex justify-end gap-2 border-t border-stone-200 bg-stone-50 px-5 py-4">
              <button
                type="button"
                onClick={() => setPendingStatusUpdate(null)}
                className="rounded border border-stone-200 bg-white px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmOrderStatusUpdate}
                className={`rounded px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-white cursor-pointer ${
                  pendingStatusUpdate.newStatus === 'Delivered'
                    ? 'bg-green-600 hover:bg-green-700'
                    : pendingStatusUpdate.newStatus === 'Cancelled'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                Confirm {pendingStatusUpdate.newStatus}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
