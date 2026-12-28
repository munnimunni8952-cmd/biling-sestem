/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { 
  QrCode, Settings, Printer, Download, ExternalLink, Check, Lock, DollarSign, ShoppingBag, X, Clock
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import { initializeApp, getApps } from 'firebase/app';
import { getDatabase, ref, onValue, set } from 'firebase/database';

const firebaseConfig = {
  apiKey: "AIzaSyDkLcUHt4-RkEEBZBKE7WLdSuAV_lXbuco",
  authDomain: "school-18791.firebaseapp.com",
  databaseURL: "https://school-18791-default-rtdb.firebaseio.com",
  projectId: "school-18791",
  storageBucket: "school-18791.firebasestorage.app",
  messagingSenderId: "931859123897",
  appId: "1:931859123897:web:1810d960ed41f2ba8ad568"
};

let db: any = null;
let isFirebaseConnected = false;
try {
  const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];
  db = getDatabase(app);
  isFirebaseConnected = true;
} catch (e) {
  console.warn("Firebase initialization failed, using local storage fallback", e);
}

export interface OrderItem {
  id: string;
  name: string;
  qty: number;
  price: number;
  isVeg: boolean;
  note?: string;
}

export interface Order {
  orderId: string;
  tableNumber: number;
  items: OrderItem[];
  subtotal: number;
  gst: number;
  grandTotal: number;
  paymentMethod: 'upi' | 'counter';
  paymentStatus: 'pending' | 'paid';
  utrRef?: string;
  status: 'new' | 'preparing' | 'ready' | 'completed';
  createdAt: number;
}

export interface RestaurantSettings {
  restaurantName: string;
  address: string;
  phone: string;
  upiId: string;
  payeeName: string;
  totalTables: number;
  adminPin: string;
}

const DEFAULT_SETTINGS: RestaurantSettings = {
  restaurantName: 'SpiceRoute Fine Dining & Bar',
  address: '124 Heritage Avenue, Grand Boulevard, New Delhi',
  phone: '+91 98765 43210',
  upiId: 'spiceroute@ybl',
  payeeName: 'SpiceRoute Hospitality',
  totalTables: 12,
  adminPin: '1234'
};

export function generateUpiLink(upiId: string, payeeName: string, amount: number, note: string): string {
  const cleanUpi = upiId || 'restaurant@upi';
  const cleanPayee = encodeURIComponent(payeeName || 'Restaurant');
  const cleanAmount = amount.toFixed(2);
  const cleanNote = encodeURIComponent(note || 'Table Bill Payment');
  return `upi://pay?pa=${cleanUpi}&pn=${cleanPayee}&am=${cleanAmount}&cu=INR&tn=${cleanNote}`;
}

export default function AdminApp() {
  const [settings, setSettings] = useState<RestaurantSettings>(() => {
    const saved = localStorage.getItem('sr_settings');
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });

  const [orders, setOrders] = useState<Order[]>(() => {
    const saved = localStorage.getItem('sr_orders');
    return saved ? JSON.parse(saved) : [];
  });

  const [connectionStatus, setConnectionStatus] = useState<'live' | 'local'>(isFirebaseConnected ? 'live' : 'local');
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<boolean>(false);

  const [printModalOrder, setPrintModalOrder] = useState<Order | null>(null);
  const [receiptWidth, setReceiptWidth] = useState<'80' | '58'>('80');
  const [showUpiOnBill, setShowUpiOnBill] = useState<boolean>(true);

  const channelRef = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    try {
      channelRef.current = new BroadcastChannel('spiceroute_sync');
      channelRef.current.onmessage = (event) => {
        if (event.data && event.data.type === 'ORDERS_UPDATE') {
          setOrders(event.data.orders);
        }
        if (event.data && event.data.type === 'SETTINGS_UPDATE') {
          setSettings(event.data.settings);
        }
      };
    } catch (e) {
      console.warn("BroadcastChannel not supported");
    }

    if (db && isFirebaseConnected) {
      const ordersRef = ref(db, 'restaurant_orders');
      const unsubOrders = onValue(ordersRef, (snapshot) => {
        const val = snapshot.val();
        if (val) {
          const list: Order[] = Object.keys(val).map(k => ({ ...val[k], orderId: val[k].orderId || k }));
          list.sort((a, b) => b.createdAt - a.createdAt);
          setOrders(list);
          localStorage.setItem('sr_orders', JSON.stringify(list));
          setConnectionStatus('live');
        } else {
          setOrders([]);
        }
      }, (error) => {
        console.warn("Firebase orders read error", error);
        setConnectionStatus('local');
      });

      const settingsRef = ref(db, 'restaurant_settings');
      const unsubSettings = onValue(settingsRef, (snapshot) => {
        const val = snapshot.val();
        if (val) {
          setSettings(val);
          localStorage.setItem('sr_settings', JSON.stringify(val));
        }
      });

      return () => {
        unsubOrders();
        unsubSettings();
        if (channelRef.current) channelRef.current.close();
      };
    }
  }, []);

  const cleanObject = (obj: any): any => {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(cleanObject);
    const cleaned: any = {};
    Object.keys(obj).forEach(key => {
      if (obj[key] !== undefined) {
        cleaned[key] = cleanObject(obj[key]);
      }
    });
    return cleaned;
  };

  const persistOrders = (newOrders: Order[]) => {
    setOrders(newOrders);
    localStorage.setItem('sr_orders', JSON.stringify(newOrders));
    if (channelRef.current) {
      channelRef.current.postMessage({ type: 'ORDERS_UPDATE', orders: newOrders });
    }
    if (db && isFirebaseConnected) {
      const ordersObj: Record<string, Order> = {};
      newOrders.forEach(o => {
        ordersObj[o.orderId] = o;
      });
      set(ref(db, 'restaurant_orders'), cleanObject(ordersObj)).catch(err => console.error("Firebase sync error", err));
    }
  };

  const persistSettings = (newSettings: RestaurantSettings) => {
    setSettings(newSettings);
    localStorage.setItem('sr_settings', JSON.stringify(newSettings));
    if (channelRef.current) {
      channelRef.current.postMessage({ type: 'SETTINGS_UPDATE', settings: newSettings });
    }
    if (db && isFirebaseConnected) {
      set(ref(db, 'restaurant_settings'), cleanObject(newSettings)).catch(err => console.error("Firebase settings error", err));
    }
  };

  const togglePaymentStatus = (orderId: string) => {
    const updated: Order[] = orders.map(o => {
      if (o.orderId === orderId) {
        const nextStatus: 'paid' | 'pending' = o.paymentStatus === 'paid' ? 'pending' : 'paid';
        return { ...o, paymentStatus: nextStatus };
      }
      return o;
    });
    persistOrders(updated);
  };

  const handlePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === (settings.adminPin || '1234')) {
      setIsAuthenticated(true);
      setPinError(false);
    } else {
      setPinError(true);
    }
  };

  const todayOrdersCount = orders.length;
  const paidRevenue = orders.filter(o => o.paymentStatus === 'paid').reduce((sum, o) => sum + o.grandTotal, 0);
  const pendingRevenue = orders.filter(o => o.paymentStatus === 'pending').reduce((sum, o) => sum + o.grandTotal, 0);

  // PIN Login Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-950 text-white flex items-center justify-center p-4 font-sans">
        <div className="bg-gray-900 border border-gray-800 p-8 rounded-3xl max-w-md w-full shadow-2xl text-center">
          <div className="w-16 h-16 bg-orange-600/20 border border-orange-500/30 text-orange-400 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold">Admin & Billing Hub</h2>
          <p className="text-xs text-gray-400 mt-1">Enter owner PIN to access dashboard (Default PIN: 1234)</p>

          <form onSubmit={handlePinSubmit} className="mt-6 space-y-4">
            <input
              type="password"
              maxLength={6}
              placeholder="Enter 4-digit PIN"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              className="w-full text-center px-4 py-3 bg-gray-950 border border-gray-800 rounded-2xl text-2xl font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            {pinError && <p className="text-xs text-rose-500 font-semibold">Incorrect PIN. Please try again.</p>}
            <button
              type="submit"
              className="w-full bg-orange-600 hover:bg-orange-500 text-white font-bold py-3.5 rounded-2xl shadow-lg shadow-orange-600/30 transition text-sm"
            >
              Unlock Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFDF9] text-[#1F2937] flex flex-col font-sans selection:bg-[#EA580C] selection:text-white">
      
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-orange-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl overflow-hidden shadow-md shadow-orange-500/20 bg-white flex items-center justify-center">
              <img src="/assets/aistudio/Gemini_Generated_Image_35930a5d946d1617_f450e771.png" alt="Logo" className="w-full h-full object-cover" />
            </div>
            <div>
              <h1 className="font-bold text-lg sm:text-xl text-gray-900 tracking-tight leading-none">{settings.restaurantName} - Admin Hub</h1>
              <div className="flex items-center space-x-2 mt-1">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${connectionStatus === 'live' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${connectionStatus === 'live' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                  {connectionStatus === 'live' ? 'Firebase Live' : 'Local Mode'}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={() => setIsAuthenticated(false)}
            className="text-xs font-semibold text-gray-600 hover:text-red-600 bg-gray-100 px-3.5 py-2 rounded-xl transition"
          >
            Lock Dashboard
          </button>
        </div>
      </header>

      {/* Main Admin Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
        
        {/* Revenue Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-orange-100 flex items-center space-x-4">
            <div className="w-12 h-12 bg-orange-100 text-orange-600 rounded-2xl flex items-center justify-center font-bold">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Total Orders</p>
              <h3 className="text-2xl font-black text-gray-900 mt-0.5">{todayOrdersCount}</h3>
            </div>
          </div>
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-orange-100 flex items-center space-x-4">
            <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center font-bold">
              <DollarSign className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Paid Revenue</p>
              <h3 className="text-2xl font-black text-emerald-600 mt-0.5">₹{paidRevenue}</h3>
            </div>
          </div>
          <div className="bg-white p-6 rounded-3xl shadow-sm border border-orange-100 flex items-center space-x-4">
            <div className="w-12 h-12 bg-amber-100 text-amber-600 rounded-2xl flex items-center justify-center font-bold">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Pending / Unpaid</p>
              <h3 className="text-2xl font-black text-amber-600 mt-0.5">₹{pendingRevenue}</h3>
            </div>
          </div>
        </div>

        {/* Live Order & Billing Table */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-orange-100">
          <h3 className="text-xl font-bold text-gray-900 mb-4">Live Orders & Billing Ledger</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-gray-400 uppercase text-xs">
                  <th className="pb-3 font-bold">Order ID</th>
                  <th className="pb-3 font-bold">Table</th>
                  <th className="pb-3 font-bold">Items</th>
                  <th className="pb-3 font-bold">Total</th>
                  <th className="pb-3 font-bold">Payment</th>
                  <th className="pb-3 font-bold">Status</th>
                  <th className="pb-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-gray-400 text-xs">No orders placed yet.</td>
                  </tr>
                ) : (
                  orders.map(o => (
                    <tr key={o.orderId} className="hover:bg-gray-50/50">
                      <td className="py-4 font-mono font-bold text-gray-900">{o.orderId}</td>
                      <td className="py-4 font-bold text-orange-600">Table #{o.tableNumber}</td>
                      <td className="py-4 text-xs text-gray-600 max-w-xs truncate">
                        {o.items.map(i => `${i.qty}x ${i.name}`).join(', ')}
                      </td>
                      <td className="py-4 font-black text-gray-900">₹{o.grandTotal}</td>
                      <td className="py-4">
                        <button
                          onClick={() => togglePaymentStatus(o.orderId)}
                          className={`text-xs font-bold px-2.5 py-1 rounded-lg border transition ${o.paymentStatus === 'paid' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}
                        >
                          {o.paymentStatus === 'paid' ? '✓ Paid' : '⏳ Pending'}
                        </button>
                      </td>
                      <td className="py-4">
                        <span className={`text-xs font-bold px-2.5 py-1 rounded-lg uppercase tracking-wider ${
                          o.status === 'new' ? 'bg-red-50 text-red-600' :
                          o.status === 'preparing' ? 'bg-amber-50 text-amber-600' :
                          o.status === 'ready' ? 'bg-blue-50 text-blue-600' : 'bg-emerald-50 text-emerald-600'
                        }`}>
                          {o.status}
                        </span>
                      </td>
                      <td className="py-4 text-right">
                        <button
                          onClick={() => setPrintModalOrder(o)}
                          className="bg-gray-100 hover:bg-orange-600 hover:text-white text-gray-700 text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center space-x-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Print Bill</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Restaurant & UPI Settings Card */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-orange-100">
          <div className="flex items-center space-x-3 pb-4 border-b border-gray-100 mb-6">
            <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center font-bold">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-gray-900">Restaurant & UPI Configuration</h3>
              <p className="text-xs text-gray-500">Update restaurant details, UPI credentials, and admin PIN</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Restaurant Name</label>
              <input
                type="text"
                value={settings.restaurantName}
                onChange={(e) => setSettings({ ...settings, restaurantName: e.target.value })}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Restaurant Address</label>
              <input
                type="text"
                value={settings.address}
                onChange={(e) => setSettings({ ...settings, address: e.target.value })}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Phone Number</label>
              <input
                type="text"
                value={settings.phone}
                onChange={(e) => setSettings({ ...settings, phone: e.target.value })}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">UPI ID (VPA)</label>
              <input
                type="text"
                value={settings.upiId}
                onChange={(e) => setSettings({ ...settings, upiId: e.target.value })}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Payee / Merchant Name</label>
              <input
                type="text"
                value={settings.payeeName}
                onChange={(e) => setSettings({ ...settings, payeeName: e.target.value })}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Total Tables (1 to 50)</label>
              <input
                type="number"
                min="1"
                max="50"
                value={settings.totalTables}
                onChange={(e) => setSettings({ ...settings, totalTables: parseInt(e.target.value) || 12 })}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Admin Security PIN</label>
              <input
                type="text"
                maxLength={6}
                value={settings.adminPin}
                onChange={(e) => setSettings({ ...settings, adminPin: e.target.value })}
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-orange-500 font-mono"
              />
            </div>
          </div>

          <div className="mt-6 flex justify-end">
            <button
              onClick={() => {
                persistSettings(settings);
                alert("Settings saved successfully and synced across all pages!");
              }}
              className="bg-orange-600 hover:bg-orange-700 text-white font-bold px-6 py-3 rounded-xl shadow-md shadow-orange-600/30 transition text-sm flex items-center space-x-2"
            >
              <Check className="w-4 h-4" />
              <span>Save Settings & Sync</span>
            </button>
          </div>
        </div>

        {/* Table QR Code Generator */}
        <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-orange-100">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 border-b border-gray-100 mb-6 gap-4">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center font-bold">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900">Table QR Code Generator & Tent Cards</h3>
                <p className="text-xs text-gray-500">Each QR encodes the customer menu page with table pre-locked</p>
              </div>
            </div>
            <button
              onClick={() => window.print()}
              className="bg-gray-900 hover:bg-gray-800 text-white font-bold px-5 py-2.5 rounded-xl shadow-md transition text-xs flex items-center space-x-2"
            >
              <Printer className="w-4 h-4" />
              <span>Print All Table Tent Cards</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {Array.from({ length: settings.totalTables }, (_, i) => i + 1).map(num => {
              const customerPageUrl = `${window.location.origin}${window.location.pathname.replace('admin.html', 'index.html')}?table=${num}`;
              return (
                <div key={num} className="bg-gray-50 border border-orange-100 rounded-3xl p-5 text-center flex flex-col items-center shadow-sm hover:shadow-md transition">
                  <div className="bg-orange-600 text-white font-black text-xs px-3 py-1 rounded-full uppercase tracking-wider mb-3">
                    Table #{num}
                  </div>
                  <div className="bg-white p-3 rounded-2xl shadow-sm border border-gray-200">
                    <QRCodeCanvas value={customerPageUrl} size={130} />
                  </div>
                  <p className="text-[11px] text-gray-500 mt-3 font-mono truncate max-w-full">?table={num}</p>
                  
                  <div className="mt-3 flex space-x-2 w-full">
                    <a
                      href={customerPageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs py-2 rounded-xl transition flex items-center justify-center space-x-1 shadow-sm"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Menu</span>
                    </a>
                    <button
                      onClick={() => {
                        const canvas = document.getElementById(`qr-canvas-${num}`) as HTMLCanvasElement;
                        if (canvas) {
                          const url = canvas.toDataURL('image/png');
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `Table-${num}-QR.png`;
                          a.click();
                        } else {
                          window.open(customerPageUrl, '_blank');
                        }
                      }}
                      className="flex-1 bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 font-bold text-xs py-2 rounded-xl transition flex items-center justify-center space-x-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>QR PNG</span>
                    </button>
                  </div>
                  <div className="hidden">
                    <QRCodeCanvas id={`qr-canvas-${num}`} value={customerPageUrl} size={300} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

      </main>

      {/* Thermal Receipt Modal */}
      {printModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white text-black w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 bg-gray-900 text-white flex items-center justify-between no-print">
              <div className="flex items-center space-x-2">
                <Printer className="w-5 h-5 text-orange-400" />
                <h3 className="font-bold text-sm">Thermal POS Receipt Preview</h3>
              </div>
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-1 bg-gray-800 p-1 rounded-lg text-xs">
                  <button onClick={() => setReceiptWidth('80')} className={`px-2.5 py-1 rounded font-semibold ${receiptWidth === '80' ? 'bg-orange-600 text-white' : 'text-gray-400'}`}>80mm</button>
                  <button onClick={() => setReceiptWidth('58')} className={`px-2.5 py-1 rounded font-semibold ${receiptWidth === '58' ? 'bg-orange-600 text-white' : 'text-gray-400'}`}>58mm</button>
                </div>
                <button onClick={() => setPrintModalOrder(null)} className="w-8 h-8 bg-gray-800 hover:bg-gray-700 text-white rounded-full flex items-center justify-center">
                  ✕
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-gray-100 flex justify-center">
              <div id="printable-receipt" className={`bg-white text-black p-6 font-mono text-xs shadow-lg rounded-xl my-auto ${receiptWidth === '80' ? 'w-[320px]' : 'w-[240px]'}`} style={{ lineHeight: '1.4' }}>
                <div className="text-center pb-3 border-b border-dashed border-black">
                  <div className="flex justify-center mb-1">
                    <img src="/assets/aistudio/Gemini_Generated_Image_35930a5d946d1617_f450e771.png" alt="Billing Logo" className="w-8 h-8 rounded-md object-cover" />
                  </div>
                  <h2 className="font-bold text-sm uppercase tracking-wider">{settings.restaurantName}</h2>
                  <p className="text-[10px] mt-0.5">{settings.address}</p>
                  <p className="text-[10px] mt-0.5">Ph: {settings.phone}</p>
                </div>

                <div className="py-2 border-b border-dashed border-black text-[11px] space-y-1">
                  <div className="flex justify-between"><span>Order ID:</span><span className="font-bold">{printModalOrder.orderId}</span></div>
                  <div className="flex justify-between"><span>Table No:</span><span className="font-bold">Table #{printModalOrder.tableNumber}</span></div>
                  <div className="flex justify-between"><span>Time:</span><span>{new Date(printModalOrder.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span></div>
                  <div className="flex justify-between"><span>Payment:</span><span className="font-bold uppercase">{printModalOrder.paymentStatus} ({printModalOrder.paymentMethod})</span></div>
                </div>

                <div className="py-2 border-b border-dashed border-black space-y-1.5">
                  <div className="flex justify-between font-bold text-[10px] text-gray-600 border-b border-gray-200 pb-1"><span>ITEM</span><span>QTY / AMT</span></div>
                  {printModalOrder.items.map((item, i) => (
                    <div key={i} className="flex justify-between items-start">
                      <div className="pr-2">
                        <div className="font-semibold">{item.name}</div>
                        {item.note && <div className="text-[9px] text-gray-500">Note: {item.note}</div>}
                      </div>
                      <div className="text-right whitespace-nowrap">{item.qty} × ₹{item.price}</div>
                    </div>
                  ))}
                </div>

                <div className="py-2 border-b border-dashed border-black space-y-1 text-[11px]">
                  <div className="flex justify-between"><span>Subtotal</span><span>₹{printModalOrder.subtotal.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>CGST (2.5%)</span><span>₹{(printModalOrder.gst / 2).toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>SGST (2.5%)</span><span>₹{(printModalOrder.gst / 2).toFixed(2)}</span></div>
                  <div className="flex justify-between font-bold text-sm pt-1 border-t border-black"><span>GRAND TOTAL</span><span>₹{printModalOrder.grandTotal}</span></div>
                </div>

                {showUpiOnBill && printModalOrder.paymentStatus === 'pending' && (
                  <div className="py-4 text-center border-b border-dashed border-black">
                    <p className="font-bold text-[10px] mb-2 uppercase">Scan to Pay ₹{printModalOrder.grandTotal}</p>
                    <div className="inline-block bg-white p-2 border border-black rounded-lg">
                      <QRCodeCanvas value={generateUpiLink(settings.upiId, settings.payeeName, printModalOrder.grandTotal, `Bill ${printModalOrder.orderId}`)} size={120} />
                    </div>
                    <p className="text-[10px] font-bold mt-2">UPI ID: {settings.upiId}</p>
                  </div>
                )}

                <div className="text-center pt-3 text-[10px]">
                  <p className="font-bold">Thank you for dining with us!</p>
                  <p className="text-gray-500 mt-0.5">Please visit again</p>
                </div>
              </div>
            </div>

            <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between no-print">
              <label className="flex items-center space-x-2 text-xs font-semibold cursor-pointer">
                <input type="checkbox" checked={showUpiOnBill} onChange={(e) => setShowUpiOnBill(e.target.checked)} className="rounded text-orange-600 focus:ring-orange-500 w-4 h-4" />
                <span>Include UPI QR on Receipt</span>
              </label>
              <div className="flex space-x-3">
                <button onClick={() => setPrintModalOrder(null)} className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-xl text-xs transition">Close</button>
                <button onClick={() => window.print()} className="px-5 py-2 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl text-xs shadow-md transition flex items-center space-x-1.5">
                  <Printer className="w-4 h-4" />
                  <span>Print Receipt</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        @media print {
          body * { visibility: hidden; }
          #printable-receipt, #printable-receipt * { visibility: visible; }
          #printable-receipt { position: absolute; left: 0; top: 0; width: 100% !important; margin: 0; padding: 10px; box-shadow: none !important; }
          .no-print { display: none !important; }
        }
      `}</style>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<AdminApp />);
