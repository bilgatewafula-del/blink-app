import {
  slugify, SLUG_RE, safeDestination, normalizePhone, sanitizeSearch, validateCampaign, validateBusiness,
  formatMoney, statusMeta, settingValue, withSuffix, isEmail,
} from './commerceUtils';

describe('slugs match the database CHECK', () => {
  test('generated slugs are valid', () => {
    for (const n of ['Mama Njeri’s Kitchen', 'ÉCOLE Tech', '  --  ', 'A', 'Duka la Pesa 24/7!!']) {
      const s = slugify(n);
      const slug = s.length >= 3 ? s : withSuffix(s);
      expect(slug).toMatch(SLUG_RE);
    }
  });
});

describe('safeDestination', () => {
  test('allows https and in-app paths only', () => {
    expect(safeDestination('https://example.com/a?b=1').type).toBe('external');
    expect(safeDestination('/directory/foo').type).toBe('internal');
    for (const bad of ['http://example.com', 'javascript:alert(1)', 'data:text/html,x', '//evil.com', 'ftp://x.com', 'not a url', '']) {
      expect(safeDestination(bad)).toBeNull();
    }
  });
});

describe('inputs', () => {
  test('phones', () => {
    expect(normalizePhone('+254 712 345 678')).toBe('+254712345678');
    expect(normalizePhone('0712345678')).toBe('0712345678');
    expect(normalizePhone('123')).toBeNull();
    expect(normalizePhone('1'.repeat(20))).toBeNull();
  });
  test('emails', () => { expect(isEmail('a@b.co')).toBe(true); expect(isEmail('a@b')).toBe(false); expect(isEmail('a b@c.com')).toBe(false); });
  test('search text cannot break a PostgREST filter', () => {
    expect(sanitizeSearch('a,b)or(c.eq.1%_*')).not.toMatch(/[,()%_*]/);
    expect(sanitizeSearch('x'.repeat(200)).length).toBe(60);
  });
});

describe('campaign validation', () => {
  const ok = { business_id: 'b', title: 'Launch sale', total_budget: '5000', daily_budget: '500', destination_url: 'https://shop.co.ke', placement: 'feed', objective: 'traffic', starts_at: '2030-01-01T08:00', ends_at: '2030-02-01T08:00' };
  test('valid campaign passes', () => expect(validateCampaign(ok, new Date('2029-01-01')).ok).toBe(true));
  test('rejects bad budgets, links and dates', () => {
    expect(validateCampaign({ ...ok, total_budget: '50' }).errors.total_budget).toBeTruthy();
    expect(validateCampaign({ ...ok, total_budget: '1000.5' }).errors.total_budget).toBeTruthy();
    expect(validateCampaign({ ...ok, daily_budget: '6000' }).errors.daily_budget).toBeTruthy();
    expect(validateCampaign({ ...ok, destination_url: 'http://x.com' }).errors.destination_url).toBeTruthy();
    expect(validateCampaign({ ...ok, ends_at: '2029-12-01T08:00' }, new Date('2029-01-01')).errors.ends_at).toBeTruthy();
    expect(validateCampaign({ ...ok, placement: 'popup' }).errors.placement).toBeTruthy();
    expect(validateCampaign({ ...ok, title: 'ab' }).errors.title).toBeTruthy();
  });
});

describe('business validation', () => {
  const ok = { business_name: 'Duka', category: 'Retail & Shops', country_code: 'KE' };
  test('minimal valid', () => expect(validateBusiness(ok).ok).toBe(true));
  test('rejects bad fields', () => {
    const r = validateBusiness({ ...ok, public_email: 'x', website_url: 'http://x.com', country_code: 'Kenya', public_phone: '12' });
    expect(Object.keys(r.errors).sort()).toEqual(['country_code', 'public_email', 'public_phone', 'website_url']);
  });
});

describe('display helpers', () => {
  test('money and status', () => {
    expect(formatMoney(1250)).toBe('KES 1,250');
    expect(formatMoney(10.5)).toBe('KES 10.50');
    expect(formatMoney(null)).toBe('—');
    expect(statusMeta('pending_review')).toEqual({ label: 'In review', tone: 'amber' });
    expect(statusMeta('weird_new_state').label).toBe('Weird new state');
  });
  test('settings read object or scalar values with defaults', () => {
    expect(settingValue([], 'ads.cpm_kes')).toBe(150);
    expect(settingValue([{ setting_key: 'ads.cpm_kes', setting_value: { value: 200 } }], 'ads.cpm_kes')).toBe(200);
    expect(settingValue([{ setting_key: 'ads.cpm_kes', setting_value: 300 }], 'ads.cpm_kes')).toBe(300);
  });
});
