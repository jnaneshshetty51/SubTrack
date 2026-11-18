import { APP_CONFIG } from '../constants/app';
import { CurrencyCode } from '../types';

/**
 * Formats an integer rupees string using the Indian numbering system (lakhs/crores: e.g. 1,24,999).
 */
export function formatIndianIntegerGrouping(integerString: string): string {
  const clean = integerString.replace(/^0+(?=\d)/, '');
  if (clean.length <= 3) {
    return clean;
  }
  const lastThree = clean.slice(-3);
  const leading = clean.slice(0, -3);
  const groupedLeading = leading.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedLeading},${lastThree}`;
}

/**
 * Formats minor currency units (paise) into Indian Rupee representation (e.g. ₹1,24,999.00).
 * Rounds only at this final display formatting step.
 */
export function formatInrFromMinorUnits(
  amountMinorExact: number,
  options: { alwaysShowDecimals?: boolean; currencySymbol?: string } = {}
): string {
  const {
    alwaysShowDecimals = true,
    currencySymbol = APP_CONFIG.currencySymbol,
  } = options;

  if (!Number.isFinite(amountMinorExact)) {
    return `${currencySymbol}0.00`;
  }

  const isNegative = amountMinorExact < 0;
  const roundedPaise = Math.round(Math.abs(amountMinorExact));
  const rupees = Math.floor(roundedPaise / 100);
  const paise = roundedPaise % 100;

  const groupedRupees = formatIndianIntegerGrouping(String(rupees));
  const showDecimals = alwaysShowDecimals || paise !== 0;
  const decimalSuffix = showDecimals ? `.${String(paise).padStart(2, '0')}` : '';

  return `${isNegative ? '-' : ''}${currencySymbol}${groupedRupees}${decimalSuffix}`;
}

/**
 * Formats a subscription's billing amount in its own currency.
 */
export function formatSubscriptionOriginalAmount(
  amountMinor: number,
  currency: string = APP_CONFIG.defaultCurrency
): string {
  if (currency.toUpperCase() === 'INR') {
    return formatInrFromMinorUnits(amountMinor, { alwaysShowDecimals: true });
  }
  const roundedMinor = Math.round(Math.abs(amountMinor));
  const major = (roundedMinor / 100).toFixed(2);
  return `${currency.toUpperCase()} ${major}`;
}

/**
 * Checks whether a currency code is INR.
 */
export function isInrCurrency(currency?: string | CurrencyCode): boolean {
  return (currency ?? APP_CONFIG.defaultCurrency).toUpperCase() === 'INR';
}
