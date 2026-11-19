import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractAmountFromText,
  parseReceiptText,
  POPULAR_SERVICE_PRESETS,
  SAMPLE_RECEIPT_SMS,
} from '../../services/receiptParser';
import { validateCreateSubscriptionInput } from '../../utils/validation';

describe('Offline Smart SMS/Email Receipt Parser & Service Presets', () => {
  const refDate = '2026-11-18';

  it('1. parses HDFC UPI AutoPay Netflix SMS and advances debit date to next monthly renewal', () => {
    const parsed = parseReceiptText(SAMPLE_RECEIPT_SMS, refDate);
    assert.equal(parsed.name, 'Netflix');
    assert.equal(parsed.amount, '649');
    assert.equal(parsed.category, 'entertainment');
    assert.equal(parsed.billingCycle, 'monthly');
    assert.equal(parsed.nextRenewalDate, '2026-12-18');
    assert.equal(parsed.cancellationUrl, 'https://www.netflix.com/youraccount');
    assert.equal(parsed.confidence, 'high');
  });

  it('2. parses comma-grouped INR amounts and yearly billing cycles (Amazon Prime)', () => {
    const sms =
      'ICICI Bank: Your card ending 9021 was charged ₹1,499.00 at AMAZON PRIME Annual Membership on 18/11/2026.';
    const parsed = parseReceiptText(sms, refDate);
    assert.equal(parsed.name, 'Amazon Prime');
    assert.equal(parsed.amount, '1499');
    assert.equal(parsed.category, 'shopping');
    assert.equal(parsed.billingCycle, 'yearly');
    assert.equal(parsed.nextRenewalDate, '2027-11-18');
    assert.equal(parsed.confidence, 'high');
  });

  it('3. preserves explicit future renewal date from billing emails without double-advancing', () => {
    const email =
      'Thank you for your Spotify Premium payment of Rs 119.50. Your subscription renews on Dec 25, 2026.';
    const parsed = parseReceiptText(email, refDate);
    assert.equal(parsed.name, 'Spotify');
    assert.equal(parsed.amount, '119.50');
    assert.equal(parsed.category, 'music');
    assert.equal(parsed.billingCycle, 'monthly');
    assert.equal(parsed.nextRenewalDate, '2026-12-25');
    assert.equal(parsed.confidence, 'high');
  });

  it('4. parses quarterly JioHotstar and ChatGPT Plus receipts accurately', () => {
    const hotstar = parseReceiptText(
      'SBI UPI Mandate: INR 299 debited towards JIOHOTSTAR Quarterly on 18-Nov-2026.',
      refDate
    );
    assert.equal(hotstar.name, 'JioHotstar');
    assert.equal(hotstar.amount, '299');
    assert.equal(hotstar.billingCycle, 'quarterly');
    assert.equal(hotstar.nextRenewalDate, '2027-02-18');

    const chatgpt = parseReceiptText(
      'Axis Bank Alert: Rs.1,999.00 spent on Credit Card at OPENAI *CHATGPT on 18-11-2026.',
      refDate
    );
    assert.equal(chatgpt.name, 'ChatGPT Plus');
    assert.equal(chatgpt.amount, '1999');
    assert.equal(chatgpt.category, 'productivity');
    assert.equal(chatgpt.billingCycle, 'monthly');
  });

  it('5. extracts unknown merchant names via fallback bank SMS patterns', () => {
    const parsed = parseReceiptText(
      'Kotak Bank: Rs. 850.00 debited towards FIGMA.COM on 18/11/2026.',
      refDate
    );
    assert.equal(parsed.name, 'Figma.com');
    assert.equal(parsed.amount, '850');
    assert.equal(parsed.nextRenewalDate, '2026-12-18');
    assert.equal(parsed.confidence, 'high');
  });

  it('6. handles empty and unrelated non-receipt text gracefully', () => {
    assert.equal(extractAmountFromText('Hello world!'), null);
    const empty = parseReceiptText('   ', refDate);
    assert.equal(empty.confidence, 'low');
    assert.equal(empty.matchedFields.length, 0);

    const noise = parseReceiptText('Hey, are we meeting for lunch?', refDate);
    assert.equal(noise.confidence, 'low');
    assert.equal(noise.amount, null);
  });

  it('7. every preset in POPULAR_SERVICE_PRESETS passes strict SQLite create validation', () => {
    assert.ok(POPULAR_SERVICE_PRESETS.length >= 10);
    for (const preset of POPULAR_SERVICE_PRESETS) {
      const validated = validateCreateSubscriptionInput({
        name: preset.name,
        amount: preset.amount,
        category: preset.category,
        billingInterval: preset.billingInterval,
        billingUnit: preset.billingUnit,
        nextRenewalDate: '2026-12-18',
        cancellationUrl: preset.cancellationUrl,
      });
      assert.equal(validated.name, preset.name);
      assert.ok(validated.amount_minor > 0);
    }
  });
});
