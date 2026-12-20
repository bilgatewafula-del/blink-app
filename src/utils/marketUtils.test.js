import {
  validateListing, validateEvent, validateTicketType, ticketState, buildTicketItems, estimateTicketTotal, parseTicketCode,
  isReferralCode, referralLink, validateProgram, validateBrandCampaign, validateApplication, validateDeliverable, orderActions, priceLabel,
} from './marketUtils';

const NOW = new Date('2030-06-01T10:00:00Z');
const type = (o = {}) => ({ id: 't1', price: 500, quantity_total: 10, quantity_sold: 0, status: 'active', sales_start: null, sales_end: null, ...o });

describe('ticket availability', () => {
  test('states', () => {
    expect(ticketState(type(), NOW)).toBe('on_sale');
    expect(ticketState(type({ quantity_sold: 10 }), NOW)).toBe('sold_out');
    expect(ticketState(type({ status: 'paused' }), NOW)).toBe('paused');
    expect(ticketState(type({ sales_start: '2031-01-01T00:00:00Z' }), NOW)).toBe('not_started');
    expect(ticketState(type({ sales_end: '2030-01-01T00:00:00Z' }), NOW)).toBe('ended');
  });
  test('order items respect availability, sale window and the per-order cap', () => {
    const types = [type({ id: 'a', quantity_total: 3 }), type({ id: 'b' }), type({ id: 'c', status: 'paused' })];
    const { items, count } = buildTicketItems({ a: 5, b: 9, c: 2 }, types, NOW);
    expect(items).toEqual([{ ticket_type_id: 'a', quantity: 3 }, { ticket_type_id: 'b', quantity: 7 }]);
    expect(count).toBe(10);
  });
  test('ignores junk quantities', () => {
    expect(buildTicketItems({ t1: -4 }, [type()], NOW).items).toEqual([]);
    expect(buildTicketItems({ t1: 'x' }, [type()], NOW).items).toEqual([]);
    expect(buildTicketItems({ t1: 2.9 }, [type()], NOW).items).toEqual([{ ticket_type_id: 't1', quantity: 2 }]);
  });
  test('estimate is display-only arithmetic', () => expect(estimateTicketTotal({ a: 2, b: 1 }, [type({ id: 'a', price: 300 }), type({ id: 'b', price: 1000 })])).toBe(1600));
});

describe('ticket code parsing', () => {
  const ok = 'BLK1.123e4567-e89b-12d3-a456-426614174000.AbCdEfGhIjKlMnOp_-12';
  test('accepts the signed format only', () => {
    expect(parseTicketCode(ok)).toBe(ok);
    expect(parseTicketCode(` ${ok}\n`)).toBe(ok);
    for (const bad of ['', 'hello', 'BLK1.notauuid.AbCdEfGhIjKlMnOp', 'https://evil.com', 'BLK2.123e4567-e89b-12d3-a456-426614174000.AbCdEfGhIjKlMnOp12', 'BLK1.123e4567-e89b-12d3-a456-426614174000.short']) {
      expect(parseTicketCode(bad)).toBeNull();
    }
  });
});

describe('referrals', () => {
  test('codes and links', () => {
    expect(isReferralCode('Ab12Cd34')).toBe(true);
    for (const bad of ['', 'ab', 'has space', 'a'.repeat(30), '../etc', '<script>']) expect(isReferralCode(bad)).toBe(false);
    expect(referralLink('Ab12Cd34', 'https://x.app')).toBe('https://x.app/r/Ab12Cd34');
  });
  test('program validation', () => {
    const ok = { name: 'Spring promo', commission_type: 'percentage', commission_value: '10', attribution_days: '30' };
    expect(validateProgram(ok).ok).toBe(true);
    expect(validateProgram({ ...ok, commission_value: '75' }).errors.commission_value).toBeTruthy();
    expect(validateProgram({ ...ok, commission_type: 'fixed', commission_value: '10.5' }).errors.commission_value).toBeTruthy();
    expect(validateProgram({ ...ok, attribution_days: '400' }).errors.attribution_days).toBeTruthy();
    expect(validateProgram({ ...ok, name: 'ab' }).errors.name).toBeTruthy();
  });
});

describe('services', () => {
  const ok = { business_id: 'b', title: 'Logo design', description: 'I design clean, modern logos for small businesses.', category: 'Design & Creative', pricing_model: 'fixed', price: '3000', delivery_mode: 'remote' };
  test('validation', () => {
    expect(validateListing(ok).ok).toBe(true);
    expect(validateListing({ ...ok, pricing_model: 'quote', price: '' }).ok).toBe(true);
    expect(validateListing({ ...ok, price: '0' }).errors.price).toBeTruthy();
    expect(validateListing({ ...ok, price: '10.5' }).errors.price).toBeTruthy();
    expect(validateListing({ ...ok, description: 'short' }).errors.description).toBeTruthy();
  });
  test('price labels', () => {
    expect(priceLabel({ pricing_model: 'fixed', price: 3000, currency: 'KES' })).toBe('KES 3,000');
    expect(priceLabel({ pricing_model: 'starting_at', price: 500, currency: 'KES' })).toBe('From KES 500');
    expect(priceLabel({ pricing_model: 'quote', price: null })).toBe('Request a quote');
  });
  test('who can do what on an order', () => {
    const o = (status) => ({ status, buyer_user_id: 'b', seller_user_id: 's' });
    expect(orderActions(o('awaiting_payment'), 'b')).toEqual(['pay', 'cancel']);
    expect(orderActions(o('awaiting_payment'), 's')).toEqual([]);
    expect(orderActions(o('paid'), 's')).toEqual(['accept', 'dispute']);
    expect(orderActions(o('in_progress'), 'b')).toEqual(['complete', 'dispute']);
    expect(orderActions(o('in_progress'), 's')).toEqual(['deliver', 'dispute']);
    expect(orderActions(o('completed'), 'b')).toEqual([]);
    expect(orderActions(o('paid'), 'stranger')).toEqual([]);
  });
});

describe('events', () => {
  const ok = { title: 'Nairobi Tech Meetup', starts_at: '2030-07-01T10:00', ends_at: '2030-07-01T14:00', is_online: false, venue_name: 'iHub', city: 'Nairobi', country_code: 'KE' };
  test('validation', () => {
    expect(validateEvent(ok, NOW).ok).toBe(true);
    expect(validateEvent({ ...ok, ends_at: '2030-07-01T09:00' }, NOW).errors.ends_at).toBeTruthy();
    expect(validateEvent({ ...ok, starts_at: '2029-01-01T10:00', ends_at: '2029-01-01T12:00' }, NOW).errors.starts_at).toBeTruthy();
    expect(validateEvent({ ...ok, is_online: true, online_url: 'http://x.com' }, NOW).errors.online_url).toBeTruthy();
    expect(validateEvent({ ...ok, venue_name: '' }, NOW).errors.venue_name).toBeTruthy();
  });
  test('ticket types cannot drop below tickets already sold', () => {
    expect(validateTicketType({ name: 'VIP', price: '2000', quantity_total: '50' }).ok).toBe(true);
    expect(validateTicketType({ name: 'VIP', price: '0', quantity_total: '50' }).ok).toBe(true);
    expect(validateTicketType({ name: 'VIP', price: '2000', quantity_total: '5', quantity_sold: 8 }).errors.quantity_total).toBeTruthy();
    expect(validateTicketType({ name: 'V', price: '-1', quantity_total: '0' }).ok).toBe(false);
  });
});

describe('brand campaigns', () => {
  const ok = { business_id: 'b', title: 'Summer launch', brief: 'Create two short videos showing our new product range in use.', budget_total: '50000', deliverables: [{ title: 'Reel' }] };
  test('validation', () => {
    expect(validateBrandCampaign(ok, NOW).ok).toBe(true);
    expect(validateBrandCampaign({ ...ok, deliverables: [{ title: ' ' }] }, NOW).errors.deliverables).toBeTruthy();
    expect(validateBrandCampaign({ ...ok, budget_total: '500' }, NOW).errors.budget_total).toBeTruthy();
  });
  test('applications and deliverables', () => {
    expect(validateApplication({ pitch: 'I make short videos for Kenyan lifestyle brands.', proposed_fee: '8000' }).ok).toBe(true);
    expect(validateApplication({ pitch: 'hi' }).errors.pitch).toBeTruthy();
    expect(validateDeliverable({ title: 'Reel 1', content_url: 'https://tiktok.com/@a/video/1' }).ok).toBe(true);
    expect(validateDeliverable({ title: 'Reel 1', content_url: '/internal' }).errors.content_url).toBeTruthy();
    expect(validateDeliverable({ title: 'Reel 1', content_url: 'http://x.com' }).errors.content_url).toBeTruthy();
  });
});
