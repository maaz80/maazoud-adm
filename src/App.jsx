import React, { useState, useEffect, useRef, useMemo } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { supabase } from './utils/supabase';
import {
  ADMIN_EMAIL,
  COMBO_PRODUCT_MARKER,
  API_BASE,
  isComboProduct,
  cleanProductDescription,
  extractComboItems,
  withProductTypeMarker,
  buildProductDescription,
  calculateOrderProfit,
  formatDeliveryEstimate,
  getOrderDeliveryDate,
  filterDeliveredOrdersByDate,
  isOrderInDateRange,
  isCampaignInDateRange,
  getDateRangeBounds,
  getOrderStatus,
  isRtoOrder,
  isDeliveryExceptionOrder,
  getCustomerOrderStats,
  getRtoDeliveredAt,
  filterRtoDeliveredOrdersByDate,
  getRtoStage,
  isOfdOrder,
  sortProductsBySequence,
  shouldSyncZipyOrder
} from './utils/helpers';

// Components
import Sidebar from './components/layout/Sidebar';
import Header from './components/layout/Header';
import AuthScreen from './components/layout/AuthScreen';

import DashboardView from './components/views/DashboardView';
import CategoriesView from './components/views/CategoriesView';
import ProductsView from './components/views/ProductsView';
import OrdersView from './components/views/OrdersView';
import LeadsView from './components/views/LeadsView';
import BannersView from './components/views/BannersView';
import BlogsView from './components/views/BlogsView';
import TestimonialsView from './components/views/TestimonialsView';
import ExpensesView from './components/views/ExpensesView';

import OrderDetailsModal from './components/modals/OrderDetailsModal';
import ShiprocketModal from './components/modals/ShiprocketModal';
import ZipyPostModal from './components/modals/ZipyPostModal';
import SalesListModal from './components/modals/SalesListModal';
import ProfitListModal from './components/modals/ProfitListModal';
import DeliveredListModal from './components/modals/DeliveredListModal';
import FinancialModal from './components/modals/FinancialModal';
import ManualOrderModal from './components/modals/ManualOrderModal';
import AdsManagerModal from './components/modals/AdsManagerModal';
import DeliveryNotificationToasts from './components/common/DeliveryNotificationToasts';
import AdminChatbot from './components/common/AdminChatbot';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [headerVisible, setHeaderVisible] = useState(true);
  const lastMainScrollTopRef = useRef(0);

  useEffect(() => {
    setHeaderVisible(true);
    lastMainScrollTopRef.current = 0;
  }, [activeTab]);

  const handleMainScroll = (e) => {
    const currentY = Math.max(0, e.currentTarget.scrollTop || 0);
    if (currentY <= 48) {
      setHeaderVisible(true);
      lastMainScrollTopRef.current = currentY;
      return;
    }
    const delta = currentY - lastMainScrollTopRef.current;
    if (delta > 8) {
      setHeaderVisible(false);
      lastMainScrollTopRef.current = currentY;
    } else if (delta < -3) {
      setHeaderVisible(true);
      lastMainScrollTopRef.current = currentY;
    }
  };
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginOtp, setLoginOtp] = useState('');
  const [loginStep, setLoginStep] = useState('email');
  const [authError, setAuthError] = useState('');
  const [authSuccessMsg, setAuthSuccessMsg] = useState('');
  const [deliveryToasts, setDeliveryToasts] = useState([]);
  const hasTriggeredDeliveryToasts = useRef(false);

  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const latestOrdersRef = useRef([]);
  const manualZipySyncInProgress = useRef(false);
  const [syncingAutoZipyOrders, setSyncingAutoZipyOrders] = useState(false);
  const [banners, setBanners] = useState([]);
  const [blogs, setBlogs] = useState([]);
  const [testimonials, setTestimonials] = useState([]);
  const [leads, setLeads] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [expensesLoading, setExpensesLoading] = useState(false);
  const [expensesTableMissing, setExpensesTableMissing] = useState(false);
  const [expensesError, setExpensesError] = useState('');
  const [leadsLoading, setLeadsLoading] = useState(false);
  const [leadsTableMissing, setLeadsTableMissing] = useState(false);
  const [showAdsModal, setShowAdsModal] = useState(false);
  const [adCampaigns, setAdCampaigns] = useState(() => {
    try {
      const cached = localStorage.getItem('maazoud_ad_campaigns');
      return cached ? JSON.parse(cached) : [];
    } catch (e) {
      return [];
    }
  });
  const [dbLoading, setDbLoading] = useState(false);
  const hasLoadedInitialData = useRef(false);
  const loadedTabsRef = useRef(new Set(['dashboard']));

  // Financial summary & modal states
  const [financialSummary, setFinancialSummary] = useState(null);
  const [loadingFinancials, setLoadingFinancials] = useState(false);
  const [showFinancialModal, setShowFinancialModal] = useState(false);

  // Lists modals
  const [showSalesListModal, setShowSalesListModal] = useState(false);
  const [showProfitListModal, setShowProfitListModal] = useState(false);
  const [profitListModalMode, setProfitListModalMode] = useState('normal');
  const [showDeliveredListModal, setShowDeliveredListModal] = useState(false);
  const [deliveredDateFilter, setDeliveredDateFilter] = useState('today');
  const [deliveredSearchQuery, setDeliveredSearchQuery] = useState('');
  const [dashboardDeliveredFilter, setDashboardDeliveredFilter] = useState('today');
  const [dashboardDateFilter, setDashboardDateFilter] = useState('all');
  const [dashboardCustomStart, setDashboardCustomStart] = useState('');
  const [dashboardCustomEnd, setDashboardCustomEnd] = useState('');

  // Inline editing in profit breakdown modal
  const [inlineEditingCell, setInlineEditingCell] = useState(null);
  const [inlineEditValue, setInlineEditValue] = useState('');

  // Form & selection states
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [newCategory, setNewCategory] = useState({ name: '', image: '', description: '' });
  const [selectedCategoryDetails, setSelectedCategoryDetails] = useState(null);

  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [newProduct, setNewProduct] = useState({
    name: '',
    category: [],
    image: '',
    images: [],
    productType: 'regular',
    comboOrigPrice: '',
    comboPrice: '',
    comboBaseSize: '',
    comboItems: ['', '', ''],
    price3mlOrig: '',
    price3mlOffer: '',
    price6mlOrig: '',
    price6mlOffer: '',
    baseCost3ml: '',
    baseCost6ml: '',
    inspiredBy: '',
    description: '',
    isOutOfStock: false,
    isOutOfStock3ml: false,
    isOutOfStock6ml: false,
    stock3ml: '',
    stock6ml: '',
    sequenceOrder: '',
    perfumeSizes: { '10ml': false, '20ml': false, '50ml': true },
    price10mlOrig: '',
    price10mlOffer: '',
    baseCost10ml: '',
    stock10ml: '',
    isOutOfStock10ml: false,
    price20mlOrig: '',
    price20mlOffer: '',
    baseCost20ml: '',
    stock20ml: '',
    isOutOfStock20ml: false,
    price50mlOrig: '',
    price50mlOffer: '',
    baseCost50ml: '',
    stock50ml: '',
    isOutOfStock50ml: false,
    seoTitle: '',
    seoDescription: '',
    videoUrl: '',
    videoThumbnail: '',
    faqs: []
  });
  const [uploading, setUploading] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [pendingStatusUpdate, setPendingStatusUpdate] = useState(null);
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('All');
  const [orderDeliveredSubFilter, setOrderDeliveredSubFilter] = useState('all');

  // Track WhatsApp message sent status per order and per status
  const [sentMessages, setSentMessages] = useState(() => {
    try {
      const saved = localStorage.getItem('maaz_sent_messages');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const markMessageAsSent = (orderId, status) => {
    setSentMessages(prev => {
      const updated = {
        ...prev,
        [orderId]: {
          ...(prev[orderId] || {}),
          [status]: true
        }
      };
      localStorage.setItem('maaz_sent_messages', JSON.stringify(updated));
      return updated;
    });
  };

  // Shiprocket states
  const [showShiprocketModal, setShowShiprocketModal] = useState(false);
  const [shiprocketOrderId, setShiprocketOrderId] = useState('');
  const [shiprocketWeight, setShiprocketWeight] = useState('0.5');
  const [shiprocketLength, setShiprocketLength] = useState('10');
  const [shiprocketWidth, setShiprocketWidth] = useState('10');
  const [shiprocketHeight, setShiprocketHeight] = useState('10');
  const [shiprocketPickupDate, setShiprocketPickupDate] = useState(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [courierRates, setCourierRates] = useState([]);
  const [selectedCourier, setSelectedCourier] = useState(null);
  const [fetchingRates, setFetchingRates] = useState(false);
  const [initializingShipment, setInitializingShipment] = useState(false);
  const [rateError, setRateError] = useState('');
  const [shipmentError, setShipmentError] = useState('');
  const [generatingLabel, setGeneratingLabel] = useState(false);
  const [generatingManifest, setGeneratingManifest] = useState(false);
  const [syncingShipment, setSyncingShipment] = useState(false);

  // ZipyPost states
  const [showZipyPostModal, setShowZipyPostModal] = useState(false);
  const [zipypostOrderId, setZipypostOrderId] = useState('');
  const [zipypostWeight, setZipypostWeight] = useState('0.5');
  const [zipypostLength, setZipypostLength] = useState('10');
  const [zipypostWidth, setZipypostWidth] = useState('10');
  const [zipypostHeight, setZipypostHeight] = useState('5');
  const [zipypostCourierRates, setZipypostCourierRates] = useState([]);
  const [selectedZipyCourier, setSelectedZipyCourier] = useState(null);
  const [fetchingZipyRates, setFetchingZipyRates] = useState(false);
  const [initializingZipyShipment, setInitializingZipyShipment] = useState(false);
  const [zipyRateError, setZipyRateError] = useState('');
  const [zipyShipmentError, setZipyShipmentError] = useState('');
  const [generatingZipyLabel, setGeneratingZipyLabel] = useState(false);
  const [syncingZipyShipment, setSyncingZipyShipment] = useState(false);

  // Manual / Offline Order Creation states
  const [showManualOrderModal, setShowManualOrderModal] = useState(false);
  const [manualCustomerName, setManualCustomerName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualSelectedProductId, setManualSelectedProductId] = useState('');
  const [manualSelectedSize, setManualSelectedSize] = useState('3ml');
  const [manualQuantity, setManualQuantity] = useState('1');
  const [manualSellingPrice, setManualSellingPrice] = useState('');
  const [manualBaseCost, setManualBaseCost] = useState('');
  const [manualPaymentMethod, setManualPaymentMethod] = useState('Cash (Offline)');
  const [manualStatus, setManualStatus] = useState('Delivered');
  const [manualDeliveryCharge, setManualDeliveryCharge] = useState('0');
  const [savingManualOrder, setSavingManualOrder] = useState(false);

  // Content forms
  const [showBannerForm, setShowBannerForm] = useState(false);
  const [editingBanner, setEditingBanner] = useState(null);
  const [newBanner, setNewBanner] = useState({ title: '', image: '', link: '' });

  const [showBlogForm, setShowBlogForm] = useState(false);
  const [editingBlog, setEditingBlog] = useState(null);
  const [newBlog, setNewBlog] = useState({ title: '', image: '', content: '' });
  const [blogFaqs, setBlogFaqs] = useState([]);

  const [showTestimonialForm, setShowTestimonialForm] = useState(false);
  const [editingTestimonial, setEditingTestimonial] = useState(null);
  const [newTestimonial, setNewTestimonial] = useState({ name: '', role: '', text: '', image: '' });

  latestOrdersRef.current = orders;

  useEffect(() => {
    checkSession();
    const { data: authListener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user) {
        if (session.user.email === ADMIN_EMAIL) {
          setUser(session.user);
          loadInitialDatabaseData();
        } else {
          await supabase.auth.signOut();
          setUser(null);
          setAuthError('Unauthorized email. Access restricted.');
        }
      } else {
        setUser(null);
        hasLoadedInitialData.current = false;
      }
      setAuthLoading(false);
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const checkSession = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        if (session.user.email === ADMIN_EMAIL) {
          setUser(session.user);
          loadInitialDatabaseData();
        } else {
          await supabase.auth.signOut();
          setUser(null);
          setAuthError('Unauthorized email. Access restricted.');
        }
      }
    } catch (err) {
      console.error('Session check error:', err);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');

    if (loginEmail.trim().toLowerCase() !== ADMIN_EMAIL) {
      setAuthError('Access Denied: Only administrator email is permitted.');
      return;
    }

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: loginEmail.trim(),
        options: { shouldCreateUser: false }
      });
      if (error) throw error;

      setLoginStep('otp');
      setAuthSuccessMsg(`Verification code sent to ${loginEmail}. Please check your inbox.`);
    } catch (err) {
      setAuthError(err.message || 'Failed to send OTP. Ensure email is registered.');
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthSuccessMsg('');

    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: loginEmail.trim(),
        token: loginOtp.trim(),
        type: 'email'
      });
      if (error) throw error;

      if (data?.session?.user) {
        setUser(data.session.user);
        loadInitialDatabaseData();
      }
    } catch (err) {
      setAuthError(err.message || 'Invalid or expired OTP code.');
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
    setLoginStep('email');
    setLoginOtp('');
    hasLoadedInitialData.current = false;
    loadedTabsRef.current = new Set(['dashboard']);
  };

  const fetchDatabaseData = async () => {
    setDbLoading(true);
    try {
      // 🚀 PHASE 1: Critical Core Data (Dashboard, Orders, Products, Categories, Ads)
      // Loads in ~250-400ms from Supabase directly and unblocks the full UI immediately!
      await Promise.allSettled([
        fetchCategories(),
        fetchProducts(),
        fetchOrders(),
        fetchAdCampaigns()
      ]);
    } catch (err) {
      console.error("Failed to load core database content:", err);
    } finally {
      // Screen unblocks immediately! User sees dashboard, cards, recent orders without waiting.
      setDbLoading(false);
    }

    // 🚀 PHASE 2: Background Financial Summary (Non-blocking)
    // Run external courier/reconciliation API in background without freezing UI
    fetchFinancialSummary().catch(err => console.error("Background financial summary error:", err));

    // 🚀 PHASE 3: Background Secondary Preload (Idle Staggered)
    // Preload remaining tabs silently in background after initial dashboard render has settled
    setTimeout(() => {
      Promise.allSettled([
        fetchExpenses(),
        fetchLeads(),
        fetchBanners(),
        fetchBlogs(),
        fetchTestimonials()
      ]).then(() => {
        loadedTabsRef.current.add('expenses');
        loadedTabsRef.current.add('leads');
        loadedTabsRef.current.add('banners');
        loadedTabsRef.current.add('blogs');
        loadedTabsRef.current.add('testimonials');
      }).catch(err => console.error("Secondary preload error:", err));
    }, 700);
  };

  const loadInitialDatabaseData = () => {
    if (hasLoadedInitialData.current) return;
    hasLoadedInitialData.current = true;
    fetchDatabaseData();
  };

  // 🚀 Progressive On-Demand Fetcher: When user navigates to a tab before background preload finishes
  useEffect(() => {
    if (!user) return;
    if (activeTab === 'expenses' && !loadedTabsRef.current.has('expenses')) {
      loadedTabsRef.current.add('expenses');
      fetchExpenses();
    } else if (activeTab === 'leads' && !loadedTabsRef.current.has('leads')) {
      loadedTabsRef.current.add('leads');
      fetchLeads();
    } else if (activeTab === 'banners' && !loadedTabsRef.current.has('banners')) {
      loadedTabsRef.current.add('banners');
      fetchBanners();
    } else if (activeTab === 'blogs' && !loadedTabsRef.current.has('blogs')) {
      loadedTabsRef.current.add('blogs');
      fetchBlogs();
    } else if (activeTab === 'testimonials' && !loadedTabsRef.current.has('testimonials')) {
      loadedTabsRef.current.add('testimonials');
      fetchTestimonials();
    }
  }, [activeTab, user]);

  const calculateLocalFinancialSummary = (allOrders = orders) => {
    const nonCancelled = (allOrders || []).filter(o => {
      const zipyStatus = String(o.shipment_details?.zipypost_status || '').toLowerCase().replace(/[_-]+/g, ' ');
      return o.status !== 'Cancelled' && String(o.status || '').toLowerCase() !== 'rto' && !(/\brto\b|return to origin|returned to origin|return in transit|return initiated/.test(zipyStatus));
    });

    const offlineOrders = nonCancelled.filter(o => {
      const pm = String(o.payment_method || '').toLowerCase();
      return pm.includes('offline') || pm.includes('cash (offline)') || String(o.id || '').startsWith('ORD-OFFLINE');
    });
    const offlineSum = offlineOrders.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

    const codDelivered = nonCancelled.filter(o => {
      const pm = String(o.payment_method || '').toLowerCase();
      return (pm.includes('cod') || pm.includes('cash on delivery')) && o.status === 'Delivered';
    });
    const codDeliveredSum = codDelivered.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

    const codShipped = nonCancelled.filter(o => {
      const pm = String(o.payment_method || '').toLowerCase();
      return (pm.includes('cod') || pm.includes('cash on delivery')) && o.status === 'Shipped';
    });
    const codShippedSum = codShipped.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

    const codProcessing = nonCancelled.filter(o => {
      const pm = String(o.payment_method || '').toLowerCase();
      return (pm.includes('cod') || pm.includes('cash on delivery')) && (o.status === 'Processing' || o.status === 'Placed');
    });
    const codProcessingSum = codProcessing.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

    const prepaidOrders = nonCancelled.filter(o => {
      const pm = String(o.payment_method || '').toLowerCase();
      return pm.includes('razorpay') || pm.includes('payment id') || pm.includes('prepaid');
    });
    const prepaidTotal = prepaidOrders.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

    const prepaidDelivered = prepaidOrders.filter(o => o.status === 'Delivered');
    const prepaidDeliveredSum = prepaidDelivered.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

    const prepaidShipped = prepaidOrders.filter(o => o.status === 'Shipped');
    const prepaidShippedSum = prepaidShipped.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

    const prepaidProcessing = prepaidOrders.filter(o => o.status !== 'Delivered' && o.status !== 'Shipped');
    const prepaidProcessingSum = prepaidProcessing.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

    const fullCodFuture = codDeliveredSum + codShippedSum + codProcessingSum;

    return {
      shiprocket: {
        connected: false,
        wallet_balance: 0,
        upcoming_remittance_total: Number(codDeliveredSum.toFixed(2)),
        remittances_schedule: [],
        error: null
      },
      razorpay: {
        connected: false,
        total_captured: Number(prepaidTotal.toFixed(2)),
        total_settled: Number(prepaidTotal.toFixed(2)),
        unsettled_balance: 0,
        settlements_schedule: [],
        error: null
      },
      local_metrics: {
        offline_sales_total: Number(offlineSum.toFixed(2)),
        offline_orders_count: offlineOrders.length,
        cod_delivered_total: Number(codDeliveredSum.toFixed(2)),
        cod_delivered_count: codDelivered.length,
        cod_shipped_total: Number(codShippedSum.toFixed(2)),
        cod_shipped_count: codShipped.length,
        cod_processing_total: Number(codProcessingSum.toFixed(2)),
        cod_processing_count: codProcessing.length,
        cod_pipeline_total: Number(fullCodFuture.toFixed(2)),
        cod_future_total: Number(fullCodFuture.toFixed(2)),
        prepaid_delivered_total: Number(prepaidDeliveredSum.toFixed(2)),
        prepaid_delivered_count: prepaidDelivered.length,
        prepaid_shipped_total: Number(prepaidShippedSum.toFixed(2)),
        prepaid_shipped_count: prepaidShipped.length,
        prepaid_processing_total: Number(prepaidProcessingSum.toFixed(2)),
        prepaid_processing_count: prepaidProcessing.length,
        prepaid_pipeline_total: Number(prepaidTotal.toFixed(2)),
        cod_delivered_unremitted_estimate: Number(codDeliveredSum.toFixed(2)),
        prepaid_razorpay_total: Number(prepaidTotal.toFixed(2))
      },
      combined_summary: {
        offline_self_handover_total: Number(offlineSum.toFixed(2)),
        cod_delivered_pending: Number(codDeliveredSum.toFixed(2)),
        cod_shipped_in_transit: Number(codShippedSum.toFixed(2)),
        cod_processing_total: Number(codProcessingSum.toFixed(2)),
        cod_pipeline_total: Number(fullCodFuture.toFixed(2)),
        prepaid_unsettled_balance: 0,
        prepaid_shipped_in_transit: Number(prepaidShippedSum.toFixed(2)),
        prepaid_pipeline_total: Number(prepaidTotal.toFixed(2)),
        total_pending_bank_payout: Number(codDeliveredSum.toFixed(2)),
        total_already_received_in_bank: Number(prepaidTotal.toFixed(2))
      }
    };
  };

  const fetchFinancialSummary = async (currentOrders = orders) => {
    setLoadingFinancials(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

      const res = await fetch(`${API_BASE}/api/financial-summary`, { headers });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        setFinancialSummary(data);
      } else {
        console.warn("Financial summary API route returned status:", res.status);
        setFinancialSummary(calculateLocalFinancialSummary(currentOrders));
      }
    } catch (err) {
      console.error("Error fetching financial summary:", err);
      setFinancialSummary(calculateLocalFinancialSummary(currentOrders));
    } finally {
      setLoadingFinancials(false);
    }
  };

  const fetchCategories = async () => {
    const { data } = await supabase.from('categories').select('*').order('name');
    if (data) setCategories(data);
  };

  const fetchProducts = async () => {
    try {
      let { data, error } = await supabase
        .from('products')
        .select('*')
        .order('sequence_order', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false });

      if (error && error.message && error.message.includes('sequence_order')) {
        const fallback = await supabase
          .from('products')
          .select('*')
          .order('created_at', { ascending: false });
        data = fallback.data;
      }
      if (data) {
        setProducts(sortProductsBySequence(data));
      }
    } catch (e) {
      console.error('Error fetching products:', e);
    }
  };

  const fetchExpenses = async () => {
    setExpensesLoading(true);
    setExpensesError('');
    try {
      const { data, error } = await supabase.from('business_expenses').select('*').order('expense_date', { ascending: false }).order('created_at', { ascending: false });
      if (error) throw error;
      setExpenses(data || []);
      setExpensesTableMissing(false);
    } catch (err) {
      const missingTable = err?.code === '42P01' || err?.code === 'PGRST205' || /business_expenses.*(not found|does not exist)|could not find the table/i.test(err?.message || '');
      setExpensesTableMissing(missingTable);
      setExpensesError(missingTable ? '' : err?.message || 'Could not load expenses.');
      console.error('Failed to fetch expenses:', err);
    } finally {
      setExpensesLoading(false);
    }
  };

  const saveExpense = async (expense) => {
    setExpensesError('');
    const { id, ...values } = expense;
    const query = id
      ? supabase.from('business_expenses').update({ ...values, updated_at: new Date().toISOString() }).eq('id', id).select().single()
      : supabase.from('business_expenses').insert([values]).select().single();
    const { data, error } = await query;
    if (error) {
      const missingTable = error.code === '42P01' || error.code === 'PGRST205';
      setExpensesTableMissing(missingTable);
      setExpensesError(missingTable ? '' : error.message || 'Could not save expense.');
      return false;
    }
    setExpenses(prev => id ? prev.map(row => row.id === id ? data : row) : [data, ...prev]);
    setExpensesTableMissing(false);
    return true;
  };

  const deleteExpense = async (expense) => {
    if (!window.confirm(`Delete expense “${expense.item}” (${expense.expense_date})?`)) return;
    setExpensesError('');
    const { error } = await supabase.from('business_expenses').delete().eq('id', expense.id);
    if (error) {
      setExpensesError(error.message || 'Could not delete expense.');
      return;
    }
    setExpenses(prev => prev.filter(row => row.id !== expense.id));
  };

  const fetchOrders = async () => {
    const { data } = await supabase.from('orders').select('*').order('created_at', { ascending: false });
    if (data) {
      const normalizedOrders = data.map(order => (
        order.status === 'Delivered' && isDeliveryExceptionOrder(order)
          ? { ...order, status: isRtoOrder(order) ? 'RTO' : 'Shipped' }
          : order
      ));
      const correctedRtoIds = normalizedOrders.filter((order, index) => order.status !== data[index].status && order.status === 'RTO').map(order => order.id);
      const correctedShippedIds = normalizedOrders.filter((order, index) => order.status !== data[index].status && order.status === 'Shipped').map(order => order.id);
      if (correctedRtoIds.length || correctedShippedIds.length) {
        const corrections = await Promise.all([
          correctedRtoIds.length ? supabase.from('orders').update({ status: 'RTO' }).in('id', correctedRtoIds) : Promise.resolve({ error: null }),
          correctedShippedIds.length ? supabase.from('orders').update({ status: 'Shipped' }).in('id', correctedShippedIds) : Promise.resolve({ error: null })
        ]);
        corrections.forEach(({ error }) => error && console.warn('Failed to correct a delivered order with a current delivery exception:', error));
        await fetchFinancialSummary(normalizedOrders);
      }
      setOrders(normalizedOrders);
      setFinancialSummary(previous => previous || calculateLocalFinancialSummary(normalizedOrders));
    }
  };

  const handleManualAutoZipySync = async () => {
    if (manualZipySyncInProgress.current) {
      alert('ZipyPost order sync is already running.');
      return;
    }

    const activeOrders = latestOrdersRef.current.filter(shouldSyncZipyOrder);
    if (activeOrders.length === 0) {
      alert('There are no active ZipyPost shipments to sync.');
      return;
    }

    manualZipySyncInProgress.current = true;
    setSyncingAutoZipyOrders(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) throw new Error('Please log in again to sync ZipyPost orders.');

      let nextIndex = 0;
      let syncedCount = 0;
      let failedCount = 0;
      const worker = async () => {
        while (nextIndex < activeOrders.length) {
          const order = activeOrders[nextIndex++];
          try {
            const res = await fetch(`${API_BASE}/api/zipypost`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
              body: JSON.stringify({ action: 'sync_shipment', order_id: order.id })
            });
            if (res.ok) syncedCount += 1;
            else {
              failedCount += 1;
              console.warn(`Manual ZipyPost sync skipped for order ${order.id}:`, await res.text());
            }
          } catch (err) {
            failedCount += 1;
            console.warn(`Manual ZipyPost sync failed for order ${order.id}:`, err);
          }
        }
      };

      await Promise.all(Array.from({ length: Math.min(3, activeOrders.length) }, () => worker()));
      if (syncedCount > 0) await fetchOrders();
      alert(`ZipyPost sync complete: ${syncedCount} of ${activeOrders.length} orders synced${failedCount ? `, ${failedCount} failed` : ''}.`);
    } catch (err) {
      console.warn('Manual ZipyPost sync failed:', err);
      alert(`ZipyPost sync failed: ${err.message || 'Please try again.'}`);
    } finally {
      manualZipySyncInProgress.current = false;
      setSyncingAutoZipyOrders(false);
    }
  };

  const fetchBanners = async () => {
    const { data } = await supabase.from('banners').select('*').order('created_at', { ascending: false });
    if (data) setBanners(data);
  };

  const fetchBlogs = async () => {
    const { data } = await supabase.from('blogs').select('*').order('created_at', { ascending: false });
    if (data) setBlogs(data);
  };

  const fetchTestimonials = async () => {
    const { data } = await supabase.from('testimonials').select('*').order('created_at', { ascending: false });
    if (data) setTestimonials(data);
  };

  const processAndSetLeads = (rawLeads) => {
    // Cross-check against completed phone numbers from orders so completed purchasers never show as abandoned leads
    const completedPhones = new Set(
      orders
        .map(o => (o.phone || '').replace(/\D/g, ''))
        .filter(p => p.length >= 10)
        .map(p => p.slice(-10))
    );

    const updated = (rawLeads || []).map(lead => {
      const cleanPhone = (lead.phone || '').replace(/\D/g, '').slice(-10);
      if (cleanPhone && completedPhones.has(cleanPhone) && lead.status !== 'converted') {
        return { ...lead, status: 'converted' };
      }
      return lead;
    });

    setLeads(updated);
  };

  const fetchLeads = async () => {
    setLeadsLoading(true);
    try {
      // 1. Try directly from Supabase
      const { data, error } = await supabase
        .from('abandoned_leads')
        .select('*')
        .order('updated_at', { ascending: false });

      if (error) {
        if (error.code === 'PGRST205' || error.message?.includes('does not exist')) {
          setLeadsTableMissing(true);
        }
        // Try fallback via API_BASE
        try {
          const res = await fetch(`${API_BASE}/api/leads`);
          const json = await res.json();
          if (json.tableMissing) {
            setLeadsTableMissing(true);
          } else if (json.success && Array.isArray(json.leads)) {
            setLeadsTableMissing(false);
            processAndSetLeads(json.leads);
            return;
          }
        } catch (apiErr) {
          console.warn('API leads fallback error:', apiErr);
        }
      } else if (data) {
        setLeadsTableMissing(false);
        processAndSetLeads(data);
      }
    } catch (e) {
      console.warn('Error fetching leads:', e);
    } finally {
      setLeadsLoading(false);
    }
  };

  const updateLeadStatus = async (leadId, newStatus) => {
    try {
      const { error } = await supabase
        .from('abandoned_leads')
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq('id', leadId);

      if (!error) {
        setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: newStatus } : l));
      } else {
        await fetch(`${API_BASE}/api/leads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'update_status', lead_id: leadId, status: newStatus })
        });
        setLeads(prev => prev.map(l => l.id === leadId ? { ...l, status: newStatus } : l));
      }
    } catch (e) {
      console.error('Failed to update lead status:', e);
    }
  };

  const deleteLead = async (leadId) => {
    try {
      const { error } = await supabase
        .from('abandoned_leads')
        .delete()
        .eq('id', leadId);

      if (!error) {
        setLeads(prev => prev.filter(l => l.id !== leadId));
      } else {
        await fetch(`${API_BASE}/api/leads`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete', lead_id: leadId })
        });
        setLeads(prev => prev.filter(l => l.id !== leadId));
      }
    } catch (e) {
      console.error('Failed to delete lead:', e);
    }
  };

  const fetchAdCampaigns = async () => {
    try {
      // 1. Try directly from Supabase
      const { data, error } = await supabase
        .from('ad_campaigns')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        setAdCampaigns(data);
        localStorage.setItem('maazoud_ad_campaigns', JSON.stringify(data));
        return;
      }

      // 2. Fallback via Next.js API
      try {
        const res = await fetch(`${API_BASE}/api/ads`);
        const json = await res.json();
        if (json.success && Array.isArray(json.campaigns)) {
          setAdCampaigns(json.campaigns);
          localStorage.setItem('maazoud_ad_campaigns', JSON.stringify(json.campaigns));
        }
      } catch (apiErr) {}
    } catch (e) {
      console.warn('Error fetching ad campaigns:', e);
    }
  };

  const saveAdCampaign = async (campaignData) => {
    try {
      const isNew = !campaignData.id;
      const campaignId = campaignData.id || `ad_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const newCampaign = {
        ...campaignData,
        id: campaignId,
        created_at: campaignData.created_at || new Date().toISOString(),
        updated_at: new Date().toISOString()
      };

      // Optimistic local update
      setAdCampaigns(prev => {
        const exists = prev.some(c => c.id === campaignId);
        const updated = exists
          ? prev.map(c => c.id === campaignId ? newCampaign : c)
          : [newCampaign, ...prev];
        localStorage.setItem('maazoud_ad_campaigns', JSON.stringify(updated));
        return updated;
      });

      // Persist to Supabase if table exists
      try {
        if (isNew) {
          const { error } = await supabase.from('ad_campaigns').insert([{
            ad_name: newCampaign.ad_name,
            platform: newCampaign.platform,
            spend: newCampaign.spend,
            ad_date: newCampaign.ad_date,
            order_ids: newCampaign.order_ids,
            notes: newCampaign.notes
          }]);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('ad_campaigns').update({
            ad_name: newCampaign.ad_name,
            platform: newCampaign.platform,
            spend: newCampaign.spend,
            ad_date: newCampaign.ad_date,
            order_ids: newCampaign.order_ids,
            notes: newCampaign.notes,
            updated_at: new Date().toISOString()
          }).eq('id', campaignId);
          if (error) throw error;
        }
      } catch (dbErr) {
        // Fallback to API route
        try {
          await fetch(`${API_BASE}/api/ads`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'save', campaign: newCampaign })
          });
        } catch (apiErr) {}
      }
    } catch (e) {
      console.error('Failed to save ad campaign:', e);
    }
  };

  const deleteAdCampaign = async (campaignId) => {
    try {
      // Optimistic local update
      setAdCampaigns(prev => {
        const filtered = prev.filter(c => c.id !== campaignId);
        localStorage.setItem('maazoud_ad_campaigns', JSON.stringify(filtered));
        return filtered;
      });

      // Delete from Supabase
      try {
        const { error } = await supabase.from('ad_campaigns').delete().eq('id', campaignId);
        if (error) throw error;
      } catch (dbErr) {
        // Fallback to API route
        try {
          await fetch(`${API_BASE}/api/ads`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'delete', id: campaignId })
          });
        } catch (apiErr) {}
      }
    } catch (e) {
      console.error('Failed to delete ad campaign:', e);
    }
  };

  // Storage Upload Helper
  const handleImageUpload = async (file, folder = 'general') => {
    if (!file) return null;
    setUploading(true);
    try {
      const originalName = file.name || "image";
      const lastDotIndex = originalName.lastIndexOf('.');
      const baseName = lastDotIndex !== -1 ? originalName.substring(0, lastDotIndex) : originalName;
      const fileExt = (lastDotIndex !== -1 ? originalName.substring(lastDotIndex + 1) : 'jpg').toLowerCase();

      // Sanitize filename for Google Image SEO (alphanumeric, hyphens and underscores)
      const sanitizedBase = baseName
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/(^-|-$)+/g, '') || 'image';

      const fileName = `${sanitizedBase}.${fileExt}`;
      const filePath = `${folder}/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('maazoud')
        .upload(filePath, file, { cacheControl: '31536000', upsert: true });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('maazoud')
        .getPublicUrl(filePath);

      return data.publicUrl;
    } catch (err) {
      if (err.message && err.message.toLowerCase().includes('bucket not found')) {
        alert("Image Upload Failed: Storage bucket 'maazoud' does not exist in Supabase.\n\nPlease ensure a public bucket named 'maazoud' is created in Supabase Dashboard -> Storage -> Buckets.");
      } else {
        alert("Image Upload Failed: " + err.message);
      }
      return null;
    } finally {
      setUploading(false);
    }
  };

  // Video Upload Helper (Shorts / Reels / Making Video)
  const handleVideoUpload = async (file) => {
    if (!file) return null;
    if (file.size > 60 * 1024 * 1024) {
      alert("Video file size is larger than 60MB. Please upload a short vertical video under 60MB for fast mobile loading.");
      return null;
    }
    setUploadingVideo(true);
    try {
      const originalName = file.name || "packaging-video";
      const lastDotIndex = originalName.lastIndexOf('.');
      const baseName = lastDotIndex !== -1 ? originalName.substring(0, lastDotIndex) : originalName;
      const fileExt = (lastDotIndex !== -1 ? originalName.substring(lastDotIndex + 1) : 'mp4').toLowerCase();

      const sanitizedBase = baseName
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/(^-|-$)+/g, '') || 'packaging-video';

      const fileName = `${sanitizedBase}-${Date.now()}.${fileExt}`;
      const filePath = `videos/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('maazoud')
        .upload(filePath, file, { cacheControl: '31536000', upsert: true, contentType: file.type || 'video/mp4' });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('maazoud')
        .getPublicUrl(filePath);

      return data.publicUrl;
    } catch (err) {
      alert("Video Upload Failed: " + err.message);
      return null;
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleImageDelete = async (url) => {
    if (!url) return;
    try {
      const bucketName = url.includes('maazoud') ? 'maazoud' : (url.includes('oud_assets') ? 'oud_assets' : null);
      if (!bucketName) return;
      const path = url.split(`/${bucketName}/`)[1];
      if (path) {
        await supabase.storage.from(bucketName).remove([path]);
      }
    } catch (err) {
      console.error("Failed to remove deleted image from bucket:", err);
    }
  };

  // Categories Handlers
  const handleAddCategory = async (e) => {
    e.preventDefault();
    const slug = newCategory.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

    if (editingCategory) {
      const { error } = await supabase.from('categories').update({
        name: newCategory.name,
        slug,
        image: newCategory.image,
        description: newCategory.description
      }).eq('id', editingCategory.id);

      if (!error) {
        setEditingCategory(null);
        setNewCategory({ name: '', image: '', description: '' });
        setShowCategoryForm(false);
        fetchCategories();
      } else {
        alert("Failed to update category: " + error.message);
      }
    } else {
      const { error } = await supabase.from('categories').insert([{
        id: slug,
        name: newCategory.name,
        slug,
        image: newCategory.image,
        description: newCategory.description
      }]);

      if (!error) {
        setNewCategory({ name: '', image: '', description: '' });
        setShowCategoryForm(false);
        fetchCategories();
      } else {
        alert("Failed to add category: " + error.message);
      }
    }
  };

  const handleDeleteCategory = async (id) => {
    if (confirm("Are you sure you want to delete this category?")) {
      const { error } = await supabase.from('categories').delete().eq('id', id);
      if (!error) fetchCategories();
      else alert("Error deleting: " + error.message);
    }
  };

  const handleToggleProductCategory = async (productId, categoryId) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;

    let currentCategories = [];
    if (Array.isArray(product.category)) {
      currentCategories = [...product.category];
    } else if (product.category) {
      currentCategories = [product.category];
    }

    if (currentCategories.includes(categoryId)) {
      currentCategories = currentCategories.filter(c => c !== categoryId);
    } else {
      currentCategories.push(categoryId);
    }

    const { error } = await supabase
      .from('products')
      .update({ category: currentCategories })
      .eq('id', productId);

    if (error) {
      alert("Failed to update product category: " + error.message);
    } else {
      fetchProducts();
    }
  };

  // Stock Control Handler
  const handleToggleStock = async (product, variantType = 'overall') => {
    let updatePayload = {};

    if (variantType === 'overall') {
      const nextVal = !(product.is_out_of_stock || product.in_stock === false);
      updatePayload = {
        is_out_of_stock: nextVal,
        in_stock: !nextVal
      };
    } else if (variantType === '3ml') {
      const nextVal = !(product.is_out_of_stock_3ml || product.in_stock_3ml === false);
      updatePayload = {
        is_out_of_stock_3ml: nextVal,
        in_stock_3ml: !nextVal
      };
    } else if (variantType === '6ml') {
      const nextVal = !(product.is_out_of_stock_6ml || product.in_stock_6ml === false);
      updatePayload = {
        is_out_of_stock_6ml: nextVal,
        in_stock_6ml: !nextVal
      };
    } else if (variantType === '10ml') {
      const nextVal = !(product.is_out_of_stock_10ml || product.in_stock_10ml === false);
      updatePayload = {
        is_out_of_stock_10ml: nextVal,
        in_stock_10ml: !nextVal
      };
    } else if (variantType === '20ml') {
      const nextVal = !(product.is_out_of_stock_20ml || product.in_stock_20ml === false);
      updatePayload = {
        is_out_of_stock_20ml: nextVal,
        in_stock_20ml: !nextVal
      };
    } else if (variantType === '50ml') {
      const nextVal = !(product.is_out_of_stock_50ml || product.in_stock_50ml === false);
      updatePayload = {
        is_out_of_stock_50ml: nextVal,
        in_stock_50ml: !nextVal
      };
    }

    const { error } = await supabase
      .from('products')
      .update(updatePayload)
      .eq('id', product.id);

    if (error) {
      alert(`Failed to update stock for ${product.name}: ` + error.message);
    } else {
      fetchProducts();
    }
  };

  // Products Handlers
  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (savingProduct) return;

    const cleanName = (newProduct.name || '').trim();
    if (!cleanName) {
      alert("Please enter a product name.");
      return;
    }

    const id = editingProduct ? editingProduct.id : cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
    if (!id) {
      alert("Please enter a valid product name with letters or numbers.");
      return;
    }

    if (!editingProduct && products.some(p => p.id === id)) {
      alert(`A product with the URL ID "${id}" already exists in your store! Please use a unique name (e.g. "${cleanName} Perfume").`);
      return;
    }

    const finalCategories = Array.isArray(newProduct.category) ? newProduct.category : (newProduct.category ? [newProduct.category] : []);
    const mainImg = (newProduct.images && newProduct.images.length > 0) ? newProduct.images[0] : (newProduct.image || "/images/placeholder.jpg");
    const formattedDesc = buildProductDescription(
      newProduct.description,
      newProduct.productType,
      newProduct.comboItems,
      newProduct.comboBaseSize
    );

    const isPerfume = newProduct.productType === 'perfume';
    const isCombo = newProduct.productType === 'combo';

    const enabledPerfumeSizes = isPerfume
      ? Object.keys(newProduct.perfumeSizes || {}).filter(s => newProduct.perfumeSizes[s])
      : [];

    const is10mlOn = isPerfume && enabledPerfumeSizes.includes('10ml');
    const is20mlOn = isPerfume && enabledPerfumeSizes.includes('20ml');
    const is50mlOn = isPerfume && enabledPerfumeSizes.includes('50ml');

    const stock3ml = (!isPerfume && newProduct.stock3ml !== '') ? Math.max(0, Math.floor(Number(newProduct.stock3ml))) : null;
    const stock6ml = (!isPerfume && newProduct.stock6ml !== '') ? Math.max(0, Math.floor(Number(newProduct.stock6ml))) : null;
    const stock10ml = (is10mlOn && newProduct.stock10ml !== '' && newProduct.stock10ml != null) ? Math.max(0, Math.floor(Number(newProduct.stock10ml))) : null;
    const stock20ml = (is20mlOn && newProduct.stock20ml !== '' && newProduct.stock20ml != null) ? Math.max(0, Math.floor(Number(newProduct.stock20ml))) : null;
    const stock50ml = (is50mlOn && newProduct.stock50ml !== '' && newProduct.stock50ml != null) ? Math.max(0, Math.floor(Number(newProduct.stock50ml))) : null;

    const isOutOfStock3ml = isPerfume ? false : (stock3ml === 0 || Boolean(newProduct.isOutOfStock3ml));
    const isOutOfStock6ml = isPerfume ? false : (stock6ml === 0 || Boolean(newProduct.isOutOfStock6ml));
    const isOutOfStock10ml = is10mlOn ? (stock10ml === 0 || Boolean(newProduct.isOutOfStock10ml)) : false;
    const isOutOfStock20ml = is20mlOn ? (stock20ml === 0 || Boolean(newProduct.isOutOfStock20ml)) : false;
    const isOutOfStock50ml = is50mlOn ? (stock50ml === 0 || Boolean(newProduct.isOutOfStock50ml)) : false;

    // Fallback prices for legacy queries / cards
    let fallbackOfferPrice = 0;
    let fallbackOrigPrice = 0;
    if (isPerfume) {
      if (is10mlOn && Number(newProduct.price10mlOffer) > 0) {
        fallbackOfferPrice = Number(newProduct.price10mlOffer);
        fallbackOrigPrice = Number(newProduct.price10mlOrig || fallbackOfferPrice);
      } else if (is20mlOn && Number(newProduct.price20mlOffer) > 0) {
        fallbackOfferPrice = Number(newProduct.price20mlOffer);
        fallbackOrigPrice = Number(newProduct.price20mlOrig || fallbackOfferPrice);
      } else if (is50mlOn && Number(newProduct.price50mlOffer) > 0) {
        fallbackOfferPrice = Number(newProduct.price50mlOffer);
        fallbackOrigPrice = Number(newProduct.price50mlOrig || fallbackOfferPrice);
      }
    } else if (isCombo) {
      fallbackOfferPrice = Number(newProduct.comboPrice || 0);
      fallbackOrigPrice = Number(newProduct.comboOrigPrice || fallbackOfferPrice);
    } else {
      fallbackOfferPrice = Number(newProduct.price3mlOffer || 0);
      fallbackOrigPrice = Number(newProduct.price3mlOrig || fallbackOfferPrice);
    }

    const sequenceOrder = (newProduct.sequenceOrder !== '' && newProduct.sequenceOrder != null && !isNaN(Number(newProduct.sequenceOrder)))
      ? Math.max(1, parseInt(newProduct.sequenceOrder, 10))
      : null;

    const payload = {
      id,
      name: newProduct.name,
      category: finalCategories,
      image: mainImg,
      images: newProduct.images || [mainImg],
      product_type: newProduct.productType || 'regular',
      available_sizes: isPerfume ? enabledPerfumeSizes : (isCombo ? ['Combo'] : ['3ml', '6ml']),
      price3mlorig: isPerfume ? fallbackOrigPrice : (isCombo ? fallbackOrigPrice : Number(newProduct.price3mlOrig || fallbackOfferPrice)),
      price3mloffer: isPerfume ? fallbackOfferPrice : (isCombo ? fallbackOfferPrice : Number(newProduct.price3mlOffer || 0)),
      price6mlorig: (isPerfume || isCombo) ? fallbackOrigPrice : Number(newProduct.price6mlOrig || newProduct.price6mlOffer || 0),
      price6mloffer: (isPerfume || isCombo) ? fallbackOfferPrice : Number(newProduct.price6mlOffer || 0),
      price10mlorig: is10mlOn && newProduct.price10mlOrig ? Number(newProduct.price10mlOrig) : (is10mlOn && newProduct.price10mlOffer ? Number(newProduct.price10mlOffer) : null),
      price10mloffer: is10mlOn && newProduct.price10mlOffer ? Number(newProduct.price10mlOffer) : null,
      price20mlorig: is20mlOn && newProduct.price20mlOrig ? Number(newProduct.price20mlOrig) : (is20mlOn && newProduct.price20mlOffer ? Number(newProduct.price20mlOffer) : null),
      price20mloffer: is20mlOn && newProduct.price20mlOffer ? Number(newProduct.price20mlOffer) : null,
      price50mlorig: is50mlOn && newProduct.price50mlOrig ? Number(newProduct.price50mlOrig) : (is50mlOn && newProduct.price50mlOffer ? Number(newProduct.price50mlOffer) : null),
      price50mloffer: is50mlOn && newProduct.price50mlOffer ? Number(newProduct.price50mlOffer) : null,
      base_cost: !isPerfume && newProduct.baseCost3ml !== '' && newProduct.baseCost3ml != null ? Number(newProduct.baseCost3ml) : null,
      base_cost_3ml: !isPerfume && newProduct.baseCost3ml !== '' && newProduct.baseCost3ml != null ? Number(newProduct.baseCost3ml) : null,
      base_cost_6ml: !isPerfume && newProduct.baseCost6ml !== '' && newProduct.baseCost6ml != null ? Number(newProduct.baseCost6ml) : null,
      base_cost_10ml: is10mlOn && newProduct.baseCost10ml !== '' && newProduct.baseCost10ml != null ? Number(newProduct.baseCost10ml) : null,
      base_cost_20ml: is20mlOn && newProduct.baseCost20ml !== '' && newProduct.baseCost20ml != null ? Number(newProduct.baseCost20ml) : null,
      base_cost_50ml: is50mlOn && newProduct.baseCost50ml !== '' && newProduct.baseCost50ml != null ? Number(newProduct.baseCost50ml) : null,
      stock_10ml: stock10ml,
      stock_20ml: stock20ml,
      stock_50ml: stock50ml,
      is_out_of_stock_10ml: isOutOfStock10ml,
      in_stock_10ml: !isOutOfStock10ml,
      is_out_of_stock_20ml: isOutOfStock20ml,
      in_stock_20ml: !isOutOfStock20ml,
      is_out_of_stock_50ml: isOutOfStock50ml,
      in_stock_50ml: !isOutOfStock50ml,
      inspired_by: newProduct.inspiredBy?.trim() || null,
      sequence_order: sequenceOrder,
      description: formattedDesc,
      is_out_of_stock: Boolean(newProduct.isOutOfStock),
      in_stock: !newProduct.isOutOfStock,
      is_out_of_stock_3ml: isOutOfStock3ml,
      in_stock_3ml: !isOutOfStock3ml,
      is_out_of_stock_6ml: isOutOfStock6ml,
      in_stock_6ml: !isOutOfStock6ml,
      stock_3ml: stock3ml,
      stock_6ml: stock6ml,
      seo_title: newProduct.seoTitle?.trim() || null,
      seo_description: newProduct.seoDescription?.trim() || null,
      video_url: newProduct.videoUrl?.trim() || null,
      video_thumbnail: newProduct.videoThumbnail?.trim() || null,
      faqs: Array.isArray(newProduct.faqs) && newProduct.faqs.length > 0
        ? newProduct.faqs
            .filter(f => f && f.question?.trim() && f.answer?.trim())
            .map(f => ({ question: f.question.trim(), answer: f.answer.trim() }))
        : []
    };

    setSavingProduct(true);
    try {
      if (editingProduct) {
        const { error } = await supabase.from('products').update(payload).eq('id', editingProduct.id);
        if (!error) {
          setEditingProduct(null);
          resetProductForm();
          setShowProductForm(false);
          fetchProducts();
        } else alert("Failed to update product: " + error.message);
      } else {
        const { error } = await supabase.from('products').insert([payload]);
        if (!error) {
          resetProductForm();
          setShowProductForm(false);
          fetchProducts();
        } else alert("Failed to add product: " + error.message);
      }
    } catch (err) {
      alert("Error saving product: " + err.message);
    } finally {
      setSavingProduct(false);
    }
  };

  const resetProductForm = () => {
    setNewProduct({
      name: '',
      category: [],
      image: '',
      images: [],
      productType: 'regular',
      comboOrigPrice: '',
      comboPrice: '',
      comboBaseSize: '',
      comboItems: ['', '', ''],
      price3mlOrig: '',
      price3mlOffer: '',
      price6mlOrig: '',
      price6mlOffer: '',
      baseCost3ml: '',
      baseCost6ml: '',
      inspiredBy: '',
      description: '',
      isOutOfStock: false,
      isOutOfStock3ml: false,
      isOutOfStock6ml: false,
      stock3ml: '',
      stock6ml: '',
      sequenceOrder: '',
      perfumeSizes: { '10ml': false, '20ml': false, '50ml': true },
      price10mlOrig: '',
      price10mlOffer: '',
      baseCost10ml: '',
      stock10ml: '',
      isOutOfStock10ml: false,
      price20mlOrig: '',
      price20mlOffer: '',
      baseCost20ml: '',
      stock20ml: '',
      isOutOfStock20ml: false,
      price50mlOrig: '',
      price50mlOffer: '',
      baseCost50ml: '',
      stock50ml: '',
      isOutOfStock50ml: false,
      seoTitle: '',
      seoDescription: '',
      videoUrl: '',
      videoThumbnail: '',
      faqs: []
    });
  };

  const handleUpdateSequenceOrder = async (productId, newSequence) => {
    const seq = (newSequence === '' || newSequence === null || isNaN(Number(newSequence)))
      ? null
      : Math.max(1, parseInt(newSequence, 10));

    const { error } = await supabase
      .from('products')
      .update({ sequence_order: seq })
      .eq('id', productId);

    if (error) {
      alert("Failed to update sequence order: " + error.message);
      return false;
    } else {
      setProducts(prev => {
        const updated = prev.map(p => p.id === productId ? { ...p, sequence_order: seq } : p);
        return sortProductsBySequence(updated);
      });
      return true;
    }
  };

  const handleDeleteProduct = async (id) => {
    if (confirm("Are you sure you want to delete this product?")) {
      const { error } = await supabase.from('products').delete().eq('id', id);
      if (!error) fetchProducts();
      else alert("Error deleting product: " + error.message);
    }
  };

  // Orders Handlers
  const requestOrderStatusUpdate = (order, newStatus) => {
    if (!order || !newStatus) return;
    if (order.status === newStatus) return;
    setPendingStatusUpdate({ order, newStatus });
  };

  const confirmOrderStatusUpdate = async () => {
    if (!pendingStatusUpdate) return;
    const { order, newStatus } = pendingStatusUpdate;

    const { error } = await supabase.from('orders').update({ status: newStatus }).eq('id', order.id);
    if (!error) {
      fetchOrders();
      if (selectedOrder && selectedOrder.id === order.id) {
        setSelectedOrder({ ...selectedOrder, status: newStatus });
      }
    } else {
      alert("Error updating order status: " + error.message);
    }
    setPendingStatusUpdate(null);
  };

  const handleUpdateDeliveryDate = async (orderId, newDateStr) => {
    if (!orderId || !newDateStr) return;
    const dateObj = new Date(newDateStr);
    if (isNaN(dateObj.getTime())) {
      alert("Invalid date format. Please use YYYY-MM-DD");
      return;
    }

    const order = orders.find(o => o.id === orderId);
    const existingShipmentDetails = order?.shipment_details || {};
    const updatedDetails = {
      ...existingShipmentDetails,
      custom_delivery_date: dateObj.toISOString(),
      delivered_date: dateObj.toISOString()
    };

    const { error } = await supabase
      .from('orders')
      .update({ shipment_details: updatedDetails })
      .eq('id', orderId);

    if (error) {
      alert("Failed to update delivery date: " + error.message);
    } else {
      await fetchOrders();
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(prev => ({ ...prev, shipment_details: updatedDetails }));
      }
    }
  };

  const handleUpdateDeliveryCharge = async (orderId, currentCharge) => {
    const input = prompt("Set actual courier shipping charge (Rs.):", currentCharge || 40);
    if (input === null) return;
    const charge = parseFloat(input);
    if (isNaN(charge) || charge < 0) {
      alert("Please enter a valid shipping charge amount.");
      return;
    }

    const { error } = await supabase
      .from('orders')
      .update({ shiprocket_charge: charge })
      .eq('id', orderId);

    if (error) {
      alert("Failed to update delivery charge: " + error.message);
    } else {
      alert("Shipment delivery charge updated!");
      await fetchOrders();
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder(prev => ({ ...prev, shiprocket_charge: charge }));
      }
    }
  };

  // Inline editing handler for sellingPrice, baseCost, and deliveryCost inside Profit Breakdown Modal
  const handleSaveInlineEdit = async (orderId, field, value) => {
    setInlineEditingCell(null);
    const num = parseFloat(value);
    if (isNaN(num) || num < 0) return;

    let payload = {};
    if (field === 'sellingPrice') payload = { total_amount: num };
    else if (field === 'baseCost') payload = { manual_base_cost: num };
    else if (field === 'deliveryCost') payload = { shiprocket_charge: num };

    const { error } = await supabase.from('orders').update(payload).eq('id', orderId);
    if (error) {
      alert(`Failed to update ${field}: ` + error.message);
    } else {
      await fetchOrders();
    }
  };

  // SHIPROCKET API CALLS & ACTIONS
  const handleFetchCourierRates = async () => {
    setRateError('');
    setFetchingRates(true);
    setCourierRates([]);
    setSelectedCourier(null);

    const targetOrder = orders.find(o => o.id === shiprocketOrderId);
    if (!targetOrder || !targetOrder.pincode) {
      setRateError("Target order not found or missing delivery pincode.");
      setFetchingRates(false);
      return;
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const isCod = String(targetOrder?.payment_method || '').toLowerCase().includes('cod') || String(targetOrder?.payment_method || '').toLowerCase().includes('cash on delivery');

      const res = await fetch(`${API_BASE}/api/shipping-rates`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'get_rates',
          order_id: targetOrder.id,
          delivery_pincode: targetOrder.pincode,
          is_cod: isCod,
          weight: shiprocketWeight,
          length: shiprocketLength,
          width: shiprocketWidth,
          height: shiprocketHeight,
          pickup_date: shiprocketPickupDate
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch courier rates from Shiprocket.');

      const couriers = data.couriers || data.available_courier_companies || [];
      if (couriers.length > 0) {
        setCourierRates(couriers);
        setSelectedCourier(couriers[0]); // Select cheapest by default
      } else {
        setRateError('No couriers available for this delivery pincode.');
      }
    } catch (err) {
      setRateError(err.message || 'Server error while fetching courier rates.');
    } finally {
      setFetchingRates(false);
    }
  };

  const handleInitializeShipment = async () => {
    if (!selectedCourier) return;
    setShipmentError('');
    setInitializingShipment(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const res = await fetch(`${API_BASE}/api/shipping-rates`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'create_shipment',
          order_id: shiprocketOrderId,
          courier_id: selectedCourier.courier_company_id,
          courier_rate: selectedCourier.rate,
          pickup_date: shiprocketPickupDate,
          weight: shiprocketWeight,
          length: shiprocketLength,
          width: shiprocketWidth,
          height: shiprocketHeight
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to initialize Shiprocket shipment.');

      alert(`Shipment Initialized Successfully!\nAWB: ${data.shiprocket_awb}\nCourier: ${data.courier_name}\nCharge: Rs. ${data.rate || selectedCourier.rate}`);
      setShowShiprocketModal(false);
      await fetchOrders();

      if (selectedOrder && selectedOrder.id === shiprocketOrderId) {
        setSelectedOrder({
          ...selectedOrder,
          status: 'Shipped',
          shiprocket_awb: data.shiprocket_awb,
          shiprocket_courier_name: data.courier_name,
          shiprocket_charge: data.rate || selectedCourier.rate,
          shiprocket_status: 'AWB Assigned'
        });
      }
    } catch (err) {
      setShipmentError(err.message || 'Failed to complete shipment booking.');
    } finally {
      setInitializingShipment(false);
    }
  };

  const handleDownloadLabel = async (order) => {
    if (!order) return;
    setGeneratingLabel(true);

    try {
      const shipmentId = order.shiprocket_shipment_id || order.shipment_details?.create_order_response?.response?.shipment_id;
      const awb = order.shiprocket_awb;

      if (!shipmentId && !awb) {
        alert("No Shiprocket shipment or AWB found for this order.");
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const res = await fetch(`${API_BASE}/api/shipping-rates`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'generate_label', shipment_id: shipmentId, awb_code: awb })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate shipping label.');

      if (data.label_url) {
        window.open(data.label_url, '_blank');
      } else {
        alert("Label URL not returned by Shiprocket.");
      }
    } catch (err) {
      alert("Label Download Error: " + err.message);
    } finally {
      setGeneratingLabel(false);
    }
  };

  const handleDownloadManifest = async (order) => {
    if (!order) return;
    setGeneratingManifest(true);

    try {
      const shipmentId = order.shiprocket_shipment_id || order.shipment_details?.create_order_response?.response?.shipment_id;

      if (!shipmentId) {
        alert("No Shiprocket shipment ID found for this order.");
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const res = await fetch(`${API_BASE}/api/shipping-rates`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'generate_manifest', shipment_id: shipmentId })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate manifest.');

      if (data.manifest_url) {
        window.open(data.manifest_url, '_blank');
      } else {
        alert("Manifest URL not returned by Shiprocket.");
      }
    } catch (err) {
      alert("Manifest Download Error: " + err.message);
    } finally {
      setGeneratingManifest(false);
    }
  };

  const handleSyncShiprocketOrder = async (order) => {
    if (!order) return;
    setSyncingShipment(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const res = await fetch(`${API_BASE}/api/shipping-rates`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'sync_shipment', order_id: order.id })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to sync with Shiprocket.');

      const updatedOrder = data.order || {};
      alert(`Shiprocket Sync Complete!\nStatus: ${updatedOrder.shiprocket_status || 'Synced'}\nAWB: ${updatedOrder.shiprocket_awb || 'Pending'}\nCourier: ${updatedOrder.shiprocket_courier_name || 'N/A'}`);
      await fetchOrders();

      if (selectedOrder && selectedOrder.id === order.id) {
        setSelectedOrder(prev => ({
          ...prev,
          ...updatedOrder
        }));
      }
    } catch (err) {
      alert("Shiprocket Sync Error: " + err.message);
    } finally {
      setSyncingShipment(false);
    }
  };

  // ZIPYPOST API CALLS & ACTIONS
  const handleFetchZipyCourierRates = async () => {
    setZipyRateError('');
    setFetchingZipyRates(true);
    setZipypostCourierRates([]);
    setSelectedZipyCourier(null);

    const targetOrder = orders.find(o => o.id === zipypostOrderId);
    if (!targetOrder || !targetOrder.pincode) {
      setZipyRateError("Target order not found or missing delivery pincode.");
      setFetchingZipyRates(false);
      return;
    }

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const isCod = String(targetOrder?.payment_method || '').toLowerCase().includes('cod') ||
                    String(targetOrder?.payment_method || '').toLowerCase().includes('cash on delivery');

      const res = await fetch(`${API_BASE}/api/zipypost`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'get_rates',
          order_id: targetOrder.id,
          delivery_pincode: targetOrder.pincode,
          purchase_amount: targetOrder.total_amount || 500,
          is_cod: isCod,
          weight: zipypostWeight,
          length: zipypostLength,
          width: zipypostWidth,
          height: zipypostHeight
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to fetch courier rates from ZipyPost.');

      const couriers = data.couriers || [];
      if (couriers.length > 0) {
        setZipypostCourierRates(couriers);
        setSelectedZipyCourier(couriers[0]); // Select cheapest by default
      } else {
        setZipyRateError('No couriers available for this delivery pincode on ZipyPost.');
      }
    } catch (err) {
      setZipyRateError(err.message || 'Server error while fetching ZipyPost rates.');
    } finally {
      setFetchingZipyRates(false);
    }
  };

  const handleInitializeZipyShipment = async () => {
    if (!selectedZipyCourier) return;
    setZipyShipmentError('');
    setInitializingZipyShipment(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const res = await fetch(`${API_BASE}/api/zipypost`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'create_shipment',
          order_id: zipypostOrderId,
          courier_id: selectedZipyCourier.courier_id,
          mode_id: selectedZipyCourier.mode_id,
          courier_name: selectedZipyCourier.courier_name,
          courier_rate: selectedZipyCourier.rate,
          weight: zipypostWeight,
          length: zipypostLength,
          width: zipypostWidth,
          height: zipypostHeight
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to initialize ZipyPost shipment.');

      const bookedAwb = data.awb_number || data.awb;
      alert(`ZipyPost Shipment Booked Successfully!\nAWB: ${bookedAwb || 'Assigned'}\nCourier: ${data.courier_name}\nCharge: Rs. ${data.rate}`);
      setShowZipyPostModal(false);
      await fetchOrders();

      if (selectedOrder && selectedOrder.id === zipypostOrderId) {
        const updatedDetails = {
          ...(selectedOrder.shipment_details || {}),
          carrier: 'zipypost',
          zipypost_awb: bookedAwb,
          zipypost_courier_name: data.courier_name,
          zipypost_charge: data.rate,
          zipypost_status: 'AWB Assigned'
        };
        setSelectedOrder({
          ...selectedOrder,
          status: 'Shipped',
          shipment_details: updatedDetails,
          shiprocket_charge: data.rate,
          shiprocket_courier_name: `ZipyPost (${data.courier_name})`
        });
      }
    } catch (err) {
      setZipyShipmentError(err.message || 'Failed to complete ZipyPost booking.');
    } finally {
      setInitializingZipyShipment(false);
    }
  };

  const handleDownloadZipyLabel = async (order) => {
    if (!order) return;
    setGeneratingZipyLabel(true);

    try {
      const awb = order.shipment_details?.zipypost_awb || 
                  order.shipment_details?.zipypost_response?.RESULT?.awb ||
                  order.shipment_details?.zipypost_response?.result?.awb ||
                  order.zipypost_awb || 
                  order.shiprocket_awb;
      if (!awb) {
        alert("No ZipyPost AWB found for this order.");
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const res = await fetch(`${API_BASE}/api/zipypost`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'generate_label', awb_number: awb, order_id: order.id })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to generate ZipyPost shipping label.');

      if (data.label_url) {
        window.open(data.label_url, '_blank');
      } else {
        alert("Label URL was not returned by ZipyPost.");
      }
    } catch (err) {
      alert("ZipyPost Label Error: " + err.message);
    } finally {
      setGeneratingZipyLabel(false);
    }
  };

  const handleSyncZipyOrder = async (order) => {
    if (!order) return;
    setSyncingZipyShipment(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      const headers = {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const res = await fetch(`${API_BASE}/api/zipypost`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'sync_shipment', order_id: order.id })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to sync with ZipyPost.');

      const updatedOrder = data.order || {};
      alert(`ZipyPost Sync Complete!\nStatus: ${updatedOrder.zipypost_status || 'Synced'}\nAWB: ${updatedOrder.zipypost_awb || 'N/A'}\nCourier: ${updatedOrder.zipypost_courier_name || 'N/A'}`);
      await fetchOrders();

      if (selectedOrder && selectedOrder.id === order.id) {
        setSelectedOrder(prev => {
          if (!prev || prev.id !== order.id) return prev;
          return {
            ...prev,
            status: updatedOrder.status || prev.status,
            shipment_details: {
              ...(prev.shipment_details || {}),
              zipypost_status: updatedOrder.zipypost_status,
              zipypost_courier_name: updatedOrder.zipypost_courier_name
            }
          };
        });
      }
    } catch (err) {
      alert("ZipyPost Sync Error: " + err.message);
    } finally {
      setSyncingZipyShipment(false);
    }
  };

  // MANUAL / OFFLINE ORDER CREATION HANDLER
  const handleCreateManualOrder = async (e) => {
    e.preventDefault();
    if (!manualCustomerName || !manualSelectedProductId || !manualSellingPrice) {
      alert("Please fill in Customer Name, Product, and Selling Price.");
      return;
    }

    const cleanManualPhone = manualPhone.trim();
    const manualPhoneDigits = cleanManualPhone.replace(/\D/g, '');
    if (!cleanManualPhone || manualPhoneDigits.length < 10) {
      alert("Please enter a valid Phone Number (minimum 10 digits).");
      return;
    }

    setSavingManualOrder(true);
    try {
      const chosenProd = products.find(p => p.id === manualSelectedProductId);
      const prodName = chosenProd ? chosenProd.name : 'Attar Scent';
      const prodImg = chosenProd ? chosenProd.image : '/images/placeholder.jpg';

      const manualOrderId = `ORD-OFFLINE-${Date.now().toString().slice(-6)}`;
      const sellPrice = parseFloat(manualSellingPrice) || 0;
      const costKey = manualSelectedSize === '6ml' ? 'base_cost_6ml' : 'base_cost_3ml';
      const configuredProductCost = Number(chosenProd?.[costKey]);
      const defaultUnitCost = Number.isFinite(configuredProductCost) && chosenProd?.[costKey] != null
        ? configuredProductCost
        : (manualSelectedSize === '6ml' ? 156 : 100);
      const quantity = parseInt(manualQuantity) || 1;
      const baseCost = manualBaseCost !== '' && manualBaseCost != null
        ? parseFloat(manualBaseCost)
        : defaultUnitCost * quantity;
      const deliveryCharge = parseFloat(manualDeliveryCharge) || 0;

      const deliveryDateIso = manualStatus === 'Delivered' ? new Date().toISOString() : null;

      const orderPayload = {
        id: manualOrderId,
        customer_name: manualCustomerName.trim(),
        phone: cleanManualPhone,
        address: 'Hand Delivered / Offline Store Handover',
        city: 'Bareilly',
        state: 'Uttar Pradesh',
        pincode: '243001',
        payment_method: manualPaymentMethod,
        total_amount: sellPrice,
        status: manualStatus,
        shiprocket_charge: deliveryCharge,
        shiprocket_courier_name: 'Self Handover (Offline)',
        manual_base_cost: baseCost,
        shipment_details: deliveryDateIso ? {
          custom_delivery_date: deliveryDateIso,
          delivered_date: deliveryDateIso
        } : null,
        items: [
          {
            product_id: manualSelectedProductId,
            selectedSize: manualSelectedSize,
            quantity,
            price: sellPrice,
            product: {
              id: manualSelectedProductId,
              name: prodName,
              image: prodImg
            }
          }
        ]
      };

      const { error } = await supabase.from('orders').insert([orderPayload]);
      if (error) throw error;

      alert(`Manual order ${manualOrderId} saved successfully!`);
      setShowManualOrderModal(false);

      setManualCustomerName('');
      setManualPhone('');
      setManualSelectedProductId('');
      setManualSellingPrice('');
      setManualBaseCost('');
      setManualDeliveryCharge('0');

      await fetchOrders();
      await fetchFinancialSummary();
    } catch (err) {
      alert("Failed to create manual order: " + err.message);
    } finally {
      setSavingManualOrder(false);
    }
  };

  // PDF Financial Report Download Handler
  const handleDownloadSalesProfitReport = () => {
    try {
      const doc = new jsPDF();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.text("MAAZ OUD - SALES & PROFITABILITY REPORT", 14, 18);

      const isFiltered = Boolean(dashboardDateFilter && dashboardDateFilter !== 'all');
      const periodLabel = isFiltered
        ? (dashboardDateFilter === 'custom'
            ? `${dashboardCustomStart || 'Start'} to ${dashboardCustomEnd || 'End'}`
            : dashboardDateFilter.replace('_', ' ').toUpperCase())
        : 'All Time';

      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text(`Generated on: ${new Date().toLocaleString()} | Period: ${periodLabel} | Total Orders: ${dashboardNonCancelledOrders.length}`, 14, 25);
      doc.line(14, 28, 196, 28);

      // Section 1: Executive Overview Cards
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text(`1. Executive Summary (${periodLabel})`, 14, 36);

      const overviewData = [
        [isFiltered ? "Total Sales (Filtered Period)" : "Total Sales", `Rs. ${dashboardCalculatedSalesTotal.toLocaleString('en-IN')}`],
        ["Total Shipping / Delivery Cost", `Rs. ${dashboardCalculatedDeliveryTotal.toLocaleString('en-IN')}`],
        ["Total Net Profit", `Rs. ${dashboardCalculatedProfitTotal.toLocaleString('en-IN')}`]
      ];

      autoTable(doc, {
        startY: 40,
        head: [['Financial Metric', 'Value (INR)']],
        body: overviewData,
        theme: 'striped',
        headStyles: { fillColor: [140, 98, 57], textColor: [255, 255, 255] },
        styles: { fontSize: 9 }
      });

      // Section 2: Order-by-Order Net Profit Breakdown Table
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      const currentY = doc.lastAutoTable ? doc.lastAutoTable.finalY + 12 : 120;
      doc.text("2. Order-by-Order Profitability Ledger", 14, currentY);

      const tableRows = dashboardNonCancelledOrders.map(order => {
        const { baseCost, deliveryCost, hasDeliveryCost, sellingPrice, profit } = calculateOrderProfit(order, products);
        return [
          order.id,
          new Date(order.created_at).toLocaleDateString(),
          order.customer_name || 'N/A',
          String(order.payment_method || '').includes('Payment ID') ? 'Razorpay' : order.payment_method || 'COD',
          `Rs. ${sellingPrice}`,
          `Rs. ${baseCost}`,
          hasDeliveryCost ? `Rs. ${deliveryCost}` : 'Pending',
          hasDeliveryCost ? `Rs. ${profit}` : 'Pending'
        ];
      });

      autoTable(doc, {
        startY: currentY + 4,
        head: [['Order ID', 'Date', 'Customer', 'Payment', 'Selling Price', 'Base Cost', 'Freight Cost', 'Net Profit']],
        body: tableRows,
        theme: 'grid',
        headStyles: { fillColor: [30, 41, 59], textColor: [255, 255, 255] },
        styles: { fontSize: 8 },
        columnStyles: {
          4: { halign: 'right' },
          5: { halign: 'right' },
          6: { halign: 'right' },
          7: { halign: 'right', fontStyle: 'bold' }
        }
      });

      doc.save(`Maaz_Oud_Financial_Report_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (err) {
      alert("Failed to export PDF report: " + err.message);
    }
  };

  // PDF Delivered Orders Report Download Handler
  const handleDownloadDeliveredReport = (dateFilter = 'all', ledgerType = 'delivered') => {
    try {
      const isRto = ledgerType === 'rto';
      const sourceOrders = isRto ? allRtoDeliveredOrders : allDeliveredOrders;
      const filtered = isRto
        ? filterRtoDeliveredOrdersByDate(sourceOrders, dateFilter)
        : filterDeliveredOrdersByDate(sourceOrders, dateFilter);
      const totalRev = filtered.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);

      const doc = new jsPDF();
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);

      const labelMap = isRto
        ? {
            all: "ALL RTO DELIVERED ORDERS",
            today: "TODAY'S RTO DELIVERED ORDERS",
            yesterday: "YESTERDAY'S RTO DELIVERED ORDERS",
            last7days: "LAST 7 DAYS RTO DELIVERED ORDERS",
            thisMonth: "THIS MONTH RTO DELIVERED ORDERS"
          }
        : {
            all: "ALL DELIVERED ORDERS",
            today: "TODAY'S DELIVERED ORDERS",
            yesterday: "YESTERDAY'S DELIVERED ORDERS",
            last7days: "LAST 7 DAYS DELIVERED ORDERS",
            thisMonth: "THIS MONTH DELIVERED ORDERS"
          };

      doc.text(`MAAZ OUD - ${labelMap[dateFilter] || (isRto ? 'RTO DELIVERED ORDERS REPORT' : 'DELIVERED ORDERS REPORT')}`, 14, 18);

      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text(`Generated: ${new Date().toLocaleString()} | Filter: ${dateFilter.toUpperCase()} | Total Orders: ${filtered.length} | Revenue: Rs. ${totalRev.toFixed(2)}`, 14, 25);
      doc.line(14, 28, 196, 28);

      const tableRows = filtered.map(order => {
        const delDate = isRto ? getRtoDeliveredAt(order) : getOrderDeliveryDate(order);
        const itemsText = order.items ? order.items.map(i => `${i.product?.name || 'Attar'} (${i.selectedSize || '3ml'}) x${i.quantity}`).join(', ') : 'N/A';
        return [
          order.id,
          delDate ? delDate.toLocaleDateString() : 'Not recorded',
          order.customer_name || 'N/A',
          order.phone || '',
          itemsText,
          String(order.payment_method || '').includes('Payment ID') ? 'Razorpay' : order.payment_method || 'COD',
          `Rs. ${order.total_amount}`
        ];
      });

      autoTable(doc, {
        startY: 32,
        head: [['Order ID', isRto ? 'RTO Delivered Date' : 'Delivery Date', 'Customer', 'Phone', 'Items', 'Payment', 'Amount']],
        body: tableRows,
        theme: 'grid',
        headStyles: { fillColor: isRto ? [180, 83, 9] : [22, 101, 52], textColor: [255, 255, 255] },
        styles: { fontSize: 8 },
        columnStyles: {
          6: { halign: 'right', fontStyle: 'bold' }
        }
      });

      doc.save(`Maaz_Oud_${isRto ? 'RTO_' : ''}Delivered_Orders_${dateFilter}_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (err) {
      alert("Failed to export Delivered PDF report: " + err.message);
    }
  };

  // Content Handlers
  const handleAddBanner = async (e) => {
    e.preventDefault();
    if (editingBanner) {
      const { error } = await supabase.from('banners').update({
        title: newBanner.title,
        image: newBanner.image,
        link: newBanner.link
      }).eq('id', editingBanner.id);

      if (!error) {
        setEditingBanner(null);
        setNewBanner({ title: '', image: '', link: '' });
        setShowBannerForm(false);
        fetchBanners();
      } else alert("Error updating banner: " + error.message);
    } else {
      const { error } = await supabase.from('banners').insert([{
        title: newBanner.title,
        image: newBanner.image,
        link: newBanner.link
      }]);

      if (!error) {
        setNewBanner({ title: '', image: '', link: '' });
        setShowBannerForm(false);
        fetchBanners();
      } else alert("Error adding banner: " + error.message);
    }
  };

  const handleDeleteBanner = async (id) => {
    if (confirm("Delete this promotion banner?")) {
      const { error } = await supabase.from('banners').delete().eq('id', id);
      if (!error) fetchBanners();
      else alert("Error deleting: " + error.message);
    }
  };

  const handleAddBlog = async (e) => {
    e.preventDefault();
    const slug = newBlog.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

    if (editingBlog) {
      const { error } = await supabase.from('blogs').update({
        title: newBlog.title,
        slug,
        image: newBlog.image,
        content: newBlog.content,
        faqs: blogFaqs
      }).eq('id', editingBlog.id);

      if (!error) {
        setEditingBlog(null);
        setNewBlog({ title: '', image: '', content: '' });
        setBlogFaqs([]);
        setShowBlogForm(false);
        fetchBlogs();
      } else alert("Error updating blog: " + error.message);
    } else {
      const { error } = await supabase.from('blogs').insert([{
        title: newBlog.title,
        slug,
        image: newBlog.image,
        content: newBlog.content,
        faqs: blogFaqs
      }]);

      if (!error) {
        setNewBlog({ title: '', image: '', content: '' });
        setBlogFaqs([]);
        setShowBlogForm(false);
        fetchBlogs();
      } else alert("Error adding blog: " + error.message);
    }
  };

  const handleDeleteBlog = async (id) => {
    if (confirm("Delete this blog post?")) {
      const { error } = await supabase.from('blogs').delete().eq('id', id);
      if (!error) fetchBlogs();
      else alert("Error deleting: " + error.message);
    }
  };

  const handleAddTestimonial = async (e) => {
    e.preventDefault();
    if (editingTestimonial) {
      const { error } = await supabase.from('testimonials').update({
        name: newTestimonial.name,
        role: newTestimonial.role,
        text: newTestimonial.text,
        image: newTestimonial.image
      }).eq('id', editingTestimonial.id);

      if (!error) {
        setEditingTestimonial(null);
        setNewTestimonial({ name: '', role: '', text: '', image: '' });
        setShowTestimonialForm(false);
        fetchTestimonials();
      } else alert("Error updating testimonial: " + error.message);
    } else {
      const { error } = await supabase.from('testimonials').insert([{
        name: newTestimonial.name,
        role: newTestimonial.role,
        text: newTestimonial.text,
        image: newTestimonial.image
      }]);

      if (!error) {
        setNewTestimonial({ name: '', role: '', text: '', image: '' });
        setShowTestimonialForm(false);
        fetchTestimonials();
      } else alert("Error adding testimonial: " + error.message);
    }
  };

  const handleDeleteTestimonial = async (id) => {
    if (confirm("Delete this testimonial?")) {
      const { error } = await supabase.from('testimonials').delete().eq('id', id);
      if (!error) fetchTestimonials();
      else alert("Error deleting: " + error.message);
    }
  };

  // Financial & Order calculations
  // Financial & Order calculations
  const nonCancelledOrders = orders.filter(o => !['Cancelled', 'RTO'].includes(getOrderStatus(o)));
  const allDeliveredOrders = orders.filter(o => getOrderStatus(o) === 'Delivered');
  const allRtoOrders = orders.filter(o => getOrderStatus(o) === 'RTO');
  const allRtoDeliveredOrders = orders.filter(o => getOrderStatus(o) === 'RTO' && getRtoStage(o) === 'delivered');

  const rtoDeliveredCounts = {
    all: allRtoDeliveredOrders.length,
    today: filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'today').length,
    yesterday: filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'yesterday').length,
    last7days: filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'last7days').length,
    thisMonth: filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'thisMonth').length,
  };

  const rtoDeliveredRevenues = {
    all: filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'all').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
    today: filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'today').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
    yesterday: filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'yesterday').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
    last7days: filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'last7days').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
    thisMonth: filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'thisMonth').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
  };

  const orderStatusCounts = {
    All: orders.length,
    Processing: orders.filter(o => getOrderStatus(o) === 'Processing').length,
    Shipped: orders.filter(o => getOrderStatus(o) === 'Shipped' && !isOfdOrder(o)).length,
    OFD: orders.filter(o => isOfdOrder(o)).length,
    Delivered: allDeliveredOrders.length,
    Cancelled: orders.filter(o => getOrderStatus(o) === 'Cancelled').length,
    Exception: orders.filter(o => getOrderStatus(o) === 'Exception').length,
    RTO: allRtoOrders.length
  };

  const deliveredCounts = {
    all: allDeliveredOrders.length,
    today: filterDeliveredOrdersByDate(allDeliveredOrders, 'today').length,
    yesterday: filterDeliveredOrdersByDate(allDeliveredOrders, 'yesterday').length,
    last7days: filterDeliveredOrdersByDate(allDeliveredOrders, 'last7days').length,
    thisMonth: filterDeliveredOrdersByDate(allDeliveredOrders, 'thisMonth').length,
  };

  const deliveredRevenues = {
    all: filterDeliveredOrdersByDate(allDeliveredOrders, 'all').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
    today: filterDeliveredOrdersByDate(allDeliveredOrders, 'today').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
    yesterday: filterDeliveredOrdersByDate(allDeliveredOrders, 'yesterday').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
    last7days: filterDeliveredOrdersByDate(allDeliveredOrders, 'last7days').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
    thisMonth: filterDeliveredOrdersByDate(allDeliveredOrders, 'thisMonth').reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0),
  };

  const calculatedSalesTotal = Number(nonCancelledOrders.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0).toFixed(2));

  const calculatedDeliveryTotal = Number(nonCancelledOrders.reduce((sum, o) => {
    const { deliveryCost, hasDeliveryCost } = calculateOrderProfit(o, products);
    return sum + (hasDeliveryCost ? deliveryCost : 0);
  }, 0).toFixed(2));

  const calculatedProfitTotal = Number(nonCancelledOrders.reduce((sum, o) => {
    const { profit, hasDeliveryCost } = calculateOrderProfit(o, products);
    return sum + (hasDeliveryCost ? profit : 0);
  }, 0).toFixed(2));

  // 🔔 Trigger delivery notification toasts for today's delivered orders whenever admin is opened
  useEffect(() => {
    if (hasTriggeredDeliveryToasts.current) return;
    if (!orders || orders.length === 0) return;

    const normalDeliveredToday = filterDeliveredOrdersByDate(allDeliveredOrders, 'today');
    const rtoDeliveredToday = filterRtoDeliveredOrdersByDate(allRtoDeliveredOrders, 'today');

    if (normalDeliveredToday.length > 0 || rtoDeliveredToday.length > 0) {
      hasTriggeredDeliveryToasts.current = true;
      const initialToasts = [
        ...normalDeliveredToday.map((order, idx) => ({
          id: `norm-del-${order.id}-${idx}`,
          type: 'normal',
          order
        })),
        ...rtoDeliveredToday.map((order, idx) => ({
          id: `rto-del-${order.id}-${idx}`,
          type: 'rto',
          order
        }))
      ];
      setDeliveryToasts(initialToasts);
    }
  }, [orders, allDeliveredOrders, allRtoDeliveredOrders]);

  const handleDismissDeliveryToast = (toastId) => {
    setDeliveryToasts(prev => prev.filter(t => t.id !== toastId));
  };

  // Exposed helper for testing delivery toasts anytime in console
  useEffect(() => {
    window.__triggerDeliveryToasts = (customOrders = null) => {
      const ordersToUse = customOrders || orders;
      const sampleNormal = ordersToUse.filter(o => getOrderStatus(o) === 'Delivered').slice(0, 3);
      const sampleRto = ordersToUse.filter(o => getOrderStatus(o) === 'RTO').slice(0, 2);
      const testList = [
        ...sampleNormal.map((order, idx) => ({ id: `test-norm-${order.id || idx}-${Date.now() + idx}`, type: 'normal', order })),
        ...sampleRto.map((order, idx) => ({ id: `test-rto-${order.id || idx}-${Date.now() + idx}`, type: 'rto', order }))
      ];
      setDeliveryToasts(testList);
    };
  }, [orders]);

  // Dashboard date-filtered orders and calculations
  const isDashboardDateFiltered = dashboardDateFilter && dashboardDateFilter !== 'all';
  const dashboardOrders = isDashboardDateFiltered 
    ? orders.filter(o => isOrderInDateRange(o, dashboardDateFilter, dashboardCustomStart, dashboardCustomEnd))
    : orders;
  const dashboardAdCampaigns = isDashboardDateFiltered
    ? adCampaigns.filter(c => isCampaignInDateRange(c, dashboardDateFilter, dashboardCustomStart, dashboardCustomEnd))
    : adCampaigns;
  const dashboardNonCancelledOrders = dashboardOrders.filter(o => !['Cancelled', 'RTO'].includes(getOrderStatus(o)));
  const dashboardShipmentOrders = dashboardOrders.filter(o => getOrderStatus(o) !== 'Cancelled');
  const getDashboardShipmentCost = (order) => {
    if (isRtoOrder(order)) {
      const awb = String(order.shipment_details?.zipypost_awb || order.zipypost_awb || '').trim().toUpperCase();
      const ledger = awb ? financialSummary?.zipypost?.rto_charges_by_awb?.[awb] : null;
      if (ledger?.net_charge !== null && ledger?.net_charge !== undefined && Number.isFinite(Number(ledger.net_charge))) {
        return Number(ledger.net_charge);
      }
    }
    const { deliveryCost, hasDeliveryCost } = calculateOrderProfit(order, products);
    return hasDeliveryCost ? deliveryCost : 0;
  };
  const dashboardDeliveredOrders = dashboardOrders.filter(o => getOrderStatus(o) === 'Delivered');

  const dashboardOrderStatusCounts = {
    All: dashboardOrders.length,
    Processing: dashboardOrders.filter(o => getOrderStatus(o) === 'Processing').length,
    Shipped: dashboardOrders.filter(o => getOrderStatus(o) === 'Shipped' && !isOfdOrder(o)).length,
    OFD: dashboardOrders.filter(o => isOfdOrder(o)).length,
    Delivered: dashboardDeliveredOrders.length,
    Cancelled: dashboardOrders.filter(o => getOrderStatus(o) === 'Cancelled').length,
    Exception: dashboardOrders.filter(o => getOrderStatus(o) === 'Exception').length,
    RTO: dashboardOrders.filter(o => getOrderStatus(o) === 'RTO').length
  };

  const dashboardCalculatedSalesTotal = Number(dashboardNonCancelledOrders.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0).toFixed(2));
  const dashboardCalculatedDeliveryTotal = Number(dashboardShipmentOrders.reduce((sum, order) => {
    return sum + getDashboardShipmentCost(order);
  }, 0).toFixed(2));
  const dashboardCalculatedProfitTotal = Number(dashboardShipmentOrders.reduce((sum, o) => {
    if (isRtoOrder(o)) {
      return sum - getDashboardShipmentCost(o);
    }
    const { profit, hasDeliveryCost } = calculateOrderProfit(o, products);
    return sum + (hasDeliveryCost ? profit : 0);
  }, 0).toFixed(2));

  const orderRepeatMap = useMemo(() => getCustomerOrderStats(orders), [orders]);

  const filteredOrders = orders.filter(order => {
    const query = String(orderSearchQuery || '').toLowerCase().trim();
    const matchesSearch = String(order.id || '').toLowerCase().includes(query) ||
      String(order.customer_name || '').toLowerCase().includes(query) ||
      String(order.phone || '').includes(query) ||
      (query === 'repeat' && orderRepeatMap.get(String(order.id))?.isRepeat);
    const matchesStatus = orderStatusFilter === 'All' || getOrderStatus(order) === orderStatusFilter;

    if (!matchesSearch || !matchesStatus) return false;

    if (orderStatusFilter === 'Delivered' && orderDeliveredSubFilter !== 'all') {
      const deliveredInSubFilter = filterDeliveredOrdersByDate([order], orderDeliveredSubFilter);
      if (deliveredInSubFilter.length === 0) return false;
    }

    return true;
  });

  const orderStatusFilters = ['All', 'Processing', 'Shipped', 'Delivered', 'Exception', 'RTO', 'Cancelled'];

  if (authLoading && !user) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-stone-50 font-sans">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-2 border-stone-300 border-t-[#8c6239] rounded-full animate-spin"></div>
          <span className="text-xs text-stone-400 uppercase tracking-widest">Checking authorization...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        authLoading={authLoading}
        user={user}
        authError={authError}
        authSuccessMsg={authSuccessMsg}
        loginStep={loginStep}
        setLoginStep={setLoginStep}
        loginEmail={loginEmail}
        setLoginEmail={setLoginEmail}
        loginOtp={loginOtp}
        setLoginOtp={setLoginOtp}
        handleSendOtp={handleSendOtp}
        handleVerifyOtp={handleVerifyOtp}
        setAuthError={setAuthError}
        setAuthSuccessMsg={setAuthSuccessMsg}
      />
    );
  }

  return (
    <div className="flex h-screen bg-stone-50 text-stone-900 overflow-hidden font-sans">

      {/* Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        handleLogout={handleLogout}
        mobileMenuOpen={mobileMenuOpen}
        setMobileMenuOpen={setMobileMenuOpen}
        leadsCount={leads.filter(l => l.status === 'pending').length}
      />

      {/* Main Content Area */}
      <div
        onScroll={handleMainScroll}
        className="flex-1 overflow-y-auto flex flex-col"
      >

        {/* Header */}
        <Header
          activeTab={activeTab}
          user={user}
          mobileMenuOpen={mobileMenuOpen}
          setMobileMenuOpen={setMobileMenuOpen}
          isVisible={headerVisible || mobileMenuOpen}
        />

        {/* Loading Spinner */}
        {dbLoading ? (
          <div className="grow flex items-center justify-center bg-stone-50">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-stone-300 border-t-[#8c6239] rounded-full animate-spin"></div>
              <span className="text-xs text-stone-400 uppercase tracking-widest">Loading Database...</span>
            </div>
          </div>
        ) : (
          <main className="grow p-3 sm:p-6 lg:p-8">
            {activeTab === 'dashboard' && (
              <DashboardView
                activeTab={activeTab}
                handleDownloadSalesProfitReport={handleDownloadSalesProfitReport}
                orderStatusCounts={dashboardOrderStatusCounts}
                setDeliveredDateFilter={setDeliveredDateFilter}
                setShowDeliveredListModal={setShowDeliveredListModal}
                deliveredCounts={deliveredCounts}
                deliveredCountsToday={deliveredCounts.today}
                calculatedSalesTotal={dashboardCalculatedSalesTotal}
                setShowSalesListModal={setShowSalesListModal}
                calculatedDeliveryTotal={dashboardCalculatedDeliveryTotal}
                setShowProfitListModal={setShowProfitListModal}
                setProfitListModalMode={setProfitListModalMode}
                calculatedProfitTotal={dashboardCalculatedProfitTotal}
                financialSummary={financialSummary}
                loadingFinancials={loadingFinancials}
                refreshAdminData={fetchDatabaseData}
                setShowFinancialModal={setShowFinancialModal}
                onSyncZipyOrders={handleManualAutoZipySync}
                syncingZipyOrders={syncingAutoZipyOrders}
                setShowManualOrderModal={setShowManualOrderModal}
                products={products}
                orders={dashboardOrders}
                setOrders={setOrders}
                allOrders={orders}
                setSelectedOrder={setSelectedOrder}
        orderRepeatMap={orderRepeatMap}
                dashboardDeliveredFilter={dashboardDeliveredFilter}
                setDashboardDeliveredFilter={setDashboardDeliveredFilter}
                filterDeliveredOrdersByDate={filterDeliveredOrdersByDate}
                allDeliveredOrders={allDeliveredOrders}
                deliveredRevenues={deliveredRevenues}
                getOrderDeliveryDate={getOrderDeliveryDate}
                dashboardDateFilter={dashboardDateFilter}
                setDashboardDateFilter={setDashboardDateFilter}
                dashboardCustomStart={dashboardCustomStart}
                setDashboardCustomStart={setDashboardCustomStart}
                dashboardCustomEnd={dashboardCustomEnd}
                setDashboardCustomEnd={setDashboardCustomEnd}
                setShowAdsModal={setShowAdsModal}
                adCampaigns={dashboardAdCampaigns}
              />
            )}

            {activeTab === 'categories' && (
              <CategoriesView
                activeTab={activeTab}
                categories={categories}
                showCategoryForm={showCategoryForm}
                setShowCategoryForm={setShowCategoryForm}
                editingCategory={editingCategory}
                setEditingCategory={setEditingCategory}
                newCategory={newCategory}
                setNewCategory={setNewCategory}
                uploading={uploading}
                handleImageUpload={handleImageUpload}
                handleAddCategory={handleAddCategory}
                products={products}
                setSelectedCategoryDetails={setSelectedCategoryDetails}
                handleDeleteCategory={handleDeleteCategory}
                selectedCategoryDetails={selectedCategoryDetails}
                handleToggleProductCategory={handleToggleProductCategory}
              />
            )}

            {activeTab === 'products' && (
              <ProductsView
                activeTab={activeTab}
                products={products}
                showProductForm={showProductForm}
                setShowProductForm={setShowProductForm}
                editingProduct={editingProduct}
                setEditingProduct={setEditingProduct}
                newProduct={newProduct}
                setNewProduct={setNewProduct}
                handleAddProduct={handleAddProduct}
                savingProduct={savingProduct}
                categories={categories}
                uploading={uploading}
                uploadingVideo={uploadingVideo}
                handleImageUpload={handleImageUpload}
                handleVideoUpload={handleVideoUpload}
                handleImageDelete={handleImageDelete}
                handleToggleStock={handleToggleStock}
                handleDeleteProduct={handleDeleteProduct}
                handleUpdateSequenceOrder={handleUpdateSequenceOrder}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersView
                activeTab={activeTab}
                filteredOrders={filteredOrders}
                orders={orders}
                orderRepeatMap={orderRepeatMap}
                setShowManualOrderModal={setShowManualOrderModal}
                orderSearchQuery={orderSearchQuery}
                setOrderSearchQuery={setOrderSearchQuery}
                orderStatusFilters={orderStatusFilters}
                orderStatusFilter={orderStatusFilter}
                setOrderStatusFilter={setOrderStatusFilter}
                orderStatusCounts={orderStatusCounts}
                deliveredCounts={deliveredCounts}
                orderDeliveredSubFilter={orderDeliveredSubFilter}
                setOrderDeliveredSubFilter={setOrderDeliveredSubFilter}
                setSelectedOrder={setSelectedOrder}
                sentMessages={sentMessages}
                requestOrderStatusUpdate={requestOrderStatusUpdate}
              />
            )}

            {activeTab === 'expenses' && (
              <ExpensesView
                expenses={expenses}
                loading={expensesLoading}
                tableMissing={expensesTableMissing}
                error={expensesError}
                onRefresh={fetchExpenses}
                onSave={saveExpense}
                onDelete={deleteExpense}
              />
            )}

            {activeTab === 'leads' && (
              <LeadsView
                activeTab={activeTab}
                leads={leads}
                leadsLoading={leadsLoading}
                fetchLeads={fetchLeads}
                updateLeadStatus={updateLeadStatus}
                deleteLead={deleteLead}
                tableMissing={leadsTableMissing}
              />
            )}

            {activeTab === 'banners' && (
              <BannersView
                activeTab={activeTab}
                banners={banners}
                editingBanner={editingBanner}
                setEditingBanner={setEditingBanner}
                newBanner={newBanner}
                setNewBanner={setNewBanner}
                showBannerForm={showBannerForm}
                setShowBannerForm={setShowBannerForm}
                handleAddBanner={handleAddBanner}
                uploading={uploading}
                handleImageUpload={handleImageUpload}
                handleDeleteBanner={handleDeleteBanner}
              />
            )}

            {activeTab === 'blogs' && (
              <BlogsView
                activeTab={activeTab}
                blogs={blogs}
                editingBlog={editingBlog}
                setEditingBlog={setEditingBlog}
                newBlog={newBlog}
                setNewBlog={setNewBlog}
                blogFaqs={blogFaqs}
                setBlogFaqs={setBlogFaqs}
                showBlogForm={showBlogForm}
                setShowBlogForm={setShowBlogForm}
                handleAddBlog={handleAddBlog}
                uploading={uploading}
                handleImageUpload={handleImageUpload}
                handleDeleteBlog={handleDeleteBlog}
              />
            )}

            {activeTab === 'testimonials' && (
              <TestimonialsView
                activeTab={activeTab}
                testimonials={testimonials}
                editingTestimonial={editingTestimonial}
                setEditingTestimonial={setEditingTestimonial}
                newTestimonial={newTestimonial}
                setNewTestimonial={setNewTestimonial}
                showTestimonialForm={showTestimonialForm}
                setShowTestimonialForm={setShowTestimonialForm}
                handleAddTestimonial={handleAddTestimonial}
                handleDeleteTestimonial={handleDeleteTestimonial}
                uploading={uploading}
                handleImageUpload={handleImageUpload}
              />
            )}
          </main>
        )}
      </div>

      {/* Modals */}
      <OrderDetailsModal
        selectedOrder={selectedOrder}
        setSelectedOrder={setSelectedOrder}
        orderRepeatMap={orderRepeatMap}
        products={products}
        fetchProducts={fetchProducts}
        getOrderDeliveryDate={getOrderDeliveryDate}
        handleUpdateDeliveryDate={handleUpdateDeliveryDate}
        markMessageAsSent={markMessageAsSent}
        sentMessages={sentMessages}
        handleUpdateDeliveryCharge={handleUpdateDeliveryCharge}
        handleDownloadLabel={handleDownloadLabel}
        handleDownloadManifest={handleDownloadManifest}
        handleSyncShiprocketOrder={handleSyncShiprocketOrder}
        generatingLabel={generatingLabel}
        generatingManifest={generatingManifest}
        syncingShipment={syncingShipment}
        requestOrderStatusUpdate={requestOrderStatusUpdate}
        fetchOrders={fetchOrders}
        setShiprocketOrderId={setShiprocketOrderId}
        setCourierRates={setCourierRates}
        setSelectedCourier={setSelectedCourier}
        setRateError={setRateError}
        setShipmentError={setShipmentError}
        setShiprocketWeight={setShiprocketWeight}
        setShiprocketLength={setShiprocketLength}
        setShiprocketWidth={setShiprocketWidth}
        setShiprocketHeight={setShiprocketHeight}
        setShowShiprocketModal={setShowShiprocketModal}
        pendingStatusUpdate={pendingStatusUpdate}
        setPendingStatusUpdate={setPendingStatusUpdate}
        confirmOrderStatusUpdate={confirmOrderStatusUpdate}
        setShowZipyPostModal={setShowZipyPostModal}
        setZipypostOrderId={setZipypostOrderId}
        setZipypostCourierRates={setZipypostCourierRates}
        setSelectedZipyCourier={setSelectedZipyCourier}
        setZipyRateError={setZipyRateError}
        setZipyShipmentError={setZipyShipmentError}
        setZipypostWeight={setZipypostWeight}
        setZipypostLength={setZipypostLength}
        setZipypostWidth={setZipypostWidth}
        setZipypostHeight={setZipypostHeight}
        handleDownloadZipyLabel={handleDownloadZipyLabel}
        handleSyncZipyOrder={handleSyncZipyOrder}
        generatingZipyLabel={generatingZipyLabel}
        syncingZipyShipment={syncingZipyShipment}
      />

      <ShiprocketModal
        showShiprocketModal={showShiprocketModal}
        setShowShiprocketModal={setShowShiprocketModal}
        shiprocketOrderId={shiprocketOrderId}
        shiprocketWeight={shiprocketWeight}
        setShiprocketWeight={setShiprocketWeight}
        shiprocketLength={shiprocketLength}
        setShiprocketLength={setShiprocketLength}
        shiprocketWidth={shiprocketWidth}
        setShiprocketWidth={setShiprocketWidth}
        shiprocketHeight={shiprocketHeight}
        setShiprocketHeight={setShiprocketHeight}
        shiprocketPickupDate={shiprocketPickupDate}
        setShiprocketPickupDate={setShiprocketPickupDate}
        courierRates={courierRates}
        fetchingRates={fetchingRates}
        rateError={rateError}
        shipmentError={shipmentError}
        selectedCourier={selectedCourier}
        setSelectedCourier={setSelectedCourier}
        initializingShipment={initializingShipment}
        handleFetchCourierRates={handleFetchCourierRates}
        handleInitializeShipment={handleInitializeShipment}
      />

      <ZipyPostModal
        showZipyPostModal={showZipyPostModal}
        setShowZipyPostModal={setShowZipyPostModal}
        zipypostOrderId={zipypostOrderId}
        zipypostWeight={zipypostWeight}
        setZipypostWeight={setZipypostWeight}
        zipypostLength={zipypostLength}
        setZipypostLength={setZipypostLength}
        zipypostWidth={zipypostWidth}
        setZipypostWidth={setZipypostWidth}
        zipypostHeight={zipypostHeight}
        setZipypostHeight={setZipypostHeight}
        zipypostCourierRates={zipypostCourierRates}
        fetchingZipyRates={fetchingZipyRates}
        zipyRateError={zipyRateError}
        zipyShipmentError={zipyShipmentError}
        selectedZipyCourier={selectedZipyCourier}
        setSelectedZipyCourier={setSelectedZipyCourier}
        initializingZipyShipment={initializingZipyShipment}
        handleFetchZipyCourierRates={handleFetchZipyCourierRates}
        handleInitializeZipyShipment={handleInitializeZipyShipment}
      />

      <SalesListModal
        showSalesListModal={showSalesListModal}
        setShowSalesListModal={setShowSalesListModal}
        nonCancelledOrders={dashboardNonCancelledOrders}
        calculatedSalesTotal={dashboardCalculatedSalesTotal}
      />

      <ProfitListModal
        showProfitListModal={showProfitListModal}
        setShowProfitListModal={setShowProfitListModal}
        mode={profitListModalMode}
        nonCancelledOrders={dashboardNonCancelledOrders}
        shipmentOrders={dashboardShipmentOrders}
        products={products}
        financialSummary={financialSummary}
        calculatedSalesTotal={dashboardCalculatedSalesTotal}
        calculatedDeliveryTotal={dashboardCalculatedDeliveryTotal}
        calculatedProfitTotal={dashboardCalculatedProfitTotal}
        adCampaigns={dashboardAdCampaigns}
        inlineEditingCell={inlineEditingCell}
        setInlineEditingCell={setInlineEditingCell}
        inlineEditValue={inlineEditValue}
        setInlineEditValue={setInlineEditValue}
        handleSaveInlineEdit={handleSaveInlineEdit}
      />

      <DeliveredListModal
        showDeliveredListModal={showDeliveredListModal}
        setShowDeliveredListModal={setShowDeliveredListModal}
        deliveredDateFilter={deliveredDateFilter}
        setDeliveredDateFilter={setDeliveredDateFilter}
        deliveredSearchQuery={deliveredSearchQuery}
        setDeliveredSearchQuery={setDeliveredSearchQuery}
        deliveredCounts={deliveredCounts}
        deliveredRevenues={deliveredRevenues}
        allDeliveredOrders={allDeliveredOrders}
        allRtoDeliveredOrders={allRtoDeliveredOrders}
        rtoDeliveredCounts={rtoDeliveredCounts}
        rtoDeliveredRevenues={rtoDeliveredRevenues}
        filterDeliveredOrdersByDate={filterDeliveredOrdersByDate}
        getOrderDeliveryDate={getOrderDeliveryDate}
        handleDownloadDeliveredReport={handleDownloadDeliveredReport}
        setSelectedOrder={setSelectedOrder}
        orderRepeatMap={orderRepeatMap}
      />

      <FinancialModal
        showFinancialModal={showFinancialModal}
        setShowFinancialModal={setShowFinancialModal}
        financialSummary={financialSummary}
        fetchFinancialSummary={fetchFinancialSummary}
        loadingFinancials={loadingFinancials}
      />

      <ManualOrderModal
        showManualOrderModal={showManualOrderModal}
        setShowManualOrderModal={setShowManualOrderModal}
        manualCustomerName={manualCustomerName}
        setManualCustomerName={setManualCustomerName}
        manualPhone={manualPhone}
        setManualPhone={setManualPhone}
        manualSelectedProductId={manualSelectedProductId}
        setManualSelectedProductId={setManualSelectedProductId}
        manualSelectedSize={manualSelectedSize}
        setManualSelectedSize={setManualSelectedSize}
        manualQuantity={manualQuantity}
        setManualQuantity={setManualQuantity}
        manualSellingPrice={manualSellingPrice}
        setManualSellingPrice={setManualSellingPrice}
        manualBaseCost={manualBaseCost}
        setManualBaseCost={setManualBaseCost}
        manualPaymentMethod={manualPaymentMethod}
        setManualPaymentMethod={setManualPaymentMethod}
        manualStatus={manualStatus}
        setManualStatus={setManualStatus}
        manualDeliveryCharge={manualDeliveryCharge}
        setManualDeliveryCharge={setManualDeliveryCharge}
        savingManualOrder={savingManualOrder}
        products={products}
        handleCreateManualOrder={handleCreateManualOrder}
      />

      {showAdsModal && (
        <AdsManagerModal
          showAdsModal={showAdsModal}
          setShowAdsModal={setShowAdsModal}
          adCampaigns={adCampaigns}
          saveAdCampaign={saveAdCampaign}
          deleteAdCampaign={deleteAdCampaign}
          orders={orders}
          products={products}
          financialSummary={financialSummary}
        />
      )}

      {/* 🚚 Custom Delivery Notification Toasts (Normal top-right, RTO top-left, 5s auto-dismiss) */}
      <DeliveryNotificationToasts
        toasts={deliveryToasts}
        onDismiss={handleDismissDeliveryToast}
        onSelectOrder={setSelectedOrder}
      />

      {/* Gemini AI Business & Database Copilot */}
      <AdminChatbot user={user} />
    </div>
  );
}
