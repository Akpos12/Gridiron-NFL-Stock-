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
  const cardAllowed = false;

  const hasUsdcPreset = Boolean(presets?.usdcAddress?.trim());
  const hasBtcpayPreset = Boolean(presets?.btcpayUrl?.trim());
  const hasCryptoPreset = hasUsdcPreset || hasBtcpayPreset || Boolean(presets?.btcAddress?.trim());
  const hasOnrampReady = false;
  const hasZellePreset = false;
  const hasPaypalPreset = false;
  const hasCashAppPreset = true;
  const hasVenmoPreset = false;
  const hasBankPreset = false;

  const hideCashApp = Boolean(options?.hideCashApp);

  const configuredZeroKycMethods = useMemo(
    () => getConfiguredZeroKycMethods(presets, { hideCashApp }),
    [presets, hideCashApp]
  );

  const getPreferredDefaultMethod = useCallback(
    (_prefs?: {
      hideCashApp?: boolean;
      allowSlotHold?: boolean;
    }): PaymentMethodType | "slot_hold" => {
      return "cashapp";
    },
    []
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
