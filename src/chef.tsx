/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { 
  ChefHat, Clock, Printer, Volume2, VolumeX, Sparkles, Check, ArrowRight
} from 'lucide-react';
import { initializeApp, getApps } from 'firebase/app';
import { getDatabase, ref, onValue, set } from 'firebase/database';
import { QRCodeCanvas } from 'qrcode.react';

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

export function playChime() {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.3);
    gain.gain.setValueAtTime(0.4, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch (e) {
    // Audio context restricted
  }
}

export default function ChefApp() {
  const [settings, setSettings] = useState<RestaurantSettings>(() => {
    const saved = localStorage.getItem('sr_settings');
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });

  const [orders, setOrders] = useState<Order[]>(() => {
    const saved = localStorage.getItem('sr_orders');
    return saved ? JSON.parse(saved) : [];
  });

  const [connectionStatus, setConnectionStatus] = useState<'live' | 'local'>(isFirebaseConnected ? 'live' : 'local');
  const [chefFilter, setChefFilter] = useState<'all' | 'new' | 'preparing' | 'ready' | 'completed'>('all');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [newOrderToast, setNewOrderToast] = useState<string | null>(null);

  const [printModalOrder, setPrintModalOrder] = useState<Order | null>(null);
  const [receiptWidth, setReceiptWidth] = useState<'80' | '58'>('80');
  const [showUpiOnBill, setShowUpiOnBill] = useState<boolean>(true);

  const prevOrdersLenRef = useRef<number>(orders.length);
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

  useEffect(() => {
    if (orders.length > prevOrdersLenRef.current) {
      if (soundEnabled) {
        playChime();
      }
      const latest = orders[0];
      if (latest) {
        setNewOrderToast(`🔔 New Order from Table #${latest.tableNumber}! (${latest.orderId})`);
        setTimeout(() => setNewOrderToast(null), 6000);

        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Chef KDS - New Order!', {
            body: `Table #${latest.tableNumber} - ₹${latest.grandTotal} (${latest.items.length} items)`,
            icon: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=128&q=80'
          });
        }
      }
    }
    prevOrdersLenRef.current = orders.length;
  }, [orders, soundEnabled]);

  const enableSoundAlerts = () => {
    playChime();
    setSoundEnabled(true);
    if ('Notification' in window && Notification.permission !== 'granted') {
      Notification.requestPermission();
    }
  };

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

  const updateOrderStatus = (orderId: string, status: Order['status']) => {
    const updated = orders.map(o => o.orderId === orderId ? { ...o, status } : o);
    persistOrders(updated);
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

  const todayOrdersCount = orders.length;
  const pendingOrdersCount = orders.filter(o => o.status !== 'completed').length;
  const paidRevenue = orders.filter(o => o.paymentStatus === 'paid').reduce((sum, o) => sum + o.grandTotal, 0);
  const pendingRevenue = orders.filter(o => o.paymentStatus === 'pending').reduce((sum, o) => sum + o.grandTotal, 0);

  return (
    <div className="min-h-screen bg-gray-950 text-white flex flex-col font-sans selection:bg-orange-600 selection:text-white">
      
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-gray-900/90 backdrop-blur-md border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl overflow-hidden shadow-md shadow-orange-500/20 bg-white flex items-center justify-center">
              <img src="/assets/aistudio/Gemini_Generated_Image_35930a5d946d1617_f450e771.png" alt="Logo" className="w-full h-full object-cover" />
            </div>
            <div>
              <h1 className="font-bold text-lg sm:text-xl text-white tracking-tight leading-none">{settings.restaurantName} - Chef KDS</h1>
              <div className="flex items-center space-x-2 mt-1">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${connectionStatus === 'live' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/10 text-amber-400 border border-amber-500/30'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${connectionStatus === 'live' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                  {connectionStatus === 'live' ? 'Firebase Live KDS' : 'Local Mode'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {!soundEnabled ? (
              <button
                onClick={enableSoundAlerts}
                className="bg-orange-600 hover:bg-orange-500 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-lg shadow-orange-600/30 flex items-center space-x-2 animate-pulse"
              >
                <VolumeX className="w-4 h-4" />
                <span>Enable Sound Alerts</span>
              </button>
            ) : (
              <div className="bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center space-x-1.5">
                <Volume2 className="w-4 h-4" />
                <span>Sound Active</span>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main KDS Body */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        
        {/* Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-gray-900 border border-gray-800 p-4 rounded-2xl text-center shadow-sm">
            <div className="text-xs text-gray-400 uppercase tracking-wider font-semibold">Total Orders</div>
            <div className="text-2xl font-black text-white mt-1">{todayOrdersCount}</div>
          </div>
          <div className="bg-gray-900 border border-gray-800 p-4 rounded-2xl text-center shadow-sm">
            <div className="text-xs text-orange-400 uppercase tracking-wider font-semibold">Pending KDS</div>
            <div className="text-2xl font-black text-orange-400 mt-1">{pendingOrdersCount}</div>
          </div>
          <div className="bg-gray-900 border border-gray-800 p-4 rounded-2xl text-center shadow-sm">
            <div className="text-xs text-emerald-400 uppercase tracking-wider font-semibold">Paid Revenue</div>
            <div className="text-2xl font-black text-emerald-400 mt-1">₹{paidRevenue}</div>
          </div>
          <div className="bg-gray-900 border border-gray-800 p-4 rounded-2xl text-center shadow-sm">
            <div className="text-xs text-amber-400 uppercase tracking-wider font-semibold">Unpaid Revenue</div>
            <div className="text-2xl font-black text-amber-400 mt-1">₹{pendingRevenue}</div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-2">
          {(['all', 'new', 'preparing', 'ready', 'completed'] as const).map(tab => (
            <button
              key={tab}
              onClick={() => setChefFilter(tab)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider transition ${chefFilter === tab ? 'bg-orange-600 text-white shadow-lg shadow-orange-600/30' : 'bg-gray-950 text-gray-400 hover:bg-gray-900 border border-gray-800'}`}
            >
              {tab} ({tab === 'all' ? orders.length : orders.filter(o => o.status === tab).length})
            </button>
          ))}
        </div>

        {/* Orders Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {orders
            .filter(o => chefFilter === 'all' || o.status === chefFilter)
            .map(order => {
              const elapsedMins = Math.floor((Date.now() - order.createdAt) / 60000);
              return (
                <div 
                  key={order.orderId}
                  className={`rounded-3xl p-5 border flex flex-col justify-between transition-all duration-300 ${order.status === 'new' ? 'bg-gray-900 border-orange-500 shadow-xl shadow-orange-500/10 ring-2 ring-orange-500/30 animate-pulse' : 'bg-gray-900 border-gray-800'}`}
                >
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-gray-800">
                      <div className="flex items-center space-x-2">
                        <span className="bg-orange-600 text-white font-black text-sm px-3 py-1 rounded-xl">
                          Table #{order.tableNumber}
                        </span>
                        <span className="text-xs text-gray-400 font-mono">{order.orderId}</span>
                      </div>
                      <div className="flex items-center space-x-1.5 text-xs text-gray-400 bg-gray-950 px-2.5 py-1 rounded-lg border border-gray-800">
                        <Clock className="w-3.5 h-3.5 text-orange-400" />
                        <span>{elapsedMins}m ago</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between py-3">
                      <button
                        onClick={() => togglePaymentStatus(order.orderId)}
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg border transition ${order.paymentStatus === 'paid' ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border-amber-500/40 hover:bg-amber-500/30'}`}
                      >
                        {order.paymentStatus === 'paid' ? '✓ Paid (Click Unpaid)' : '⏳ Unpaid (Mark Paid)'}
                      </button>
                      <span className={`text-xs font-bold px-2.5 py-1 rounded-lg uppercase tracking-wider ${
                        order.status === 'new' ? 'bg-red-500/20 text-red-400' :
                        order.status === 'preparing' ? 'bg-amber-500/20 text-amber-400' :
                        order.status === 'ready' ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'
                      }`}>
                        {order.status}
                      </span>
                    </div>

                    <div className="space-y-2 my-2">
                      {order.items.map((item, idx) => (
                        <div key={idx} className="bg-gray-950 p-2.5 rounded-xl border border-gray-800/80">
                          <div className="flex items-center justify-between text-sm">
                            <div className="flex items-center space-x-2">
                              <span className="font-black text-orange-400">{item.qty}x</span>
                              <span className="font-semibold text-white">{item.name}</span>
                            </div>
                            <span className="text-xs text-gray-400">₹{item.price * item.qty}</span>
                          </div>
                          {item.note && (
                            <p className="text-[11px] text-amber-300 mt-1 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                              Note: {item.note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-gray-800 space-y-2">
                    <div className="flex items-center justify-between text-xs text-gray-400">
                      <span>Grand Total (incl. GST)</span>
                      <span className="font-black text-white text-sm">₹{order.grandTotal}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {order.status === 'new' && (
                        <button
                          onClick={() => updateOrderStatus(order.orderId, 'preparing')}
                          className="col-span-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold py-2.5 rounded-xl transition shadow-md"
                        >
                          Start Preparing
                        </button>
                      )}
                      {order.status === 'preparing' && (
                        <button
                          onClick={() => updateOrderStatus(order.orderId, 'ready')}
                          className="col-span-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold py-2.5 rounded-xl transition shadow-md"
                        >
                          Mark Ready to Serve
                        </button>
                      )}
                      {order.status === 'ready' && (
                        <button
                          onClick={() => updateOrderStatus(order.orderId, 'completed')}
                          className="col-span-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold py-2.5 rounded-xl transition shadow-md"
                        >
                          Complete Order
                        </button>
                      )}
                      {order.status === 'completed' && (
                        <div className="col-span-2 text-center text-xs text-emerald-400 font-bold py-1">
                          ✓ Order Completed
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => setPrintModalOrder(order)}
                      className="w-full bg-gray-800 hover:bg-gray-700 text-white text-xs font-semibold py-2 rounded-xl flex items-center justify-center space-x-1.5 transition mt-1"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Bill / Receipt</span>
                    </button>
                  </div>
                </div>
              );
            })}
        </div>

      </main>

      {/* Toast Alert */}
      {newOrderToast && (
        <div className="fixed top-20 right-4 z-50 bg-orange-600 text-white px-6 py-4 rounded-2xl shadow-2xl border border-orange-400 flex items-center space-x-3 animate-bounce">
          <Sparkles className="w-6 h-6 text-amber-200" />
          <div>
            <div className="font-bold text-sm">Kitchen Alert!</div>
            <div className="text-xs text-orange-100">{newOrderToast}</div>
          </div>
        </div>
      )}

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

createRoot(document.getElementById('root')!).render(<ChefApp />);
