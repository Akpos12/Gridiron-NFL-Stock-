import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ControlRoomPaymentPresets,
  PaymentMethodType,
  buildOnrampCheckoutUrl,
  fetchPaymentGatewayStatus,
  getConfiguredZeroKycMethods,
  mergeDefaultControlRoomPresets,
  subscribeToControlRoomPaymentPresets,
} from "../services/paymentControlService";

export interface PaymentAvailabilityState {
  loading: boolean;
  stripeConfigured: boolean;
  cardLinkConfigured: boolean;
  cardAllowed: boolean;
  presets: ControlRoomPaymentPresets | null;
  hasCryptoPreset: boolean;
  hasUsdcPreset: boolean;
  hasBtcpayPreset: boolean;
  hasOnrampReady: boolean;
  hasZellePreset: boolean;
  hasPaypalPreset: boolean;
  hasCashAppPreset: boolean;
  hasVenmoPreset: boolean;
  hasBankPreset: boolean;
  configuredZeroKycMethods: PaymentMethodType[];
  getPreferredDefaultMethod: (options?: {
    hideCashApp?: boolean;
    allowSlotHold?: boolean;
  }) => PaymentMethodType | "slot_hold";
}

export function usePaymentAvailability(options?: { hideCashApp?: boolean }): PaymentAvailabilityState {
  const [stripeConfigured, setStripeConfigured] = useState(false);
  const [configLoaded, setConfigLoaded] = useState(false);
  const [presets, setPresets] = useState<ControlRoomPaymentPresets | null>(() =>
    mergeDefaultControlRoomPresets(null)
  );
  const [presetsLoaded, setPresetsLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetchPaymentGatewayStatus()
      .then((res) => {
        if (!active) return;
        setStripeConfigured(res.stripeConfigured);
        setConfigLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setStripeConfigured(false);
        setConfigLoaded(true);
      });

    const unsub = subscribeToControlRoomPaymentPresets((data) => {
      if (!active) return;
      setPresets(data || mergeDefaultControlRoomPresets(null));
      setPresetsLoaded(true);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const cardLinkConfigured = Boolean(presets?.cardPaymentLink?.trim());
  const cardAllowed = stripeConfigured || cardLinkConfigured;

  const hasUsdcPreset = Boolean(presets?.usdcAddress?.trim());
  const hasBtcpayPreset = Boolean(presets?.btcpayUrl?.trim());
  const hasCryptoPreset = Boolean(
    hasUsdcPreset ||
      hasBtcpayPreset ||
      presets?.btcAddress?.trim() ||
      presets?.usdtAddress?.trim() ||
      presets?.ethAddress?.trim()
  );
  const hasOnrampReady = Boolean(buildOnrampCheckoutUrl(presets, 100));
  const hasZellePreset = Boolean(presets?.zelleEmail?.trim());
  const hasPaypalPreset = Boolean(presets?.paypalEmail?.trim() || presets?.paypalMeHandle?.trim());
  const hasCashAppPreset = Boolean(presets?.cashappTag?.trim());
  const hasVenmoPreset = Boolean(presets?.venmoHandle?.trim());
  const hasBankPreset = Boolean(presets?.bankAccountNumber?.trim() || presets?.bankName?.trim());

  const hideCashApp = Boolean(options?.hideCashApp);

  const configuredZeroKycMethods = useMemo(
    () => getConfiguredZeroKycMethods(presets, { hideCashApp }),
    [presets, hideCashApp]
  );

  const getPreferredDefaultMethod = useCallback(
    (prefs?: {
      hideCashApp?: boolean;
      allowSlotHold?: boolean;
    }): PaymentMethodType | "slot_hold" => {
      if (hasZellePreset) return "zelle";
      if (hasCashAppPreset && !prefs?.hideCashApp) return "cashapp";
      if (hasVenmoPreset) return "venmo";
      if (hasPaypalPreset) return "paypal";
      if (hasCryptoPreset) return "crypto";
      if (hasBankPreset) return "bank";
      if (cardAllowed) return "card";
      if (hasOnrampReady) return "onramp";
      return prefs?.allowSlotHold ? "slot_hold" : "zelle";
    },
    [
      cardAllowed,
      hasZellePreset,
      hasCashAppPreset,
      hasVenmoPreset,
      hasPaypalPreset,
      hasCryptoPreset,
      hasBankPreset,
      hasOnrampReady,
    ]
  );

  const loading = !(configLoaded && presetsLoaded);

  return useMemo(
    () => ({
      loading,
      stripeConfigured,
      cardLinkConfigured,
      cardAllowed,
      presets,
      hasCryptoPreset,
      hasUsdcPreset,
      hasBtcpayPreset,
      hasOnrampReady,
      hasZellePreset,
      hasPaypalPreset,
      hasCashAppPreset,
      hasVenmoPreset,
      hasBankPreset,
      configuredZeroKycMethods,
      getPreferredDefaultMethod,
    }),
    [
      loading,
      stripeConfigured,
      cardLinkConfigured,
      cardAllowed,
      presets,
      hasCryptoPreset,
      hasUsdcPreset,
      hasBtcpayPreset,
      hasOnrampReady,
      hasZellePreset,
      hasPaypalPreset,
      hasCashAppPreset,
      hasVenmoPreset,
      hasBankPreset,
      configuredZeroKycMethods,
      getPreferredDefaultMethod,
    ]
  );
}
