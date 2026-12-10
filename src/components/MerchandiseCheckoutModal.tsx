import React, { useState, useEffect } from "react";
import { 
  X, 
  Check, 
  Copy, 
  Sparkles, 
  Tag, 
  ShieldCheck, 
  Truck, 
  MapPin, 
  User, 
  Mail, 
  Phone, 
  CreditCard, 
  ChevronLeft, 
  ChevronRight, 
  AlertCircle, 
  CheckCircle2, 
  FileText,
  Lock,
  Clock
} from "lucide-react";
import { PaymentReceiptUploader } from "./common/PaymentReceiptUploader";
import { CustomerPaymentWaitingTerminal } from "./common/CustomerPaymentWaitingTerminal";
import { PaymentMethodType, submitCustomerPayment } from "../services/paymentControlService";
import { usePaymentAvailability } from "../hooks/usePaymentAvailability";
import { safeSetDoc, db, auth } from "../lib/firebase";
import { doc, onSnapshot, serverTimestamp } from "firebase/firestore";
import { getNFLImage } from "../utils/nflImages";

export const PATRIOTS_SIGNED_MERCH_IMAGES = [
  "/postimages/460844974351086634.jpg",
  "/postimages/New-England-Patriots.jpg",
  "/postimages/H8897-L411218893-original.jpg",
  "/postimages/59049311-1.jpg",
  "/postimages/s-l1600.jpg",
  "/postimages/original.jpg",
  "/postimages/2545198.jpg"
];

interface MerchandiseCheckoutModalProps {
  product: any;
  isOpen: boolean;
  onClose: () => void;
  onOrderSuccess?: (order: any) => void;
  initialPromoCode?: string;
}

export const MerchandiseCheckoutModal: React.FC<MerchandiseCheckoutModalProps> = ({
  product,
  isOpen,
  onClose,
  onOrderSuccess,
  initialPromoCode = ""
}) => {
  const paymentAvail = usePaymentAvailability();
  const [activeImgIdx, setActiveImgIdx] = useState(0);

  // Pricing & Promo Code
  const isPatriotsSigned = Boolean(
    product && (
      product.isPatriotsSignedMerch ||
      product.id === "m-NE-signed-merchandise" ||
      product.id === "m-NE-memorabilia" ||
      (product.name && product.name.toLowerCase().includes("patriots") && product.name.toLowerCase().includes("signed")) ||
      (product.teamId === "NE" && (product.category === "memorabilia" || product.name?.toLowerCase().includes("signed")))
    )
  );
  const baseOriginalPrice = isPatriotsSigned ? 3500 : (product?.price || product?.basePrice || 100);
  const [promoCodeInput, setPromoCodeInput] = useState(initialPromoCode);
  const [appliedPromo, setAppliedPromo] = useState<string | null>(
    initialPromoCode.trim() === "258025" ? "258025" : null
  );
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoSuccessMsg, setPromoSuccessMsg] = useState<string | null>(
    initialPromoCode.trim() === "258025" ? "VIP Promo Applied: Slashed to $1,000.00!" : null
  );

  // Active payment method (Disguised Card Payment Only)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("onramp");
  const [checkoutSessionId] = useState(() => `PAY-MERCH-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`);
  const [paymentRef, setPaymentRef] = useState("");

  // Customer & Shipping Address State
  const currentUser = auth.currentUser;
  const [customerName, setCustomerName] = useState(currentUser?.displayName || "");
  const [customerEmail, setCustomerEmail] = useState(currentUser?.email || "");
  const [customerPhone, setCustomerPhone] = useState("");
  const [streetAddress, setStreetAddress] = useState("");
  const [aptSuite, setAptSuite] = useState("");
  const [city, setCity] = useState("");
  const [stateProv, setStateProv] = useState("MA");
  const [postalCode, setPostalCode] = useState("");
  const [deliveryNotes, setDeliveryNotes] = useState("");

  // Receipt upload state
  const [receiptImage, setReceiptImage] = useState<string>("");
  const [receiptImages, setReceiptImages] = useState<string[]>([]);

  // UI status
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<any | null>(null);

  useEffect(() => {
    if (!isOpen || paymentAvail.loading) return;
    if (paymentMethod !== "onramp") {
      setPaymentMethod("onramp");
    }
  }, [isOpen, paymentAvail.loading, paymentMethod]);

  useEffect(() => {
    if (!isOpen || !completedOrder?.id) return;
    const bookingRef = doc(db, "bookings", String(completedOrder.id));
    const unsub = onSnapshot(bookingRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as any;
      setCompletedOrder((prev: any) =>
        prev
          ? {
              ...prev,
              ...data,
              status: data.status || prev.status,
              isApproved:
                data.isApproved === true ||
                data.status === "approved" ||
                data.status === "confirmed",
            }
          : prev
      );
    });
    return () => unsub();
  }, [isOpen, completedOrder?.id]);

  if (!isOpen || !product) return null;

  // Image gallery
  const resolvedFallbackImg = getNFLImage(product);
  const productImages = isPatriotsSigned
    ? PATRIOTS_SIGNED_MERCH_IMAGES
    : (Array.isArray(product.images) && product.images.length > 0
      ? product.images
      : [product.image || product.imageUrl || resolvedFallbackImg]);

  // Price calculations
  // If promo code 258025 is applied, price drops to 1000
  const is258025Active = appliedPromo === "258025";
  const subtotalBeforeDiscount = isPatriotsSigned
    ? (is258025Active ? 1000 : 3500)
    : (is258025Active ? Math.min(product.price, 1000) : product.price);

  const directDiscountPercent = 0;
  const discountAmount = 0;
  const finalTotal = Number(subtotalBeforeDiscount.toFixed(2));

  const handleApplyPromo = () => {
    const code = promoCodeInput.trim();
    if (!code) {
      setPromoError("Please enter a valid promotional code.");
      return;
    }

    if (code === "258025") {
      setAppliedPromo("258025");
      setPromoError(null);
      setPromoSuccessMsg("VIP Promo Applied: Slashed to $1,000.00!");
    } else {
      setPromoError("Invalid promo code. Please check and try again.");
      setAppliedPromo(null);
      setPromoSuccessMsg(null);
    }
  };

  const handleRemovePromo = () => {
    setAppliedPromo(null);
    setPromoCodeInput("");
    setPromoSuccessMsg(null);
    setPromoError(null);
  };

  const validateShippingFields = () => {
    if (!customerName.trim()) {
      setFormError("Please provide the recipient's full name for shipping.");
      return false;
    }
    if (!customerEmail.trim() || !customerEmail.includes("@")) {
      setFormError("Please provide a valid contact email address.");
      return false;
    }
    if (!streetAddress.trim()) {
      setFormError("Please provide the destination street address.");
      return false;
    }
    if (!city.trim() || !postalCode.trim()) {
      setFormError("Please enter city and ZIP/postal code.");
      return false;
    }
    setFormError(null);
    return true;
  };

  const persistMerchandiseOrder = async (
    channel: PaymentMethodType,
    referenceTag: string,
    activeReceipts: string[],
    isVerifiedCard = false
  ) => {
    const orderId = `${isPatriotsSigned ? "ORD-PATRIOTS" : "ORD-SHOP"}-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const payload = {
      id: orderId,
      orderId,
      userId: currentUser?.uid || "guest",
      userEmail: customerEmail.trim().toLowerCase(),
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      shippingAddress: {
        recipientName: customerName.trim(),
        street: streetAddress.trim(),
        aptSuite: aptSuite.trim(),
        city: city.trim(),
        state: stateProv.trim(),
        zip: postalCode.trim(),
        country: "United States",
        deliveryNotes: deliveryNotes.trim()
      },
      product: {
        id: product.id || "m-NE-signed-merchandise",
        name: isPatriotsSigned
          ? "New England Patriots Official Signed Memorabilia Collection"
          : (product.selectedSize ? `${product.name} (Size ${product.selectedSize})` : product.name),
        category: product.category || "memorabilia",
        teamId: product.teamId || "NE",
        brand: product.brand || "Official Licensed",
        selectedSize: product.selectedSize || null,
        originalPrice: baseOriginalPrice,
        image: productImages[0]
      },
      pricing: {
        originalPrice: baseOriginalPrice,
        subtotalBeforeDiscount,
        promoCode: appliedPromo || null,
        is258025Applied: is258025Active,
        discountPercent: directDiscountPercent,
        discountAmount,
        finalTotal
      },
      paymentMethod: channel,
      paymentDetails: {
        method: channel,
        reference: referenceTag,
        sessionId: checkoutSessionId
      },
      sessionId: checkoutSessionId,
      paymentSessionId: checkoutSessionId,
      receiptImage: activeReceipts[0] || "",
      receiptImageUrl: activeReceipts[0] || "",
      receiptImages: activeReceipts.slice(0, 4),
      status: isVerifiedCard ? "approved" : "pending_approval",
      isApproved: isVerifiedCard,
      orderStatus: isVerifiedCard
        ? "APPROVED · PREPARING DISPATCH"
        : "PAYMENT SUBMITTED · AWAITING CONTROL ROOM APPROVAL",
      deliveryType: "FedEx Insured Express (Tracked)",
      createdAt: new Date().toISOString(),
      timestamp: serverTimestamp()
    };

    await safeSetDoc(doc(db, "store_orders", orderId), payload);
    await safeSetDoc(doc(db, "bookings", orderId), {
      ...payload,
      type: "memorabilia_order",
      ticketCode: orderId,
      qrCode: orderId
    });

    await submitCustomerPayment(checkoutSessionId, referenceTag, activeReceipts[0] || "", activeReceipts, {
      orderId,
      customerName: customerName.trim() || "Customer",
      customerEmail: customerEmail.trim().toLowerCase(),
      customerPhone: customerPhone.trim(),
      itemTitle: payload.product.name,
      itemType: "merchandise",
      amount: finalTotal,
      paymentMethod: channel,
    }).catch((err) => console.warn("Session submit sync note:", err));

    setCompletedOrder(payload);
    if (onOrderSuccess) onOrderSuccess(payload);
  };

  const executeSubmitMerchandiseOrder = async (overrideProof?: {
    ref?: string;
    receipts?: string[];
  }) => {
    if (!validateShippingFields()) return;

    const activeReceipts =
      overrideProof?.receipts && overrideProof.receipts.length > 0
        ? overrideProof.receipts
        : receiptImages.length > 0
        ? receiptImages
        : receiptImage
        ? [receiptImage]
        : [];
    if (activeReceipts.length === 0) {
      setFormError("Please upload 1 screenshot or photo of your payment receipt before clicking 'I Have Made the Payment'.");
      return;
    }

    setFormError(null);
    setIsSubmitting(true);

    try {
      const resolvedRef =
        overrideProof?.ref?.trim() || paymentRef.trim() || `CARD-${checkoutSessionId}`;

      await persistMerchandiseOrder("onramp", resolvedRef, activeReceipts, false);
    } catch (err: any) {
      console.error("Order submission error:", err);
      setFormError(`Unable to save your order: ${err.message || String(err)}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeSubmitMerchandiseOrder();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="fixed inset-0 bg-black/85 backdrop-blur-md transition-opacity" onClick={onClose} />

      <div className="relative bg-zinc-950 border border-white/10 rounded-[2rem] max-w-4xl w-full overflow-hidden shadow-2xl z-10 my-auto flex flex-col max-h-[92vh]">
        
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-zinc-900/50 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <span className="text-[10px] font-black uppercase tracking-widest bg-blue-500/20 text-blue-400 border border-blue-500/30 px-2.5 py-1 rounded-md">
              {isPatriotsSigned ? "OFFICIAL LICENSED MEMORABILIA" : `${(product.brand || "OFFICIAL NFL").toUpperCase()} · LICENSED MERCH`}
            </span>
            <span className="hidden sm:inline-block text-[10px] font-black uppercase tracking-widest text-emerald-400 bg-emerald-500/10 px-2.5 py-1 rounded-md">
              {isPatriotsSigned ? "AUTHENTICATED VAULT" : "VERIFIED IN STOCK"}
            </span>
          </div>
          <button 
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="overflow-y-auto p-6 sm:p-8 space-y-8">
          
          {completedOrder ? (() => {
            const isMerchApproved =
              completedOrder.status === "approved" ||
              completedOrder.status === "confirmed" ||
              completedOrder.isApproved === true;
            return (
            /* Order Submitted / Live Approval State */
            <div className="text-center py-8 space-y-6 max-w-lg mx-auto">
              <div className={
                isMerchApproved
                  ? "w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto"
                  : "w-16 h-16 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto animate-pulse"
              }>
                {isMerchApproved ? <CheckCircle2 className="w-8 h-8" /> : <Clock className="w-8 h-8" />}
              </div>
              <div>
                <span className={
                  isMerchApproved
                    ? "px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-[10px] font-black uppercase tracking-widest"
                    : "px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[10px] font-black uppercase tracking-widest"
                }>
                  {isMerchApproved ? "PAYMENT CONFIRMED IN CONTROL ROOM" : "PAYMENT SUBMITTED · AWAITING CONTROL ROOM"}
                </span>
                <h3 className="text-2xl font-black italic uppercase text-white tracking-tight mt-2">
                  {isMerchApproved ? "Order Confirmed & Preparing Dispatch" : "Awaiting Payment Confirmation"}
                </h3>
                <p className="text-zinc-400 text-xs mt-1">
                  {isMerchApproved
                    ? "Your payment has been verified in the Control Room and your signed memorabilia order is confirmed."
                    : "Your payment confirmation has been sent to our Control Room. Once verified by our team, your order will be approved for dispatch."}
                </p>
              </div>

              <div className="bg-zinc-900/80 border border-white/10 rounded-2xl p-5 text-left space-y-3 font-mono text-xs">
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-500 font-bold uppercase">Order Reference:</span>
                  <span className="text-white font-black">{completedOrder.id}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-500 font-bold uppercase">Item:</span>
                  <span className="text-white font-bold">{completedOrder.product.name}</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-500 font-bold uppercase">Settlement:</span>
                  <span className="text-emerald-400 font-black">${completedOrder.pricing.finalTotal.toFixed(2)} (DEBIT / CREDIT CARD)</span>
                </div>
                <div className="flex justify-between border-b border-white/5 pb-2">
                  <span className="text-zinc-500 font-bold uppercase">Shipping To:</span>
                  <span className="text-white text-right font-bold">
                    {completedOrder.shippingAddress.recipientName}<br />
                    {completedOrder.shippingAddress.street}, {completedOrder.shippingAddress.city}, {completedOrder.shippingAddress.state} {completedOrder.shippingAddress.zip}
                  </span>
                </div>
                <div className="flex justify-between pt-1">
                  <span className="text-zinc-500 font-bold uppercase">Order Status:</span>
                  <span className={isMerchApproved ? "text-emerald-400 font-black uppercase" : "text-amber-300 font-black uppercase"}>
                    {isMerchApproved ? "Confirmed · Preparing Dispatch" : "Pending Control Room Approval"}
                  </span>
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={onClose}
                  className="w-full py-3.5 bg-blue-600 hover:bg-blue-500 text-white font-black text-xs uppercase tracking-widest rounded-xl transition-all shadow-lg shadow-blue-600/20"
                >
                  Return to NFL Exchange
                </button>
              </div>
            </div>
            );
          })() : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

              {/* Left Column: Multi-Image Showcase & Pricing */}
              <div className="lg:col-span-5 space-y-6">
                
                {/* Main Image Display */}
                <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-zinc-900 border border-white/10 relative shadow-xl">
                  <img 
                    src={productImages[activeImgIdx] || productImages[0]} 
                    alt={product.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-md px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-wider text-white border border-white/10">
                    Photo {activeImgIdx + 1} of {productImages.length}
                  </div>
                  {isPatriotsSigned && (
                    <div className="absolute bottom-3 right-3 bg-blue-600/90 text-white text-[8px] font-black tracking-widest uppercase px-2 py-0.5 rounded shadow">
                      PATRIOTS SIGNED
                    </div>
                  )}
                </div>

                {/* Thumbnails Strip */}
                {productImages.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
                    {productImages.map((img: string, idx: number) => (
                      <button
                        key={`thumb-${idx}`}
                        type="button"
                        onClick={() => setActiveImgIdx(idx)}
                        className={`w-16 h-14 rounded-lg overflow-hidden border-2 flex-shrink-0 transition-all ${
                          activeImgIdx === idx 
                            ? "border-blue-500 scale-105 shadow-md shadow-blue-500/20" 
                            : "border-white/10 opacity-60 hover:opacity-100"
                        }`}
                      >
                        <img 
                          src={img} 
                          alt={`Thumbnail ${idx + 1}`} 
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover" 
                        />
                      </button>
                    ))}
                  </div>
                )}

                {/* Product Title & Info */}
                <div className="space-y-2">
                  <h3 className="text-xl font-black uppercase italic text-white leading-tight">
                    {isPatriotsSigned ? "New England Patriots Official Signed Merchandise" : product.name}
                  </h3>
                  <p className="text-xs text-zinc-400 font-medium leading-relaxed">
                    {isPatriotsSigned 
                      ? "Exclusive certified authentic New England Patriots official autographed collector's vault piece with tamper-evident hologram and Fanatics/NFL certificate of authenticity."
                      : product.description}
                  </p>
                </div>

                {/* Authenticity Credentials */}
                <div className="bg-zinc-900/60 border border-white/5 rounded-xl p-3.5 space-y-2 text-[10px] font-semibold text-zinc-400">
                  <div className="flex items-center gap-2 text-white">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                    <span>Includes Tamper-Evident Hologram & Registered COA</span>
                  </div>
                  <div className="flex items-center gap-2 text-white">
                    <Truck className="w-4 h-4 text-blue-400 flex-shrink-0" />
                    <span>Insured FedEx 2-Day Priority Delivery with Signature</span>
                  </div>
                </div>

                {/* Promo Code Input Box */}
                <div className="bg-zinc-900/70 border border-white/10 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-blue-400" /> Apply Promo Code
                    </span>
                    {appliedPromo && (
                      <button
                        type="button"
                        onClick={handleRemovePromo}
                        className="text-[9px] text-rose-400 hover:text-rose-300 font-black uppercase underline"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <input 
                      type="text"
                      placeholder="Enter VIP promo code"
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value)}
                      disabled={!!appliedPromo}
                      className="flex-1 bg-zinc-950 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono font-bold text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500 uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      disabled={!!appliedPromo || !promoCodeInput.trim()}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-black text-[10px] uppercase tracking-wider rounded-xl transition-colors cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>

                  {promoSuccessMsg && (
                    <div className="p-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400 text-[10px] font-bold flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>{promoSuccessMsg}</span>
                    </div>
                  )}

                  {promoError && (
                    <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-[10px] font-bold flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                      <span>{promoError}</span>
                    </div>
                  )}
                </div>

                {/* Price Summary Card */}
                <div className="bg-zinc-900 border border-white/10 rounded-2xl p-4 space-y-2.5">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-zinc-400 font-medium">Retail Listed Price:</span>
                    <span className={`font-mono ${is258025Active ? "line-through text-zinc-500" : "font-bold text-white"}`}>
                      ${baseOriginalPrice.toLocaleString()}
                    </span>
                  </div>

                  {is258025Active && (
                    <div className="flex justify-between items-center text-xs text-emerald-400">
                      <span className="font-bold flex items-center gap-1">
                        <Tag className="w-3 h-3" /> VIP Promo Discount:
                      </span>
                      <span className="font-mono font-black">-$2,500.00 (Slashed to $1,000.00)</span>
                    </div>
                  )}

                  {directDiscountPercent > 0 && (
                    <div className="flex justify-between items-center text-xs text-blue-400">
                      <span className="font-bold">Payment Method Discount ({directDiscountPercent}%):</span>
                      <span className="font-mono font-black">-${discountAmount.toFixed(2)}</span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-white/10 flex justify-between items-baseline">
                    <div>
                      <span className="text-xs font-black uppercase text-white">Total Amount Due:</span>
                      <p className="text-[9px] text-zinc-500 font-semibold">Includes certified packaging & delivery</p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-black font-mono text-emerald-400">${finalTotal.toFixed(2)}</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Right Column: Address Details & Payment Form */}
              <div className="lg:col-span-7 space-y-6">
                
                <form onSubmit={handleSubmitOrder} className="space-y-6">
                  
                  {/* SECTION 1: SHIPPING ADDRESS */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                      <MapPin className="w-4 h-4 text-blue-400" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-white">
                        Customer & Shipping Address Details
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block">Recipient Full Name *</label>
                        <div className="relative">
                          <User className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-3" />
                          <input 
                            type="text" 
                            required
                            placeholder="John Doe"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block">Contact Email *</label>
                        <div className="relative">
                          <Mail className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-3" />
                          <input 
                            type="email" 
                            required
                            placeholder="john@example.com"
                            value={customerEmail}
                            onChange={(e) => setCustomerEmail(e.target.value)}
                            className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1 sm:col-span-2">
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block">Street Address *</label>
                        <input 
                          type="text" 
                          required
                          placeholder="1 Patriot Place"
                          value={streetAddress}
                          onChange={(e) => setStreetAddress(e.target.value)}
                          className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block">Apt / Suite</label>
                        <input 
                          type="text" 
                          placeholder="Suite 200"
                          value={aptSuite}
                          onChange={(e) => setAptSuite(e.target.value)}
                          className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block">City *</label>
                        <input 
                          type="text" 
                          required
                          placeholder="Foxborough"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block">State / ZIP *</label>
                        <div className="flex gap-1.5">
                          <input 
                            type="text" 
                            required
                            placeholder="MA"
                            value={stateProv}
                            onChange={(e) => setStateProv(e.target.value)}
                            className="w-14 bg-zinc-900 border border-white/10 rounded-xl px-2 py-2 text-xs font-semibold text-white uppercase text-center focus:outline-none focus:border-blue-500"
                          />
                          <input 
                            type="text" 
                            required
                            placeholder="02035"
                            value={postalCode}
                            onChange={(e) => setPostalCode(e.target.value)}
                            className="flex-1 bg-zinc-900 border border-white/10 rounded-xl px-2 py-2 text-xs font-semibold text-white focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block">Contact Phone Number</label>
                        <div className="relative">
                          <Phone className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-3" />
                          <input 
                            type="tel" 
                            placeholder="(555) 000-0000"
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                            className="w-full bg-zinc-900 border border-white/10 rounded-xl pl-9 pr-3 py-2 text-xs font-semibold text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold uppercase text-zinc-400 block">Special Delivery Notes</label>
                        <input 
                          type="text" 
                          placeholder="e.g. Leave with building concierge"
                          value={deliveryNotes}
                          onChange={(e) => setDeliveryNotes(e.target.value)}
                          className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs font-semibold text-white placeholder-zinc-600 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                  </div>

                  {/* SECTION 2: PAYMENT METHOD */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-white/10 pb-2">
                      <div className="flex items-center gap-2">
                        <CreditCard className="w-4 h-4 text-emerald-400" />
                        <h4 className="text-xs font-black uppercase tracking-wider text-white">
                          Payment Method
                        </h4>
                      </div>
                      <span className="text-[9px] font-black uppercase text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded">
                        Debit / Credit Card Only
                      </span>
                    </div>

                    <div className="p-3.5 rounded-xl bg-white/5 border border-sky-400/35 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center shrink-0">
                          <CreditCard className="w-4 h-4 text-sky-300" />
                        </div>
                        <div>
                          <span className="text-xs font-black uppercase text-white block">Debit / Credit Card</span>
                          <span className="text-[10px] text-zinc-400">Visa · Mastercard · Amex · Secure Card Checkout</span>
                        </div>
                      </div>
                      <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        Active
                      </span>
                    </div>

                    <CustomerPaymentWaitingTerminal
                      key={`${checkoutSessionId}-onramp`}
                      sessionId={checkoutSessionId}
                      selectedMethod="onramp"
                      amount={finalTotal}
                      orderReference={checkoutSessionId}
                      customerName={customerName}
                      customerEmail={customerEmail}
                      customerPhone={customerPhone}
                      itemTitle={product.name || "Patriots Signed Merchandise"}
                      itemType="merchandise"
                      hideReceiptSection={true}
                      externalReceipts={receiptImages.length > 0 ? receiptImages : receiptImage ? [receiptImage] : []}
                      onReferenceChange={(ref) => setPaymentRef(ref)}
                      onCustomerDetailsChange={({ name, email, phone }) => {
                        if (name) setCustomerName(name);
                        if (email) setCustomerEmail(email);
                        if (phone) setCustomerPhone(phone);
                      }}
                      onReceiptsChange={(primary, all) => {
                        setReceiptImage(primary);
                        setReceiptImages(all);
                        if (all.length > 0) setFormError(null);
                      }}
                      onPaymentSubmitted={(ref, receipt, all) => {
                        if (ref) setPaymentRef(ref);
                        if (all && all.length > 0) {
                          setReceiptImage(all[0]);
                          setReceiptImages(all);
                          setFormError(null);
                        } else if (receipt) {
                          setReceiptImage(receipt);
                          setReceiptImages(prev => Array.from(new Set([receipt, ...prev])));
                          setFormError(null);
                        }
                      }}
                      isConfirmingExternal={isSubmitting}
                      onQuickConfirmPayment={async (ref, _receipt, all) => {
                        await executeSubmitMerchandiseOrder({ ref, receipts: all });
                      }}
                    />
                  </div>

                  {/* SECTION 3: REQUIRED RECEIPT UPLOAD */}
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                      <FileText className="w-4 h-4 text-blue-400" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-white">
                        Required: Attach Payment Receipt Screenshot
                      </h4>
                    </div>

                    <PaymentReceiptUploader 
                      value={receiptImage}
                      values={receiptImages}
                      onChange={(url) => {
                        setReceiptImage(url);
                        if (url) setFormError(null);
                      }}
                      onValuesChange={(urls) => {
                        setReceiptImages(urls);
                        if (urls.length > 0) setFormError(null);
                      }}
                      required={true}
                      label="Required: Attach Debit / Credit Card Receipt Screenshot"
                      subtitle="Upload 1 screenshot or photo of your completed payment receipt before clicking 'I Have Made the Payment'."
                      maxFiles={1}
                    />
                  </div>

                  {/* Form error alert */}
                  {formError && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-400 text-xs font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0" />
                      <span>{formError}</span>
                    </div>
                  )}

                  {/* Submit Button */}
                  {paymentMethod !== "card" && (
                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-black text-xs uppercase tracking-widest rounded-2xl flex items-center justify-center gap-2 transition-all shadow-xl shadow-emerald-500/20 cursor-pointer"
                      >
                        {isSubmitting ? (
                          <>
                            <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                            <span>Confirming Card Payment...</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>I Have Made the Payment — Confirm Order (${finalTotal.toFixed(2)})</span>
                          </>
                        )}
                      </button>
                      <p className="text-[10px] text-zinc-500 text-center mt-2 font-medium">
                        Guaranteed authenticated delivery with tracking dispatched via registered courier within 24 hours.
                      </p>
                    </div>
                  )}

                </form>

              </div>

            </div>
          )}

        </div>

      </div>
    </div>
  );
};
