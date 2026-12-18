import type {Kitchen} from './visitor.ts';
import {rating} from './visitor.ts';

// Explicit allow-list for mini program responses. Never spread a database row into these objects.
const mediaUrl = (path: string, origin: string) => /^https?:\/\//.test(path) ? path : origin + path;

export function toMiniKitchen(item: Kitchen, origin: string, detail = false) {
  const photos = (item.photos ?? []).map(path => mediaUrl(path, origin));
  const categoryPhotos: Record<string, string> = {};
  for (const [kind, path] of Object.entries(item.categoryPhotos ?? {})) {
    if (typeof path === 'string') categoryPhotos[kind] = mediaUrl(path, origin);
  }
  const summary = {
    id: item.id,
    slug: item.slug ?? item.id,
    title: item.title,
    area: item.area,
    province: item.province,
    activity: item.activity,
    intro: item.intro,
    priceFen: Math.round(item.price * 100),
    unit: item.unit,
    capacity: item.capacity ?? null,
    modes: item.modes,
    photos,
    categoryPhotos,
    geo: item.geo ? {crs: item.geo.crs, lng: item.geo.lng, lat: item.geo.lat} : null,
    rating: {count: item.count ?? 0, score: rating(item).score},
    updatedAt: item.updatedAt ?? null,
  };
  if (!detail) return summary;
  return {
    ...summary,
    reviews: (item.reviews ?? []).slice(0, 30).map(review => ({
      id: review.id ?? null,
      name: review.name,
      score: review.score,
      note: review.note,
      reply: review.reply ?? null,
    })),
  };
}

const isoTime = (value: unknown): string | null => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

export function toMiniTrip(row: Record<string, any>) {
  const active = row.status === 'pending' || row.status === 'confirmed';
  const paymentStatus = typeof row.payment_status === 'string' ? row.payment_status : 'none';
  return {
    id: row.id,
    status: row.status,
    mode: row.mode,
    party: row.party,
    priceFen: row.price_fen,
    depositFen: Number(row.deposit_amount_fen || 0),
    paidFen: Number(row.paid_amount_fen || 0),
    paymentStatus,
    payDeadline: isoTime(row.pay_deadline),
    kitchen: {title: row.title, slug: row.slug},
    slot: {date: row.date, minute: row.start_minute},
    reviewed: !!row.reviewed,
    canCancel: active,
    canPay: active && paymentStatus === 'due',
    canReview: row.status === 'completed' && !row.reviewed,
  };
}

export function toMiniHostTrip(row: Record<string, any>) {
  const trip = toMiniTrip(row);
  const actions: string[] = [];
  if (row.status === 'pending') actions.push('confirmed', 'rejected');
  if (row.status === 'confirmed') actions.push('completed', 'cancelled');
  return {
    ...trip,
    guestName: typeof row.guest_name === 'string' ? row.guest_name : '微信游客',
    actions,
  };
}