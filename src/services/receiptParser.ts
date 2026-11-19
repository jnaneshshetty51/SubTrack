import {
  BillingCycle,
  BillingUnit,
  SubscriptionCategory,
} from '../types';
import {
  advanceRenewalCalendarDate,
  formatCalendarDateParts,
  getTodayCalendarDateString,
  parseCalendarDate,
} from '../utils/date';
import { isValidCalendarDate } from '../utils/validation';

export interface ServicePreset {
  id: string;
  name: string;
  shortName: string;
  amount: string;
  category: SubscriptionCategory;
  billingCycle: BillingCycle;
  billingInterval: number;
  billingUnit: BillingUnit;
  cancellationUrl: string;
  /** Uppercase keywords/substrings used to match bank SMS & email receipts */
  aliases: ReadonlyArray<string>;
}

export const POPULAR_SERVICE_PRESETS: ReadonlyArray<ServicePreset> = [
  {
    id: 'netflix',
    name: 'Netflix',
    shortName: 'Netflix',
    amount: '649',
    category: 'entertainment',
    billingCycle: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
    cancellationUrl: 'https://www.netflix.com/youraccount',
    aliases: ['NETFLIX', 'NETFLIX.COM', 'NETFLIX INDIA'],
  },
  {
    id: 'spotify',
    name: 'Spotify',
    shortName: 'Spotify',
    amount: '119',
    category: 'music',
    billingCycle: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
    cancellationUrl: 'https://www.spotify.com/account/overview/',
    aliases: ['SPOTIFY', 'SPOTIFY AB', 'SPOTIFY INDIA'],
  },
  {
    id: 'youtube-premium',
    name: 'YouTube Premium',
    shortName: 'YouTube',
    amount: '149',
    category: 'entertainment',
    billingCycle: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
    cancellationUrl: 'https://www.youtube.com/paid_memberships',
    aliases: ['YOUTUBE PREMIUM', 'GOOGLE *YOUTUBE', 'YOUTUBE MUSIC', 'YOUTUBEPREMIUM'],
  },
  {
    id: 'amazon-prime',
    name: 'Amazon Prime',
    shortName: 'Prime',
    amount: '1499',
    category: 'shopping',
    billingCycle: 'yearly',
    billingInterval: 1,
    billingUnit: 'year',
    cancellationUrl: 'https://www.amazon.in/gp/primecentral',
    aliases: ['AMAZON PRIME', 'PRIME VIDEO', 'AMZN PRIME', 'AMAZONPRIME'],
  },
  {
    id: 'jiohotstar',
    name: 'JioHotstar',
    shortName: 'JioHotstar',
    amount: '299',
    category: 'entertainment',
    billingCycle: 'quarterly',
    billingInterval: 3,
    billingUnit: 'month',
    cancellationUrl: 'https://www.hotstar.com/in/mypage',
    aliases: ['JIOHOTSTAR', 'HOTSTAR', 'DISNEY+ HOTSTAR', 'JIOCINEMA', 'NOVI DIGITAL'],
  },
  {
    id: 'icloud-plus',
    name: 'iCloud+',
    shortName: 'iCloud+',
    amount: '75',
    category: 'cloud_storage',
    billingCycle: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
    cancellationUrl: 'https://support.apple.com/en-in/118428',
    aliases: ['ICLOUD', 'ICLOUD+', 'APPLE.COM/BILL', 'APPLE SERVICES'],
  },
  {
    id: 'google-one',
    name: 'Google One',
    shortName: 'Google One',
    amount: '130',
    category: 'cloud_storage',
    billingCycle: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
    cancellationUrl: 'https://one.google.com/settings',
    aliases: ['GOOGLE ONE', 'GOOGLE *GOOGLE ONE', 'GOOGLE STORAGE'],
  },
  {
    id: 'chatgpt-plus',
    name: 'ChatGPT Plus',
    shortName: 'ChatGPT',
    amount: '1999',
    category: 'productivity',
    billingCycle: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
    cancellationUrl: 'https://chatgpt.com',
    aliases: ['CHATGPT', 'OPENAI', 'OPENAI *CHATGPT'],
  },
  {
    id: 'swiggy-one',
    name: 'Swiggy One',
    shortName: 'Swiggy One',
    amount: '299',
    category: 'shopping',
    billingCycle: 'quarterly',
    billingInterval: 3,
    billingUnit: 'month',
    cancellationUrl: 'https://www.swiggy.com/my-account',
    aliases: ['SWIGGY ONE', 'SWIGGY', 'BUNDL TECHNOLOGIES'],
  },
  {
    id: 'zomato-gold',
    name: 'Zomato Gold',
    shortName: 'Zomato Gold',
    amount: '99',
    category: 'shopping',
    billingCycle: 'quarterly',
    billingInterval: 3,
    billingUnit: 'month',
    cancellationUrl: 'https://www.zomato.com',
    aliases: ['ZOMATO GOLD', 'ZOMATO'],
  },
  {
    id: 'apple-music',
    name: 'Apple Music',
    shortName: 'Apple Music',
    amount: '119',
    category: 'music',
    billingCycle: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
    cancellationUrl: 'https://music.apple.com',
    aliases: ['APPLE MUSIC'],
  },
  {
    id: 'microsoft-365',
    name: 'Microsoft 365',
    shortName: 'Microsoft 365',
    amount: '6199',
    category: 'productivity',
    billingCycle: 'yearly',
    billingInterval: 1,
    billingUnit: 'year',
    cancellationUrl: 'https://account.microsoft.com/services',
    aliases: ['MICROSOFT 365', 'OFFICE 365', 'MICROSOFT*365', 'MSFT *'],
  },
  {
    id: 'cult-fit',
    name: 'Cult.fit',
    shortName: 'Cult.fit',
    amount: '1499',
    category: 'fitness',
    billingCycle: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
    cancellationUrl: 'https://www.cult.fit',
    aliases: ['CULT.FIT', 'CULTFIT', 'CUREFIT'],
  },
  {
    id: 'notion-plus',
    name: 'Notion Plus',
    shortName: 'Notion',
    amount: '850',
    category: 'productivity',
    billingCycle: 'monthly',
    billingInterval: 1,
    billingUnit: 'month',
    cancellationUrl: 'https://www.notion.so',
    aliases: ['NOTION', 'NOTION LABS', 'NOTION.SO'],
  },
] as const;

export const SAMPLE_RECEIPT_SMS =
  'HDFC Bank: Rs. 649.00 debited from A/c **4821 on 18-Nov-26 towards NETFLIX.COM Monthly UPI AutoPay Mandate. Ref 632281994012.';

export type ParsedReceiptField =
  | 'name'
  | 'amount'
  | 'category'
  | 'billingCycle'
  | 'nextRenewalDate'
  | 'cancellationUrl';

export interface ParsedReceiptResult {
  name: string | null;
  amount: string | null;
  category: SubscriptionCategory | null;
  billingCycle: BillingCycle | null;
  billingInterval: number | null;
  billingUnit: BillingUnit | null;
  nextRenewalDate: string | null;
  cancellationUrl: string | null;
  detectedPresetId: string | null;
  matchedFields: ReadonlyArray<ParsedReceiptField>;
  confidence: 'high' | 'medium' | 'low';
}

const MONTH_NAME_MAP: Readonly<Record<string, number>> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function normalizeTwoDigitYear(yearNum: number): number {
  if (yearNum < 100) {
    return 2000 + yearNum;
  }
  return yearNum;
}

function buildValidDateString(
  year: number,
  month: number,
  day: number
): string | null {
  const normalizedYear = normalizeTwoDigitYear(year);
  const candidate = formatCalendarDateParts({
    year: normalizedYear,
    month,
    day,
  });
  return isValidCalendarDate(candidate) ? candidate : null;
}

/**
 * Extracts an INR amount string (up to 2 decimal places, without commas) from SMS or email text.
 */
export function extractAmountFromText(text: string): string | null {
  const patterns: RegExp[] = [
    // ₹649, ₹ 1,499.00, Rs. 649.00, Rs 199.50, INR 1,299.00
    /(?:₹|Rs\.?|INR)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i,
    // "debited by 649.00", "charged 199.50", "amount of 1499"
    /(?:debited(?:\s+by|\s+with)?|charged|amount(?:\s+of)?|paid|total)\s*(?:₹|Rs\.?|INR)?\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      const cleaned = match[1].replace(/,/g, '');
      const numeric = Number(cleaned);
      if (Number.isFinite(numeric) && numeric > 0 && numeric <= 10_000_000) {
        if (cleaned.includes('.')) {
          const [whole, frac] = cleaned.split('.');
          if (Number(frac) === 0) {
            return String(Number(whole));
          }
          return `${Number(whole)}.${frac.padEnd(2, '0').slice(0, 2)}`;
        }
        return String(Number(cleaned));
      }
    }
  }

  return null;
}

/**
 * Matches known subscription services from `POPULAR_SERVICE_PRESETS`.
 */
export function matchKnownServicePreset(text: string): ServicePreset | null {
  const upper = text.toUpperCase();
  // Prefer longer/more specific aliases first (e.g. "APPLE MUSIC" before "APPLE SERVICES")
  let bestMatch: { preset: ServicePreset; aliasLength: number } | null = null;

  for (const preset of POPULAR_SERVICE_PRESETS) {
    for (const alias of preset.aliases) {
      if (upper.includes(alias)) {
        if (!bestMatch || alias.length > bestMatch.aliasLength) {
          bestMatch = { preset, aliasLength: alias.length };
        }
      }
    }
  }

  return bestMatch ? bestMatch.preset : null;
}

/**
 * Fallback merchant extractor for unknown services in bank/UPI SMS or email receipts.
 */
export function extractFallbackMerchantName(text: string): string | null {
  const hasBillingContext =
    /(?:₹|Rs\.?|INR|debited|charged|spent|paid|payment|subscription|autopay|auto-pay|mandate|invoice|receipt|renewal|billing|merchant)/i.test(
      text
    );
  if (!hasBillingContext) {
    return null;
  }

  const patterns: RegExp[] = [
    /(?:towards|for|at|to|merchant[:\s]+|subscription(?:\s+to)?)\s+([A-Za-z][A-Za-z0-9.+&'\- ]{1,38})/i,
  ];

  const stopWordsRegex =
    /\b(?:monthly|yearly|annual|quarterly|weekly|upi|autopay|auto-pay|mandate|on|via|ref|reference|utr|txnid|ending|a\/c|account|card|is|has|been|for|rs|inr|debited|charged)\b.*$/i;

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) {
      let candidate = match[1]
        .replace(stopWordsRegex, '')
        .replace(/[.,;:\-–—]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();

      if (candidate.length >= 2 && candidate.length <= 50) {
        // Convert ALL-CAPS merchant codes like "FIGMA.COM" -> "Figma.com"
        if (candidate === candidate.toUpperCase()) {
          candidate = candidate
            .toLowerCase()
            .replace(
              /(^|[\s-])([a-z])/g,
              (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`
            );
        }
        return candidate;
      }
    }
  }

  return null;
}

/**
 * Infers billing cycle from receipt wording.
 */
export function extractBillingCycleFromText(text: string): {
  billingCycle: BillingCycle;
  billingInterval: number;
  billingUnit: BillingUnit;
} | null {
  const lower = text.toLowerCase();

  if (
    /\b(yearly|annual|annually|per\s+year|\/\s*yr|\/\s*year|12\s+months)\b/.test(
      lower
    )
  ) {
    return { billingCycle: 'yearly', billingInterval: 1, billingUnit: 'year' };
  }
  if (/\b(quarterly|every\s+3\s+months|3\s+months|\/\s*qtr)\b/.test(lower)) {
    return {
      billingCycle: 'quarterly',
      billingInterval: 3,
      billingUnit: 'month',
    };
  }
  if (/\b(weekly|per\s+week|\/\s*wk|\/\s*week)\b/.test(lower)) {
    return { billingCycle: 'weekly', billingInterval: 1, billingUnit: 'week' };
  }
  if (
    /\b(monthly|per\s+month|\/\s*mo|\/\s*month|every\s+month)\b/.test(lower)
  ) {
    return {
      billingCycle: 'monthly',
      billingInterval: 1,
      billingUnit: 'month',
    };
  }

  return null;
}

/**
 * Extracts a calendar date (`YYYY-MM-DD`) and whether it represents a future renewal date or a debit date.
 */
export function extractDateFromText(text: string): {
  dateStr: string;
  isExplicitFutureRenewal: boolean;
} | null {
  const renewalCueRegex =
    /(?:renews?\s+on|next\s+(?:billing|renewal|debit|charge)(?:\s+date)?|due\s+(?:on|date)|valid\s+(?:till|until)|expires?\s+on)/i;

  const extractCandidate = (
    segment: string
  ): string | null => {
    // 1. YYYY-MM-DD
    const isoMatch = segment.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (isoMatch) {
      const valid = buildValidDateString(
        Number(isoMatch[1]),
        Number(isoMatch[2]),
        Number(isoMatch[3])
      );
      if (valid) return valid;
    }

    // 2. DD-MMM-YYYY or DD MMM YYYY or DD-MMM-YY (e.g., 18-Nov-26, 25 Dec 2026)
    const dmyTextMatch = segment.match(
      /\b(\d{1,2})[\s\-/](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*[\s\-/,]+(\d{2,4})\b/i
    );
    if (dmyTextMatch) {
      const day = Number(dmyTextMatch[1]);
      const month = MONTH_NAME_MAP[dmyTextMatch[2].toLowerCase()];
      const year = Number(dmyTextMatch[3]);
      if (month) {
        const valid = buildValidDateString(year, month, day);
        if (valid) return valid;
      }
    }

    // 3. MMM DD, YYYY (e.g., Nov 25, 2026)
    const mdyTextMatch = segment.match(
      /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{2,4})\b/i
    );
    if (mdyTextMatch) {
      const month = MONTH_NAME_MAP[mdyTextMatch[1].toLowerCase()];
      const day = Number(mdyTextMatch[2]);
      const year = Number(mdyTextMatch[3]);
      if (month) {
        const valid = buildValidDateString(year, month, day);
        if (valid) return valid;
      }
    }

    // 4. DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY (Indian standard)
    const dmyNumericMatch = segment.match(
      /\b(\d{1,2})[/\-](\d{1,2})[/\-](\d{2,4})\b/
    );
    if (dmyNumericMatch) {
      const day = Number(dmyNumericMatch[1]);
      const month = Number(dmyNumericMatch[2]);
      const year = Number(dmyNumericMatch[3]);
      const valid = buildValidDateString(year, month, day);
      if (valid) return valid;
    }

    return null;
  };

  // First check if a date immediately follows an explicit renewal cue
  const cueMatch = text.match(renewalCueRegex);
  if (cueMatch && cueMatch.index !== undefined) {
    const afterCue = text.slice(cueMatch.index, cueMatch.index + 80);
    const renewalDate = extractCandidate(afterCue);
    if (renewalDate) {
      return { dateStr: renewalDate, isExplicitFutureRenewal: true };
    }
  }

  const anyDate = extractCandidate(text);
  if (anyDate) {
    return { dateStr: anyDate, isExplicitFutureRenewal: false };
  }

  return null;
}

/**
 * Parses pasted bank/UPI SMS or billing email text completely on-device
 * to pre-fill the Add Subscription form.
 */
export function parseReceiptText(
  rawText: string,
  referenceDate: string = getTodayCalendarDateString()
): ParsedReceiptResult {
  const text = rawText.trim();
  if (!text) {
    return {
      name: null,
      amount: null,
      category: null,
      billingCycle: null,
      billingInterval: null,
      billingUnit: null,
      nextRenewalDate: null,
      cancellationUrl: null,
      detectedPresetId: null,
      matchedFields: [],
      confidence: 'low',
    };
  }

  const preset = matchKnownServicePreset(text);
  const name = preset?.name ?? extractFallbackMerchantName(text);
  const amount = extractAmountFromText(text);
  const explicitCycle = extractBillingCycleFromText(text);

  const billingCycle: BillingCycle | null =
    explicitCycle?.billingCycle ?? preset?.billingCycle ?? null;
  const billingInterval: number | null =
    explicitCycle?.billingInterval ?? preset?.billingInterval ?? null;
  const billingUnit: BillingUnit | null =
    explicitCycle?.billingUnit ?? preset?.billingUnit ?? null;

  const category: SubscriptionCategory | null = preset?.category ?? null;
  const cancellationUrl: string | null = preset?.cancellationUrl ?? null;

  let nextRenewalDate: string | null = null;
  const dateInfo = extractDateFromText(text);
  if (dateInfo) {
    if (dateInfo.isExplicitFutureRenewal || dateInfo.dateStr > referenceDate) {
      nextRenewalDate = dateInfo.dateStr;
    } else if (parseCalendarDate(dateInfo.dateStr)) {
      // Debit date is today or in the past -> advance 1 cycle to suggest next renewal date
      const interval = billingInterval ?? 1;
      const unit: BillingUnit = billingUnit ?? 'month';
      let candidate = advanceRenewalCalendarDate(
        dateInfo.dateStr,
        interval,
        unit
      );
      let guard = 0;
      while (candidate < referenceDate && guard < 24) {
        candidate = advanceRenewalCalendarDate(candidate, interval, unit);
        guard += 1;
      }
      nextRenewalDate = candidate;
    }
  }

  const matchedFields: ParsedReceiptField[] = [];
  if (name) matchedFields.push('name');
  if (amount) matchedFields.push('amount');
  if (category) matchedFields.push('category');
  if (billingCycle) matchedFields.push('billingCycle');
  if (nextRenewalDate) matchedFields.push('nextRenewalDate');
  if (cancellationUrl) matchedFields.push('cancellationUrl');

  const confidence: 'high' | 'medium' | 'low' =
    name && amount
      ? 'high'
      : name || amount
      ? 'medium'
      : 'low';

  return {
    name,
    amount,
    category,
    billingCycle,
    billingInterval,
    billingUnit,
    nextRenewalDate,
    cancellationUrl,
    detectedPresetId: preset?.id ?? null,
    matchedFields,
    confidence,
  };
}
