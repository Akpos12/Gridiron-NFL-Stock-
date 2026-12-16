import React from "react";
import { PaymentMethodType } from "../../services/paymentControlService";
import { PaymentsUnavailableNotice } from "./PaymentsUnavailableNotice";

interface CustomerPaymentWaitingTerminalProps {
  sessionId: string;
  selectedMethod: PaymentMethodType;
  amount: number;
  orderReference?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  itemTitle: string;
  itemType: "ticket" | "experience" | "merchandise" | "deposit";
  hideReceiptSection?: boolean;
  externalReceipts?: string[];
  onReferenceChange?: (referenceTag: string) => void;
  onCustomerDetailsChange?: (details: { name: string; email: string; phone: string }) => void;
  onSwitchToOnramp?: () => void;
  onSwitchToMethod?: (method: PaymentMethodType) => void;
  onReceiptsChange?: (receiptUrl: string, receiptUrls: string[]) => void;
  onPaymentSubmitted?: (referenceTag: string, receiptUrl: string, receiptUrls?: string[]) => void;
  onQuickConfirmPayment?: (referenceTag: string, receiptUrl: string, receiptUrls?: string[]) => void | Promise<void>;
  onReceiptPromptRequired?: () => void;
  isConfirmingExternal?: boolean;
  quickConfirmLabel?: string;
}

export const CustomerPaymentWaitingTerminal: React.FC<CustomerPaymentWaitingTerminalProps> = ({
  sessionId,
  orderReference,
}) => {
  return <PaymentsUnavailableNotice referenceId={orderReference || sessionId} />;
};
