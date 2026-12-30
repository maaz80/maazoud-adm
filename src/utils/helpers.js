export const ADMIN_EMAIL = 'maazforlap@gmail.com';

export const getOrderTrackingStatusText = (order) => {
  const parts = [order?.status, order?.zipypost_status, order?.shiprocket_status];
  const visit = (value, depth = 0) => {
    if (value == null || depth > 7) return;
    if (typeof value === 'string' || typeof value === 'number') {
      parts.push(String(value));
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(item => visit(item, depth + 1));
      return;
    }
    if (typeof value === 'object') {
      Object.entries(value).forEach(([key, item]) => {
        if (/status|tracking|remark|description|activity|scan|event|rto|delivery|message/i.test(key)) {
          visit(item, depth + 1);
        }
      });
    }
  };
  visit(order?.shipment_details);
  return parts.filter(Boolean).join(' ').toLowerCase().replace(/[_-]+/g, ' ');
};

export const getCurrentCourierStatusText = (order) => {
  const details = order?.shipment_details || {};
  const zipyTracking = details.zipypost_tracking_info || {};
  const statuses = [
    details.zipypost_status,
    details.zipypost_tracking_status,
    zipyTracking.current_status,
    zipyTracking.status,
    zipyTracking.tracking_status,
    details.shiprocket_status,
    order?.shiprocket_status,
    details.current_status,
    details.tracking_status,
    order?.status
  ];
  return statuses
    .filter(value => typeof value === 'string' || typeof value === 'number')
    .join(' ')
    .toLowerCase()
    .replace(/[_-]+/g, ' ');
};

export const isRtoOrder = (order) => {
  const statusText = getOrderTrackingStatusText(order);
  return /\brto\b|return to origin|returned to origin|return in transit|return initiated|return notified|return delivered/.test(statusText);
};

export const isDeliveryExceptionOrder = (order) => {
  const currentStatus = getCurrentCourierStatusText(order);
  return /\b(exception|delivery attempt|attempted|undelivered|not delivered|failed delivery|ndr)\b/.test(currentStatus);
};

export const isRtoOfdOrder = (order) => {
  const statusText = getCurrentCourierStatusText(order);
  const zipyStatus = String(order?.shipment_details?.zipypost_status || '').toLowerCase();
  const trackingStatus = String(order?.shipment_details?.zipypost_tracking_info?.status || order?.shipment_details?.zipypost_tracking_info?.current_status || '').toLowerCase();
  return /\brto\s*[-_]?\s*ofd\b|\bdispatched for rto\b|\brto out for delivery\b|\bout for return\b/.test(statusText)
    || /\brto\s*[-_]?\s*ofd\b|\bdispatched for rto\b/.test(zipyStatus)
    || /\brto\s*[-_]?\s*ofd\b|\bdispatched for rto\b/.test(trackingStatus)
    || (/\brto\b/.test(statusText) && /\b(?:out for delivery|ofd)\b/.test(statusText));
};

export const isOfdOrder = (order) => {
  if (!order) return false;
  const status = String(order.status || '').toLowerCase().trim();
  if (status === 'cancelled' || status === 'canceled') return false;
  if (status === 'delivered') return false;
  if (isRtoOrder(order) || getOrderStatus(order) === 'RTO') return false;
  if (isDeliveryExceptionOrder(order)) return false;

  const ofdRegex = /\b(?:out\s*for\s*delivery|ofd|dispatched\s*for\s*delivery)\b/i;
  if (ofdRegex.test(status)) return true;

  const currentCourierStatus = getCurrentCourierStatusText(order);
  if (ofdRegex.test(currentCourierStatus)) return true;

  const details = order.shipment_details || {};
  const zipyTracking = details.zipypost_tracking_info || {};
  const trackingText = `${details.zipypost_status || ''} ${details.sub_status || ''} ${details.status || ''} ${details.shiprocket_status || ''} ${order.shiprocket_status || ''} ${zipyTracking.status || ''} ${zipyTracking.current_status || ''} ${zipyTracking.tracking_status || ''} ${zipyTracking.sub_status || ''}`.toLowerCase();
  if (ofdRegex.test(trackingText)) return true;

  const scans = zipyTracking.scans || zipyTracking.activities || zipyTracking.events || details.last_webhook_payload?.scans;
  if (Array.isArray(scans) && scans.length > 0) {
    const latestScan = scans[0] || scans[scans.length - 1];
    const scanText = `${latestScan?.status || ''} ${latestScan?.activity || ''} ${latestScan?.status_description || ''} ${latestScan?.remark || ''}`.toLowerCase();
    if (ofdRegex.test(scanText)) return true;
  }

  if (Array.isArray(order.items)) {
    for (const item of order.items) {
      const itemStatus = String(item.status || item.delivery_status || '').toLowerCase();
      if (ofdRegex.test(itemStatus)) return true;
    }
  }

  return false;
};

export const getRtoStage = (order) => {
  const statusText = getCurrentCourierStatusText(order);
  if (isRtoOfdOrder(order)) return 'ofd';
  if (/\b(?:rto|return|returned)\b.*\bdelivered\b|\bdelivered\b.*\b(?:rto|return|returned)\b/.test(statusText)) return 'delivered';
  if (/\b(?:rto|return|returned)\b.*\bin transit\b|\bin transit\b.*\b(?:rto|return|returned)\b/.test(statusText)) return 'in_transit';
  if (/\brto notified\b|\breturn notified\b/.test(statusText)) return 'in_transit';

  const trackingStatusText = getOrderTrackingStatusText(order);
  if (/\b(?:rto|return|returned)\b.*\bdelivered\b|\bdelivered\b.*\b(?:rto|return|returned)\b/.test(trackingStatusText)) return 'delivered';
  if (/\b(?:rto|return|returned)\b.*\bin transit\b|\bin transit\b.*\b(?:rto|return|returned)\b/.test(trackingStatusText)) return 'in_transit';

  return 'other';
};

export const getOrderStatus = (order) => {
  const status = String(order?.status || '').toLowerCase();
  if (status === 'cancelled' || status === 'canceled') return 'Cancelled';
  if (isDeliveryExceptionOrder(order)) return 'Exception';
  const currentCourierStatus = getCurrentCourierStatusText(order);
  if (/\brto\b|return to origin|returned to origin|return in transit|return initiated|return notified|return delivered/.test(currentCourierStatus)) return 'RTO';
  if (/\bout for delivery\b/.test(currentCourierStatus)) return 'Shipped';
  if (status === 'delivered') return 'Delivered';
  if (status === 'shipped') return 'Shipped';
  return 'Processing';
};

export const getOrderDeliveryDate = (order) => {
  const shipmentDetails = order?.shipment_details;
  const tracking = shipmentDetails?.zipypost_tracking_info || {};
  const getValidDate = (values) => {
    for (const value of values) {
      if (!value) continue;
      const date = new Date(value);
      if (!Number.isNaN(date.getTime())) return date;
    }
    return null;
  };
  const getDeliveredEventDate = (value, depth = 0) => {
    if (!value || depth > 7) return null;
    if (Array.isArray(value)) {
      for (let index = value.length - 1; index >= 0; index--) {
        const found = getDeliveredEventDate(value[index], depth + 1);
        if (found) return found;
      }
      return null;
    }
    if (typeof value !== 'object') return null;

    const eventText = [value.status, value.tracking_status, value.activity, value.description, value.scan, value.remark]
      .filter(Boolean).join(' ').toLowerCase().replace(/[_-]+/g, ' ');
    if (/\bdelivered\b/.test(eventText) && !/not delivered|undelivered|attempt|exception|ndr|out for delivery/.test(eventText)) {
      const eventDate = getValidDate([
        value.delivered_date,
        value.delivery_date,
        value.delivered_at,
        value.date,
        value.event_date,
        value.scan_date,
        value.scan_time,
        value.timestamp,
        value.created_at,
        value.updated_at
      ]);
      if (eventDate) return eventDate;
    }

    for (const [key, nested] of Object.entries(value)) {
      if (/history|events|scans|track|activity|result|data/i.test(key)) {
        const found = getDeliveredEventDate(nested, depth + 1);
        if (found) return found;
      }
    }
    return null;
  };

  const storedDeliveryDateIsConfirmed = ['courier', 'sync_observed'].includes(shipmentDetails?.delivery_date_source);
  const courierDeliveryDate = getValidDate([
    tracking.delivered_date,
    tracking.delivered_at,
    tracking.deliveredAt,
    tracking.delivery_time,
    tracking.delivery_date,
    shipmentDetails?.last_webhook_payload?.delivered_date,
    shipmentDetails?.last_webhook_payload?.delivered_at,
    ...(storedDeliveryDateIsConfirmed ? [shipmentDetails?.delivered_date] : [])
  ]);
  if (courierDeliveryDate) return courierDeliveryDate;
  const eventDeliveryDate = getDeliveredEventDate(tracking)
    || getDeliveredEventDate(shipmentDetails?.last_webhook_payload);
  if (eventDeliveryDate) return eventDeliveryDate;

  const lastSyncTime = shipmentDetails?.last_synced_at ? new Date(shipmentDetails.last_synced_at).getTime() : NaN;
  const ignoredSyncDates = Array.isArray(shipmentDetails?.ignored_sync_delivery_dates) ? shipmentDetails.ignored_sync_delivery_dates : [];
  const isSyncGeneratedDate = (value) => {
    const date = getValidDate([value]);
    if (!date) return false;
    if (ignoredSyncDates.some(ignored => {
      const ignoredDate = new Date(ignored);
      return !Number.isNaN(ignoredDate.getTime()) && Math.abs(date.getTime() - ignoredDate.getTime()) < 1000;
    })) return true;
    return Number.isFinite(lastSyncTime) && Math.abs(date.getTime() - lastSyncTime) < 60000;
  };
  const deliveryDate = getValidDate([
    shipmentDetails?.custom_delivery_date,
    ...(isSyncGeneratedDate(order?.delivery_date) ? [] : [order?.delivery_date]),
    ...(isSyncGeneratedDate(shipmentDetails?.delivered_date) ? [] : [shipmentDetails?.delivered_date]),
    tracking.delivery_date
  ]);
  if (deliveryDate) return deliveryDate;

  if (Array.isArray(shipmentDetails)) {
    for (let i = shipmentDetails.length - 1; i >= 0; i--) {
      const item = shipmentDetails[i];
      const date = getValidDate([item?.custom_delivery_date, item?.last_webhook_payload?.delivered_date, item?.delivered_date, item?.shipment_track?.[0]?.delivered_date, item?.tracking_data?.shipment_track?.[0]?.delivered_date]);
      if (date) return date;
    }
  } else if (shipmentDetails && typeof shipmentDetails === 'object') {
    const date = getValidDate([shipmentDetails.shipment_track?.[0]?.delivered_date, shipmentDetails.tracking_data?.shipment_track?.[0]?.delivered_date]);
    if (date) return date;
  }
  return null;
};

export const filterDeliveredOrdersByDate = (allDeliveredList, filterType, now = new Date()) => {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const last7DaysStart = new Date(todayStart);
  last7DaysStart.setDate(last7DaysStart.getDate() - 7);
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  return (allDeliveredList || []).filter(order => {
    if (filterType === 'all') return true;
    const deliveryDate = getOrderDeliveryDate(order);
    if (!deliveryDate) return false;
    if (filterType === 'today') return deliveryDate >= todayStart;
    if (filterType === 'yesterday') return deliveryDate >= yesterdayStart && deliveryDate < todayStart;
    if (filterType === 'last7days') return deliveryDate >= last7DaysStart;
    if (filterType === 'thisMonth') return deliveryDate >= thisMonthStart;
    return false;
  });
};

export const parseRtoDate = (value) => {
  if (!value) return null;
  const text = String(value).trim();
  const dmy = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(.*)$/);
  const date = dmy
    ? new Date(Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]), 12))
    : new Date(text);
  return Number.isFinite(date.getTime()) ? date : null;
};

export const getRtoDeliveredAt = (order) => {
  const shipment = order?.shipment_details || {};
  const savedDate = parseRtoDate(shipment.rto_delivered_at || shipment.return_delivered_at);
  if (savedDate) return savedDate;

  const tracking = shipment.zipypost_tracking_info || {};
  const scans = [
    tracking.scans,
    tracking.activities,
    tracking.events,
    shipment.last_webhook_payload?.scans
  ].filter(Array.isArray).flat();

  const matchingScans = scans.map(scan => {
    const status = `${scan.status || ''} ${scan.activity || ''} ${scan.status_description || ''} ${scan.remark || ''} ${scan.scan || scan['sr-status-label'] || ''}`
      .toLowerCase().replace(/[_-]+/g, ' ');
    if (!/\bdelivered\b/.test(status) || /not delivered|undelivered|attempt|exception|ndr|out for delivery/.test(status)) return null;
    const rawDate = scan.scan_time || scan.scan_datetime || scan.date || scan.datetime || scan.timestamp;
    const date = parseRtoDate(rawDate);
    if (!date) return null;
    const timeMatch = String(scan.time || '').match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (timeMatch && !String(rawDate).includes('T')) {
      date.setUTCHours(Number(timeMatch[1]), Number(timeMatch[2]), Number(timeMatch[3] || 0));
      date.setTime(date.getTime() - 330 * 60 * 1000);
    }
    return date;
  }).filter(Boolean).sort((a, b) => b - a);
  if (matchingScans[0]) return matchingScans[0];

  const standardDelDate = getOrderDeliveryDate(order);
  if (standardDelDate) return standardDelDate;

  const fallbackDate = parseRtoDate(shipment.custom_delivery_date || shipment.delivered_date || shipment.last_synced_at || order?.updated_at);
  return fallbackDate || null;
};

export const filterRtoDeliveredOrdersByDate = (allRtoDeliveredList, filterType, now = new Date()) => {
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterdayStart = new Date(todayStart);
  yesterdayStart.setDate(yesterdayStart.getDate() - 1);
  const last7DaysStart = new Date(todayStart);
  last7DaysStart.setDate(last7DaysStart.getDate() - 7);
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  return (allRtoDeliveredList || []).filter(order => {
    if (filterType === 'all') return true;
    const deliveryDate = getRtoDeliveredAt(order);
    if (!deliveryDate) return false;
    if (filterType === 'today') return deliveryDate >= todayStart;
    if (filterType === 'yesterday') return deliveryDate >= yesterdayStart && deliveryDate < todayStart;
    if (filterType === 'last7days') return deliveryDate >= last7DaysStart;
    if (filterType === 'thisMonth') return deliveryDate >= thisMonthStart;
    return false;
  });
};

export const COMBO_PRODUCT_MARKER = '<!-- product-type:combo -->';
export const PERFUME_PRODUCT_MARKER = '<!-- product-type:perfume -->';
const COMBO_BASE_SIZE_REGEX = /<!--\s*combo-base-size:\s*([\s\S]*?)\s*-->/i;
const viteEnv = import.meta.env || {};
export const API_BASE = viteEnv.VITE_API_BASE_URL || (viteEnv.DEV ? '' : 'https://maazoud.vercel.app');

export const getWhatsAppLink = (order) => {
  if (!order) return "#";
  const status = order.status;
  const amount = order.total_amount;
  const itemsStr = order.items?.map(i => i.product?.name || "Attar").join(", ");
  
  const orderDate = new Date(order.created_at);
  const deliveryDate = new Date(orderDate);
  deliveryDate.setDate(deliveryDate.getDate() + 10);
  const formattedDeliveryDate = deliveryDate.toLocaleDateString("en-US", { month: 'short', day: 'numeric', year: 'numeric' });

  let text = "";
  if (status === "Placed" || status === "Processing") {
    text = `Hello ${order.customer_name},\n\nCongratulations! Your order for ${itemsStr} (Rs. ${amount}) has been successfully placed. Your approximate delivery date is ${formattedDeliveryDate}.\n\nThank you for shopping with Maaz Oud!`;
  } else if (status === "Shipped") {
    text = `Hello ${order.customer_name},\n\nGreat news! Your order for ${itemsStr} (Rs. ${amount}) has been successfully shipped. Your approximate delivery date is ${formattedDeliveryDate}.\n\nThank you for shopping with Maaz Oud!`;
  } else if (status === "Delivered") {
    text = `Hello ${order.customer_name},\n\nCongratulations! Your order for ${itemsStr} (Rs. ${amount}) has been successfully delivered. We hope you enjoy the fragrance!\n\nIf you loved our attars, we would be incredibly grateful if you could take a moment to leave a review on our website. Your feedback means the world to us!\n\nThank you for shopping with Maaz Oud!`;
  } else if (status === "Cancelled") {
    text = `Hello ${order.customer_name},\n\nWe would like to inform you that your order for ${itemsStr} (Rs. ${amount}) has been cancelled.\n\nIf you have any questions or would like to re-order, feel free to contact us.\n\nThank you,\nMaaz Oud`;
  } else {
    text = `Hello ${order.customer_name},\n\nYour order for ${itemsStr} is currently marked as ${status}.`;
  }

  let phone = (order.phone || '').replace(/[^0-9]/g, '');
  if (phone.length === 10) {
    phone = '91' + phone;
  }
  
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
};

export const getLeadWhatsAppLink = (lead) => {
  if (!lead) return "#";
  const name = lead.customer_name ? lead.customer_name.trim() : "";
  const greeting = name ? `Hello ${name} brother` : "Hello brother";

  const text = `${greeting}, maine dekha aap Maaz Oud pe attar checkout kar rahe the par aapne order nahi kiya. Kya hua brother, koi issue laga kya?`;

  let phone = (lead.phone || '').replace(/[^0-9]/g, '');
  if (phone.length === 10) {
    phone = '91' + phone;
  }
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
};

export const isComboProduct = (product) => String(product?.description || '').includes(COMBO_PRODUCT_MARKER) || product?.product_type === 'combo';

export const isPerfumeProduct = (product) => {
  return String(product?.description || '').includes(PERFUME_PRODUCT_MARKER) ||
    product?.product_type === 'perfume' ||
    ((product?.price10mloffer != null || product?.price20mloffer != null || product?.price50mloffer != null) &&
      (product?.price3mloffer == null || Number(product?.price3mloffer) === 0));
};

export const getProductType = (product) => {
  if (isPerfumeProduct(product)) return 'perfume';
  if (isComboProduct(product)) return 'combo';
  return 'regular';
};

export const cleanProductDescription = (description = '') => {
  if (!description) return '';
  let str = String(description).replace(/<!-- product-type:combo -->/gi, '');
  str = str.replace(/<!-- product-type:perfume -->/gi, '');
  str = str.replace(/<!--\s*combo-base-size:[\s\S]*?-->/gi, '');
  str = str.replace(/\[object Object\]/gi, '');
  str = str.replace(/<p[^>]*>\s*(?:<strong[^>]*>)?\s*Combo includes:[\s\S]*?<\/p>/gi, '');
  str = str.replace(/<div[^>]*>\s*(?:<strong[^>]*>)?\s*Combo includes:[\s\S]*?<\/div>/gi, '');
  str = str.replace(/(?:Combo includes:[^.<>]+(?:\.|\s*))+/gi, '');
  return str.trim();
};

export const extractComboBaseSize = (description = '', fallbackSize = '') => {
  const match = String(description || '').match(COMBO_BASE_SIZE_REGEX);
  if (match && match[1] && match[1].trim()) {
    return match[1].trim();
  }
  return String(fallbackSize || '').trim();
};

export const extractComboItems = (description = '') => {
  const text = String(description || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const match = text.match(/Combo includes:\s*(.*?)(?:Combo includes:|$)/i);
  if (!match || !match[1]) return ['', '', ''];
  const itemsStr = match[1].trim().replace(/\.$/, '');
  const items = itemsStr.split(',').map((item) => item.trim()).filter(Boolean);
  return items.slice(0, 3).concat(['', '', '']).slice(0, 3);
};

export const withProductTypeMarker = (description = '', productType = 'regular') => {
  const cleanDescription = cleanProductDescription(description || '<p>Premium pure fragrance formulation.</p>');
  if (productType === 'combo') return `${COMBO_PRODUCT_MARKER}${cleanDescription}`;
  if (productType === 'perfume') return `${PERFUME_PRODUCT_MARKER}${cleanDescription}`;
  return cleanDescription;
};

export const buildProductDescription = (description = '', productType = 'regular', comboItems = [], comboBaseSize = '') => {
  const cleanDescription = cleanProductDescription(description || '<p>Premium pure fragrance formulation.</p>');
  if (productType === 'perfume') {
    return `${PERFUME_PRODUCT_MARKER}${cleanDescription}`;
  }
  if (productType !== 'combo') return cleanDescription;
  const normalizedBaseSize = String(comboBaseSize || '').replace(/-->/g, '').trim();
  const baseSizeMarker = normalizedBaseSize ? `<!-- combo-base-size:${normalizedBaseSize} -->` : '';
  const normalizedItems = (comboItems || []).filter(Boolean);
  const comboText = normalizedItems.length > 0 ? normalizedItems.join(', ') : '3 unique attars';
  const comboHtml = `<p><strong>Combo includes:</strong> ${comboText}</p>`;
  const body = `${cleanDescription}${cleanDescription ? ' ' : ''}${comboHtml}`.trim();
  return `${COMBO_PRODUCT_MARKER}${baseSizeMarker}${body}`;
};

export const getAvailableSizes = (product) => {
  if (!product) return ["3ml", "6ml"];
  if (isPerfumeProduct(product)) {
    if (Array.isArray(product.available_sizes) && product.available_sizes.length > 0) {
      return product.available_sizes;
    }
    const sizes = [];
    if (product.price10mloffer != null && Number(product.price10mloffer) > 0) sizes.push("10ml");
    if (product.price20mloffer != null && Number(product.price20mloffer) > 0) sizes.push("20ml");
    if (product.price50mloffer != null && Number(product.price50mloffer) > 0) sizes.push("50ml");
    return sizes.length > 0 ? sizes : ["50ml"];
  }
  if (isComboProduct(product)) {
    return ["Combo"];
  }
  return ["3ml", "6ml"];
};

export const getSizePrice = (product, size) => {
  if (!product) return 0;
  const s = String(size || "").toLowerCase();
  if (s === "10ml") {
    return Number(product.price10mloffer || 0);
  }
  if (s === "20ml") {
    return Number(product.price20mloffer || 0);
  }
  if (s === "50ml") {
    return Number(product.price50mloffer || 0);
  }
  if (s === "6ml") {
    const p6 = Number(product.price6mloffer || 0);
    if (p6 > 0) return p6;
    const p3 = Number(product.price3mloffer || product.price || 0);
    return p3 > 0 ? Math.round(p3 * 1.8) : 0;
  }
  return Number(product.price3mloffer || product.price || 0);
};

export const getSizePrices = (product, size) => {
  if (!product) return { offer: 0, orig: 0 };
  const s = String(size || "").toLowerCase();
  if (s === "10ml") {
    const offer = Number(product.price10mloffer || 0);
    const orig = Number(product.price10mlorig || offer);
    return { offer, orig };
  }
  if (s === "20ml") {
    const offer = Number(product.price20mloffer || 0);
    const orig = Number(product.price20mlorig || offer);
    return { offer, orig };
  }
  if (s === "50ml") {
    const offer = Number(product.price50mloffer || 0);
    const orig = Number(product.price50mlorig || offer);
    return { offer, orig };
  }
  if (s === "6ml") {
    const offer = Number(product.price6mloffer || 0);
    const orig = Number(product.price6mlorig || (offer > 0 ? offer : 0));
    return { offer, orig };
  }
  const offer = Number(product.price3mloffer || product.price || 0);
  const orig = Number(product.price3mlorig || product.originalPrice || offer);
  return { offer, orig };
};

export const getSizeStock = (product, size) => {
  if (!product) return null;
  const s = String(size || "").toLowerCase();
  if (s === "10ml") return product.stock_10ml;
  if (s === "20ml") return product.stock_20ml;
  if (s === "50ml") return product.stock_50ml;
  if (s === "6ml") return product.stock_6ml;
  return product.stock_3ml;
};

export const isSizeOutOfStock = (product, size) => {
  if (!product) return false;
  if (Boolean(product.is_out_of_stock || product.in_stock === false)) return true;
  const s = String(size || "").toLowerCase();
  const stock = getSizeStock(product, s);
  if (stock != null && Number(stock) <= 0) return true;
  if (s === "10ml") return Boolean(product.is_out_of_stock_10ml || product.in_stock_10ml === false);
  if (s === "20ml") return Boolean(product.is_out_of_stock_20ml || product.in_stock_20ml === false);
  if (s === "50ml") return Boolean(product.is_out_of_stock_50ml || product.in_stock_50ml === false);
  if (s === "6ml") return Boolean(product.is_out_of_stock_6ml || product.in_stock_6ml === false);
  return Boolean(product.is_out_of_stock_3ml || product.in_stock_3ml === false);
};

export const getBaseCost = (product, size) => {
  if (!product) return 0;
  const s = String(size || '').toLowerCase();
  if (s === '10ml') return product.base_cost_10ml ?? product.base_cost ?? 120;
  if (s === '20ml') return product.base_cost_20ml ?? product.base_cost ?? 220;
  if (s === '50ml') return product.base_cost_50ml ?? product.base_cost ?? 350;
  if (s === '6ml') return product.base_cost_6ml ?? product.base_cost ?? 156;
  return product.base_cost_3ml ?? product.base_cost ?? 100;
};

export const calculateOrderProfit = (order, productsList) => {
  const isCombo = (prodId, prodName) => {
    const prod = (productsList || []).find(p => p.id === prodId);
    if (prod && String(prod.description || '').includes('<!-- product-type:combo -->')) {
      return true;
    }
    return String(prodName || '').toLowerCase().includes('combo') || String(prodId || '').toLowerCase().includes('combo');
  };

  let totalBaseCost = 0;
  const itemsProfit = (order.items || []).map(item => {
    const prodId = item.product?.id;
    const prodName = item.product?.name;
    const product = (productsList || []).find(p => String(p.id) === String(prodId));
    const qty = parseInt(item.quantity) || 1;
    const size = String(item.selectedSize || '3ml').toLowerCase();
    const costKey = size === '10ml'
      ? 'base_cost_10ml'
      : size === '20ml'
      ? 'base_cost_20ml'
      : size === '50ml'
      ? 'base_cost_50ml'
      : size === '6ml'
      ? 'base_cost_6ml'
      : 'base_cost_3ml';
    const hasVariantCosts = product && (
      'base_cost_3ml' in product ||
      'base_cost_6ml' in product ||
      'base_cost_10ml' in product ||
      'base_cost_20ml' in product ||
      'base_cost_50ml' in product
    );
    
    let unitCost = 100;
    if (hasVariantCosts && product[costKey] !== undefined && product[costKey] !== null && !isNaN(Number(product[costKey]))) {
      unitCost = Number(product[costKey]);
    } else if (!hasVariantCosts && product?.base_cost !== undefined && product?.base_cost !== null && !isNaN(Number(product.base_cost))) {
      unitCost = Number(product.base_cost);
    } else if (isCombo(prodId, prodName)) {
      unitCost = 177;
    } else if (size === '6ml') {
      unitCost = 156;
    } else if (size === '10ml') {
      unitCost = 120;
    } else if (size === '20ml') {
      unitCost = 220;
    } else if (size === '50ml') {
      unitCost = 450;
    } else {
      unitCost = 100;
    }

    const itemBaseCost = unitCost * qty;
    totalBaseCost += itemBaseCost;

    return {
      name: prodName,
      size: size,
      quantity: qty,
      sellingPrice: (item.price || 0) * qty,
      baseCost: itemBaseCost,
      profit: ((item.price || 0) * qty) - itemBaseCost
    };
  });

  if (order.manual_base_cost !== undefined && order.manual_base_cost !== null && !isNaN(Number(order.manual_base_cost))) {
    totalBaseCost = parseFloat(order.manual_base_cost);
  }

  const sellingPrice = (order.manual_selling_price !== undefined && order.manual_selling_price !== null && !isNaN(Number(order.manual_selling_price)))
    ? parseFloat(order.manual_selling_price)
    : (parseFloat(order.total_amount) || 0);

  let hasDeliveryCost = false;
  let deliveryCost = 0;

  const isHandDelivered = (o) => {
    const pm = String(o?.payment_method || '').toLowerCase();
    const courier = String(o?.shiprocket_courier_name || '').toLowerCase();
    const id = String(o?.id || '');
    return pm.includes('offline') || pm.includes('cash (offline)') || courier.includes('hand delivered') || courier.includes('direct') || courier.includes('self handover') || id.startsWith('ORD-OFFLINE');
  };

  if (isHandDelivered(order)) {
    hasDeliveryCost = true;
    deliveryCost = 0;
  } else if (order.shiprocket_charge !== null && order.shiprocket_charge !== undefined && !isNaN(Number(order.shiprocket_charge))) {
    const charge = parseFloat(order.shiprocket_charge);
    hasDeliveryCost = true;
    // For ZipyPost shipments, charge already includes taxes
    const isZipy = order.shipment_details?.carrier === 'zipypost' || order.shipment_details?.zipypost_awb;
    deliveryCost = isZipy ? charge : (charge > 0 ? charge + 5.90 : charge);
  } else if (order.shipment_details?.zipypost_charge) {
    const charge = parseFloat(order.shipment_details.zipypost_charge);
    hasDeliveryCost = true;
    deliveryCost = charge;
  } else if (order.shipment_details?.assign_awb_response?.response?.data?.freight_charges) {
    const fc = parseFloat(order.shipment_details.assign_awb_response.response.data.freight_charges);
    const isCod = String(order?.payment_method || '').toLowerCase().includes('cod') || String(order?.payment_method || '').toLowerCase().includes('cash on delivery');
    const codFee = isCod ? 50.00 : 0;
    hasDeliveryCost = true;
    deliveryCost = fc > 0 ? fc + codFee + 5.90 : fc;
  }

  deliveryCost = Number(deliveryCost.toFixed(2));
  const netProfit = hasDeliveryCost ? Number((sellingPrice - (totalBaseCost + deliveryCost)).toFixed(2)) : Number((sellingPrice - totalBaseCost).toFixed(2));

  return {
    baseCost: Number(totalBaseCost.toFixed(2)),
    deliveryCost: hasDeliveryCost ? Number(deliveryCost.toFixed(2)) : 0,
    hasDeliveryCost,
    sellingPrice: Number(sellingPrice.toFixed(2)),
    profit: netProfit,
    itemsProfit
  };
};

export const formatDeliveryEstimate = (status, orderDateStr) => {
  if (!orderDateStr) return '';
  const orderDate = new Date(orderDateStr);
  if (isNaN(orderDate.getTime())) return '';
  const deliveryDate = new Date(orderDate);
  deliveryDate.setDate(deliveryDate.getDate() + 10);
  const formatted = deliveryDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  if (status === 'Delivered') return `Delivered ~ ${formatted}`;
  if (status === 'Cancelled') return `Cancelled`;
  return `Est. Delivery: ${formatted}`;
};

export const getDateRangeBounds = (filterType, customStart, customEnd) => {
  const now = new Date();
  if (filterType === 'today') {
    return {
      start: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0),
      end: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
    };
  }
  if (filterType === 'yesterday') {
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return {
      start: new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 0, 0, 0, 0),
      end: new Date(yest.getFullYear(), yest.getMonth(), yest.getDate(), 23, 59, 59, 999)
    };
  }
  if (filterType === 'this_week' || filterType === 'last7days') {
    return {
      start: new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0),
      end: new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999)
    };
  }
  if (filterType === 'this_month') {
    return {
      start: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0),
      end: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999)
    };
  }
  if (filterType === 'last_month') {
    return {
      start: new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0),
      end: new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999)
    };
  }
  if (filterType === 'custom') {
    return {
      start: customStart ? new Date(`${customStart}T00:00:00`) : null,
      end: customEnd ? new Date(`${customEnd}T23:59:59.999`) : null
    };
  }
  return { start: null, end: null };
};

export const isOrderInDateRange = (order, filterType, customStart, customEnd) => {
  if (!filterType || filterType === 'all') return true;
  const { start, end } = getDateRangeBounds(filterType, customStart, customEnd);
  if (!start && !end) return true;
  const orderDateStr = order?.created_at || order?.order_date || order?.date;
  if (!orderDateStr) return true;
  const orderTime = new Date(orderDateStr).getTime();
  if (isNaN(orderTime)) return true;
  if (start && orderTime < start.getTime()) return false;
  if (end && orderTime > end.getTime()) return false;
  return true;
};

export const isCampaignInDateRange = (campaign, filterType, customStart, customEnd) => {
  if (!filterType || filterType === 'all') return true;
  const { start, end } = getDateRangeBounds(filterType, customStart, customEnd);
  if (!start && !end) return true;

  const rawDate = campaign?.ad_date || campaign?.date || campaign?.created_at;
  if (!rawDate) return false;

  let campTime;
  const str = String(rawDate).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const [y, m, d] = str.split('-').map(Number);
    campTime = new Date(y, m - 1, d, 12, 0, 0, 0).getTime();
  } else {
    campTime = new Date(str).getTime();
  }

  if (isNaN(campTime)) return false;
  if (start && campTime < start.getTime()) return false;
  if (end && campTime > end.getTime()) return false;
  return true;
};

export const getCourierTrackingUrl = (courierName = '', awb = '') => {
  if (!awb) return 'https://track.zipypost.com';
  const c = String(courierName || '').toLowerCase().trim();
  const cleanAwb = String(awb).trim();

  // Amazon Shipping
  if (c.includes('amazon') || (/^\d{12}$/.test(cleanAwb) && cleanAwb.startsWith('37'))) {
    return `https://track.amazon.in/tracking/${cleanAwb}`;
  }

  // Delhivery
  if (c.includes('delhivery') || (/^\d{12,15}$/.test(cleanAwb) && cleanAwb.startsWith('109'))) {
    return `https://www.delhivery.com/track/package/${cleanAwb}`;
  }

  // Ekart Logistics
  if (c.includes('ekart') || cleanAwb.toUpperCase().startsWith('SRSC') || cleanAwb.toUpperCase().startsWith('SRSP')) {
    return `https://ekartlogistics.com/shipmenttrack/${cleanAwb}`;
  }

  // Shadowfax
  if (c.includes('shadowfax') || cleanAwb.toUpperCase().startsWith('SF')) {
    return `https://tracker.shadowfax.in/#/track/${cleanAwb}`;
  }

  // Xpressbees
  if (c.includes('xpressbee')) {
    return `https://www.xpressbees.com/track?awb=${cleanAwb}`;
  }

  // Blue Dart
  if (c.includes('bluedart') || c.includes('blue dart')) {
    return `https://www.bluedart.com/tracking?handler=trak&action=custtrack&track_for=0&track_type=1&numbers=${cleanAwb}`;
  }

  // DTDC
  if (c.includes('dtdc')) {
    return `https://www.dtdc.in/`;
  }

  // Shiprocket
  if (c.includes('shiprocket')) {
    return `https://shiprocket.co/tracking/${cleanAwb}`;
  }

  // Default ZipyPost portal
  return `https://track.zipypost.com`;
};

export const normalizePhone = (phone) => {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 7) return '';
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits.length >= 10 ? digits.slice(-10) : digits;
};

export const normalizeCustomerName = (name) => {
  return String(name || '').toLowerCase().trim().replace(/\s+/g, ' ');
};

export const isZeroPhone = (phone) => {
  if (!phone) return true;
  const digits = String(phone).replace(/\D/g, '');
  return digits.length === 0 || /^0+$/.test(digits);
};

export const getCustomerIdentifier = (order) => {
  const rawPhone = String(order?.phone || '').trim();
  const normPhone = normalizePhone(rawPhone);

  // If phone is missing, invalid, or all zeros ('0000000000' for offline orders), match by customer name
  if (!normPhone || isZeroPhone(rawPhone) || isZeroPhone(normPhone)) {
    const normName = normalizeCustomerName(order?.customer_name);
    if (!normName || normName === 'customer' || normName === 'n/a' || normName === 'offline' || normName === 'self') {
      return null;
    }
    return `name:${normName}`;
  }

  return `phone:${normPhone}`;
};

export const getCustomerOrderStats = (orders = []) => {
  const customerOrdersMap = new Map();

  (orders || []).forEach((order) => {
    const idKey = getCustomerIdentifier(order);
    if (!idKey) return;
    if (!customerOrdersMap.has(idKey)) {
      customerOrdersMap.set(idKey, []);
    }
    customerOrdersMap.get(idKey).push(order);
  });

  const orderRepeatMap = new Map();

  customerOrdersMap.forEach((list) => {
    list.sort((a, b) => {
      const timeA = new Date(a.created_at || 0).getTime();
      const timeB = new Date(b.created_at || 0).getTime();
      if (timeA !== timeB) return timeA - timeB;
      return String(a.id || '').localeCompare(String(b.id || ''));
    });

    list.forEach((order, index) => {
      orderRepeatMap.set(String(order.id), {
        isRepeat: index > 0,
        orderIndex: index + 1,
        totalOrders: list.length,
      });
    });
  });

  return orderRepeatMap;
};

export const getRepeatLabel = (orderIndex) => {
  if (orderIndex === 2) return 'Repeat-2nd';
  if (orderIndex === 3) return 'Repeat-3rd';
  return `Repeat-${orderIndex}th`;
};

export const sortProductsBySequence = (items) => {
  if (!items || !Array.isArray(items)) return [];
  const sequenced = [];
  const unsequenced = [];

  items.forEach(p => {
    const rawSeq = p?.sequence_order ?? p?.sequenceOrder;
    if (rawSeq !== null && rawSeq !== undefined && rawSeq !== '' && !isNaN(Number(rawSeq))) {
      sequenced.push({ ...p, _seq: Number(rawSeq) });
    } else {
      unsequenced.push(p);
    }
  });

  sequenced.sort((a, b) => {
    if (a._seq !== b._seq) return a._seq - b._seq;
    return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
  });

  unsequenced.sort((a, b) => {
    return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
  });

  const cleanedSequenced = sequenced.map(({ _seq, ...rest }) => rest);
  return [...cleanedSequenced, ...unsequenced];
};

/**
 * Return true if an order has an active ZipyPost shipment that still needs syncing.
 * Skips Cancelled, Lost, Delivered, and RTO Delivered shipments.
 */
export const shouldSyncZipyOrder = (order) => {
  const awb = order?.shipment_details?.zipypost_awb;
  if (!awb) return false;

  const orderStatus = getOrderStatus(order);
  if (orderStatus === 'Cancelled' || orderStatus === 'Delivered') return false;
  if ((orderStatus === 'RTO' || isRtoOrder(order)) && getRtoStage(order) === 'delivered') return false;

  const courierStatus = [
    order?.shipment_details?.zipypost_status,
    order?.shipment_details?.zipypost_tracking_info?.status,
    order?.shipment_details?.zipypost_tracking_info?.tracking_status
  ].filter(Boolean).join(' ').toLowerCase().replace(/[_-]+/g, ' ');
  const currentStatus = `${String(order?.status || '').toLowerCase()} ${courierStatus}`;

  if (/\bcancelled\b|\bcanceled\b/.test(currentStatus)) return false;
  if (/\blost\b/.test(courierStatus)) return false;

  const hasDeliveryException = /\b(exception|delivery attempt|attempted|undelivered|not delivered|failed delivery|ndr|out for delivery)\b/.test(courierStatus);
  if (/\bdelivered\b/.test(courierStatus) && !hasDeliveryException) return false;

  return true;
};
