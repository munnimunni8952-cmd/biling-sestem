/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { 
  Utensils, ShoppingBag, Plus, Minus, Trash2, Clock, Sparkles, X, Printer, ArrowRight, QrCode
} from 'lucide-react';
import { QRCodeCanvas } from 'qrcode.react';
import confetti from 'canvas-confetti';
import { initializeApp, getApps } from 'firebase/app';
import { getDatabase, ref, onValue, set } from 'firebase/database';

// --- Firebase Configuration ---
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

export interface MenuItem {
  id: string;
  name: string;
  category: string;
  price: number;
  isVeg: boolean;
  desc: string;
  image: string;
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

const DEFAULT_MENU: MenuItem[] = [
  { id: 'm1', name: 'Paneer Tikka', category: 'Starters', price: 280, isVeg: true, desc: 'Tandoori spiced cottage cheese skewers with mint chutney', image: 'https://images.unsplash.com/photo-1567188040759-fb8a883dc6d8?auto=format&fit=crop&w=600&q=80' },
  { id: 'm2', name: 'Chicken Seekh Kebab', category: 'Starters', price: 340, isVeg: false, desc: 'Juicy minced chicken kebabs grilled over charcoal', image: 'https://images.unsplash.com/photo-1599487488170-d3319f2d4493?auto=format&fit=crop&w=600&q=80' },
  { id: 'm3', name: 'Crispy Corn Salt & Pepper', category: 'Starters', price: 220, isVeg: true, desc: 'Sweet corn kernels tossed with peppers and scallions', image: 'https://images.unsplash.com/photo-1541544741938-0af808871cc0?auto=format&fit=crop&w=600&q=80' },
  { id: 'm4', name: 'Butter Chicken', category: 'Main Course', price: 420, isVeg: false, desc: 'Tender chicken in rich, velvety tomato butter gravy', image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=600&q=80' },
  { id: 'm5', name: 'Dal Makhani', category: 'Main Course', price: 300, isVeg: true, desc: 'Slow-cooked black lentils simmered overnight with butter and cream', image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=600&q=80' },
  { id: 'm6', name: 'Paneer Lababdar', category: 'Main Course', price: 380, isVeg: true, desc: 'Cottage cheese cubes in rich cashew tomato gravy', image: 'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80' },
  { id: 'm7', name: 'Chicken Dum Biryani', category: 'Biryani & Rice', price: 390, isVeg: false, desc: 'Aromatic basmati rice layered with spiced chicken and saffron', image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80' },
  { id: 'm8', name: 'Veg Hyderabadi Biryani', category: 'Biryani & Rice', price: 320, isVeg: true, desc: 'Fragrant rice cooked with garden fresh vegetables and herbs', image: 'https://images.unsplash.com/photo-1633964913295-ceb43826e7c9?auto=format&fit=crop&w=600&q=80' },
  { id: 'm9', name: 'Garlic Butter Naan', category: 'Breads', price: 75, isVeg: true, desc: 'Tandoori leavened flatbread topped with garlic and butter', image: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=600&q=80' },
  { id: 'm10', name: 'Tandoori Roti', category: 'Breads', price: 45, isVeg: true, desc: 'Whole wheat flatbread baked in traditional clay oven', image: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=600&q=80' },
  { id: 'm11', name: 'Mango Lassi', category: 'Beverages', price: 120, isVeg: true, desc: 'Refreshing yogurt smoothie blended with ripe alphonso mangoes', image: 'https://images.unsplash.com/photo-1527661591475-527312dd65f5?auto=format&fit=crop&w=600&q=80' },
  { id: 'm12', name: 'Masala Chai', category: 'Beverages', price: 60, isVeg: true, desc: 'Traditional Indian spiced milk tea infused with ginger and cardamom', image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?auto=format&fit=crop&w=600&q=80' },
  { id: 'm13', name: 'Gulab Jamun', category: 'Desserts', price: 140, isVeg: true, desc: 'Deep-fried milk dumplings soaked in rose and cardamom syrup', image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80' },
  { id: 'm14', name: 'Saffron Rasmalai', category: 'Desserts', price: 160, isVeg: true, desc: 'Soft cottage cheese patties immersed in chilled sweet saffron milk', image: 'https://images.unsplash.com/photo-1541781774459-bb2af2f05b55?auto=format&fit=crop&w=600&q=80' },
];

const DEFAULT_SETTINGS: RestaurantSettings = {
  restaurantName: 'SpiceRoute Fine Dining & Bar',
  address: '124 Heritage Avenue, Grand Boulevard, New Delhi',
  phone: '+91 98765 43210',
  upiId: 'spiceroute@ybl',
  payeeName: 'SpiceRoute Hospitality',
  totalTables: 12,
  adminPin: '1234'
};

const CATEGORIES = ['All', 'Starters', 'Main Course', 'Biryani & Rice', 'Breads', 'Beverages', 'Desserts'];

export function generateUpiLink(upiId: string, payeeName: string, amount: number, note: string): string {
  const cleanUpi = upiId || 'restaurant@upi';
  const cleanPayee = encodeURIComponent(payeeName || 'Restaurant');
  const cleanAmount = amount.toFixed(2);
  const cleanNote = encodeURIComponent(note || 'Table Bill Payment');
  return `upi://pay?pa=${cleanUpi}&pn=${cleanPayee}&am=${cleanAmount}&cu=INR&tn=${cleanNote}`;
}

export default function CustomerApp() {
  const [settings, setSettings] = useState<RestaurantSettings>(() => {
    const saved = localStorage.getItem('sr_settings');
    return saved ? JSON.parse(saved) : DEFAULT_SETTINGS;
  });

  const [orders, setOrders] = useState<Order[]>(() => {
    const saved = localStorage.getItem('sr_orders');
    return saved ? JSON.parse(saved) : [];
  });

  const [connectionStatus, setConnectionStatus] = useState<'live' | 'local'>(isFirebaseConnected ? 'live' : 'local');

  // Read table from URL parameter ?table=X, default to 1 silently if missing
  const [selectedTable] = useState<number>(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('table');
    const parsed = t ? parseInt(t, 10) : 1;
    return isNaN(parsed) || parsed < 1 ? 1 : parsed;
  });

  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [specialInstruction, setSpecialInstruction] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'counter'>('upi');
  const [utrInput, setUtrInput] = useState<string>('');
  const [activeOrderTrackerId, setActiveOrderTrackerId] = useState<string | null>(() => {
    return localStorage.getItem('sr_active_order') || null;
  });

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

  const addToCart = (item: MenuItem) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === item.id);
      if (existing) {
        return prev.map(i => i.id === item.id ? { ...i, qty: i.qty + 1 } : i);
      }
      return [...prev, { id: item.id, name: item.name, price: item.price, qty: 1, isVeg: item.isVeg }];
    });
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart(prev => {
      return prev.map(i => {
        if (i.id === id) {
          const nq = i.qty + delta;
          return nq > 0 ? { ...i, qty: nq } : null;
        }
        return i;
      }).filter(Boolean) as OrderItem[];
    });
  };

  const cartSubtotal = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const cartGst = cartSubtotal * 0.05; // 2.5% CGST + 2.5% SGST
  const cartGrandTotal = Math.round(cartSubtotal + cartGst);

  const handlePlaceOrder = () => {
    if (cart.length === 0) {
      alert("Your cart is empty!");
      return;
    }

    const orderId = 'ORD-' + Math.floor(1000 + Math.random() * 9000);
    const newOrder: Order = {
      orderId,
      tableNumber: selectedTable,
      items: cart.map(i => ({ ...i, note: specialInstruction || "" })),
      subtotal: cartSubtotal,
      gst: cartGst,
      grandTotal: cartGrandTotal,
      paymentMethod,
      paymentStatus: paymentMethod === 'upi' && utrInput ? 'paid' : 'pending',
      utrRef: utrInput ? utrInput : "",
      status: 'new',
      createdAt: Date.now()
    };

    const updated = [newOrder, ...orders];
    persistOrders(updated);
    setActiveOrderTrackerId(orderId);
    localStorage.setItem('sr_active_order', orderId);
    setCart([]);
    setSpecialInstruction('');
    setUtrInput('');
    setIsCartOpen(false);

    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 }
    });
  };

  const filteredMenu = DEFAULT_MENU.filter(item => {
    const matchesCat = activeCategory === 'All' || item.category === activeCategory;
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          item.desc.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesSearch;
  });

  const activeTrackedOrder = orders.find(o => o.orderId === activeOrderTrackerId);

  return (
    <div className="min-h-screen bg-[#FFFDF9] text-[#1F2937] flex flex-col font-sans selection:bg-[#EA580C] selection:text-white">
      
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-orange-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl overflow-hidden shadow-md shadow-orange-500/20 bg-white flex items-center justify-center">
              <img src="/assets/aistudio/Gemini_Generated_Image_35930a5d946d1617_f450e771.png" alt="SpiceRoute Logo" className="w-full h-full object-cover" />
            </div>
            <div>
              <h1 className="font-bold text-lg sm:text-xl text-gray-900 tracking-tight leading-none">{settings.restaurantName}</h1>
              <div className="flex items-center space-x-2 mt-1">
                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${connectionStatus === 'live' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
                  <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${connectionStatus === 'live' ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></span>
                  {connectionStatus === 'live' ? 'Firebase Live' : 'Local Mode'}
                </span>
                <span className="text-xs font-bold bg-orange-100 text-orange-800 px-2.5 py-0.5 rounded-md">
                  Table {selectedTable}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        
        {/* Active Order Tracker */}
        {activeTrackedOrder && (
          <div id="live-tracker-section" className="bg-gradient-to-br from-gray-900 to-gray-800 text-white rounded-3xl p-6 shadow-2xl border border-gray-800">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between pb-4 border-b border-gray-700 gap-2">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="bg-orange-500 text-white text-xs font-bold px-2.5 py-1 rounded-full uppercase tracking-wider">
                    {activeTrackedOrder.orderId}
                  </span>
                  <span className="text-gray-300 text-sm">Table #{activeTrackedOrder.tableNumber}</span>
                </div>
                <h4 className="text-xl font-bold mt-2">Live Order Status Tracker</h4>
              </div>
              <div className="flex items-center space-x-3">
                <span className={`text-xs font-semibold px-3 py-1.5 rounded-full ${activeTrackedOrder.paymentStatus === 'paid' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'}`}>
                  {activeTrackedOrder.paymentStatus === 'paid' ? '✓ Paid via UPI' : '⏳ Payment Pending'}
                </span>
                <button
                  onClick={() => setPrintModalOrder(activeTrackedOrder)}
                  className="bg-white/10 hover:bg-white/20 text-white text-xs font-semibold px-3.5 py-2 rounded-xl flex items-center space-x-1.5 transition"
                >
                  <Printer className="w-4 h-4" />
                  <span>View / Print Receipt</span>
                </button>
              </div>
            </div>

            <div className="py-6">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className={`p-3 rounded-2xl border ${['new', 'preparing', 'ready', 'completed'].includes(activeTrackedOrder.status) ? 'bg-orange-500/20 border-orange-500 text-orange-300' : 'bg-gray-800 border-gray-700 text-gray-500'}`}>
                  <div className="font-bold text-sm">1. Received</div>
                  <div className="text-xs mt-1 text-gray-400">Kitchen confirmed</div>
                </div>
                <div className={`p-3 rounded-2xl border ${['preparing', 'ready', 'completed'].includes(activeTrackedOrder.status) ? 'bg-orange-500/20 border-orange-500 text-orange-300' : 'bg-gray-800 border-gray-700 text-gray-500'}`}>
                  <div className="font-bold text-sm">2. Preparing</div>
                  <div className="text-xs mt-1 text-gray-400">Cooking on fire</div>
                </div>
                <div className={`p-3 rounded-2xl border ${['ready', 'completed'].includes(activeTrackedOrder.status) ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300' : 'bg-gray-800 border-gray-700 text-gray-500'}`}>
                  <div className="font-bold text-sm">3. Ready to Serve</div>
                  <div className="text-xs mt-1 text-gray-400">Enjoy your meal</div>
                </div>
              </div>
            </div>

            {activeTrackedOrder.paymentStatus === 'pending' && activeTrackedOrder.paymentMethod === 'upi' && (
              <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 mt-2">
                <div className="flex items-center space-x-4">
                  <div className="bg-white p-2 rounded-xl">
                    <QRCodeCanvas value={generateUpiLink(settings.upiId, settings.payeeName, activeTrackedOrder.grandTotal, `Bill for ${activeTrackedOrder.orderId}`)} size={90} />
                  </div>
                  <div>
                    <h5 className="font-bold text-sm">Scan & Pay ₹{activeTrackedOrder.grandTotal} via UPI</h5>
                    <p className="text-xs text-gray-400 mt-0.5">UPI ID: {settings.upiId}</p>
                    <a 
                      href={generateUpiLink(settings.upiId, settings.payeeName, activeTrackedOrder.grandTotal, `Bill for ${activeTrackedOrder.orderId}`)}
                      className="inline-block mt-2 bg-orange-600 hover:bg-orange-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition"
                    >
                      Open UPI App ↗
                    </a>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-gray-400 block">Show UTR to waiter once paid</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Search & Categories */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="relative w-full md:w-96">
            <input
              type="text"
              placeholder="Search dishes, ingredients..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-4 pr-4 py-2.5 bg-white border border-gray-200 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 shadow-sm"
            />
          </div>

          <div className="flex items-center space-x-2 overflow-x-auto w-full md:w-auto pb-2 md:pb-0 scrollbar-none">
            {CATEGORIES.map(cat => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${activeCategory === cat ? 'bg-orange-600 text-white shadow-md shadow-orange-600/20' : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'}`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Menu Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredMenu.map(item => {
            const cartItem = cart.find(i => i.id === item.id);
            return (
              <div key={item.id} className="bg-white rounded-3xl overflow-hidden border border-orange-100/60 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col group">
                <div className="relative h-48 overflow-hidden bg-gray-100">
                  <img src={item.image} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  <div className="absolute top-3 left-3 flex items-center space-x-1.5">
                    <span className={`w-3 h-3 rounded-full border-2 border-white shadow-sm flex items-center justify-center ${item.isVeg ? 'bg-emerald-600' : 'bg-rose-600'}`}>
                      <span className="w-1 h-1 rounded-full bg-white"></span>
                    </span>
                    <span className="bg-black/60 backdrop-blur-md text-white text-[10px] font-semibold px-2 py-0.5 rounded-full">
                      {item.category}
                    </span>
                  </div>
                  <div className="absolute bottom-3 right-3 bg-white/90 backdrop-blur-md text-gray-900 font-extrabold text-sm px-3 py-1 rounded-xl shadow-md">
                    ₹{item.price}
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <h4 className="font-bold text-base text-gray-900 group-hover:text-orange-600 transition-colors">{item.name}</h4>
                    <p className="text-xs text-gray-500 mt-1.5 line-clamp-2 leading-relaxed">{item.desc}</p>
                  </div>

                  <div className="mt-5 pt-3 border-t border-gray-100 flex items-center justify-between">
                    {cartItem ? (
                      <div className="flex items-center space-x-3 bg-orange-50 px-3 py-1.5 rounded-xl border border-orange-200 w-full justify-between">
                        <button onClick={() => updateCartQty(item.id, -1)} className="w-7 h-7 bg-white text-orange-600 rounded-lg flex items-center justify-center font-bold shadow-sm hover:bg-orange-600 hover:text-white transition">
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-bold text-orange-800 text-sm">{cartItem.qty}</span>
                        <button onClick={() => updateCartQty(item.id, 1)} className="w-7 h-7 bg-white text-orange-600 rounded-lg flex items-center justify-center font-bold shadow-sm hover:bg-orange-600 hover:text-white transition">
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => addToCart(item)}
                        className="w-full bg-orange-600 hover:bg-orange-700 text-white font-semibold text-xs py-2.5 px-4 rounded-xl shadow-md shadow-orange-600/20 flex items-center justify-center space-x-2 transition"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Add to Order</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Floating Cart Bar */}
        {cart.length > 0 && (
          <div className="fixed bottom-6 left-4 right-4 sm:left-auto sm:right-8 sm:w-96 bg-gray-900 text-white p-4 rounded-2xl shadow-2xl z-40 flex items-center justify-between border border-gray-800 animate-slide-up">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-orange-600 text-white rounded-xl flex items-center justify-center font-bold">
                {cart.reduce((s, i) => s + i.qty, 0)}
              </div>
              <div>
                <h5 className="font-bold text-sm">Your Order Cart</h5>
                <p className="text-xs text-orange-400 font-semibold">₹{cartGrandTotal} (Incl. 5% GST)</p>
              </div>
            </div>
            <button
              onClick={() => setIsCartOpen(true)}
              className="bg-orange-600 hover:bg-orange-500 text-white px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition flex items-center space-x-1.5"
            >
              <span>Review & Checkout</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Cart Drawer */}
        {isCartOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end">
            <div className="w-full sm:w-[480px] bg-white h-full flex flex-col shadow-2xl animate-slide-left">
              <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                <div className="flex items-center space-x-3">
                  <div className="w-9 h-9 bg-orange-100 text-orange-600 rounded-xl flex items-center justify-center font-bold">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-lg text-gray-900">Table #{selectedTable} Order Review</h3>
                    <p className="text-xs text-gray-500">{cart.reduce((s, i) => s + i.qty, 0)} items in cart</p>
                  </div>
                </div>
                <button onClick={() => setIsCartOpen(false)} className="w-9 h-9 bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-full flex items-center justify-center transition">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {cart.map(item => (
                  <div key={item.id} className="flex items-center justify-between pb-4 border-b border-gray-100">
                    <div className="flex-1 pr-4">
                      <div className="flex items-center space-x-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${item.isVeg ? 'bg-emerald-600' : 'bg-rose-600'}`}></span>
                        <h4 className="font-bold text-sm text-gray-900">{item.name}</h4>
                      </div>
                      <p className="text-xs text-orange-600 font-semibold mt-0.5">₹{item.price} each</p>
                    </div>
                    <div className="flex items-center space-x-3">
                      <div className="flex items-center space-x-2 bg-gray-100 px-2.5 py-1 rounded-xl">
                        <button onClick={() => updateCartQty(item.id, -1)} className="text-gray-600 hover:text-orange-600 font-bold">-</button>
                        <span className="text-xs font-bold w-4 text-center">{item.qty}</span>
                        <button onClick={() => updateCartQty(item.id, 1)} className="text-gray-600 hover:text-orange-600 font-bold">+</button>
                      </div>
                      <button onClick={() => updateCartQty(item.id, -item.qty)} className="text-gray-400 hover:text-red-500">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}

                <div className="mt-6 pt-4 border-t border-gray-100">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Special Cooking Instructions</label>
                  <input
                    type="text"
                    placeholder="e.g. Less spicy, extra lemon, no onion..."
                    value={specialInstruction}
                    onChange={(e) => setSpecialInstruction(e.target.value)}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="mt-6">
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-2">Select Payment Method</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setPaymentMethod('upi')}
                      className={`p-3 rounded-xl border text-left transition ${paymentMethod === 'upi' ? 'bg-orange-50 border-orange-500 text-orange-900 shadow-sm' : 'bg-gray-50 border-gray-200 text-gray-600'}`}
                    >
                      <div className="font-bold text-xs">Pay via UPI QR</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">Instant online payment</div>
                    </button>
                    <button
                      onClick={() => setPaymentMethod('counter')}
                      className={`p-3 rounded-xl border text-left transition ${paymentMethod === 'counter' ? 'bg-orange-50 border-orange-500 text-orange-900 shadow-sm' : 'bg-gray-50 border-gray-200 text-gray-600'}`}
                    >
                      <div className="font-bold text-xs">Pay at Counter</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">Cash or Card at desk</div>
                    </button>
                  </div>
                </div>

                {paymentMethod === 'upi' && (
                  <div className="mt-4 bg-orange-50/50 border border-orange-200 rounded-2xl p-4 text-center">
                    <div className="inline-block bg-white p-3 rounded-2xl shadow-sm border border-orange-100">
                      <QRCodeCanvas value={generateUpiLink(settings.upiId, settings.payeeName, cartGrandTotal, `Table ${selectedTable} Food Bill`)} size={150} />
                    </div>
                    <p className="text-xs font-semibold text-gray-800 mt-2">Scan with GPay, PhonePe, Paytm or any UPI App</p>
                    <p className="text-[11px] text-gray-500">UPI ID: <span className="font-bold text-orange-600">{settings.upiId}</span></p>
                    
                    <div className="mt-3">
                      <input
                        type="text"
                        placeholder="Enter UTR / Ref Number after paying (optional)"
                        value={utrInput}
                        onChange={(e) => setUtrInput(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-orange-200 rounded-xl text-xs text-center focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>
                )}

                <div className="mt-6 bg-gray-50 p-4 rounded-2xl space-y-2 text-xs">
                  <div className="flex justify-between text-gray-600">
                    <span>Subtotal</span>
                    <span>₹{cartSubtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>CGST (2.5%)</span>
                    <span>₹{(cartGst / 2).toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-gray-600">
                    <span>SGST (2.5%)</span>
                    <span>₹{(cartGst / 2).toFixed(2)}</span>
                  </div>
                  <div className="pt-2 border-t border-gray-200 flex justify-between font-extrabold text-sm text-gray-900">
                    <span>Grand Total</span>
                    <span className="text-orange-600">₹{cartGrandTotal}</span>
                  </div>
                </div>
              </div>

              <div className="p-6 border-t border-gray-100 bg-gray-50">
                <button
                  onClick={handlePlaceOrder}
                  className="w-full bg-orange-600 hover:bg-orange-700 text-white font-bold py-3.5 px-6 rounded-2xl shadow-lg shadow-orange-600/30 transition flex items-center justify-center space-x-2 text-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Place Order (₹{cartGrandTotal})</span>
                </button>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* Thermal Bill Receipt Modal */}
      {printModalOrder && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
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
                  <X className="w-4 h-4" />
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

createRoot(document.getElementById('root')!).render(<CustomerApp />);
