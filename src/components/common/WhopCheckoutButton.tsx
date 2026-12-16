import React from "react";
import { PaymentsUnavailableNotice } from "./PaymentsUnavailableNotice";

export const CEEDEE_WHOP_CHECKOUT_URL = "";
export const ENQUIRY_WHOP_CHECKOUT_URL = "";

interface WhopCheckoutButtonProps {
  className?: string;
  compact?: boolean;
  label?: string;
  sublabel?: string;
  href?: string;
}

export const WhopLogoMark: React.FC<{ className?: string }> = () => null;

export const WhopCheckoutButton: React.FC<WhopCheckoutButtonProps> = ({
  className,
  compact = false,
}) => {
  return <PaymentsUnavailableNotice className={className} compact={compact} />;
};
