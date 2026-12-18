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

export function toMiniTrip(row: Record<string, any>) {
  const active = row.status === 'pending' || row.status === 'confirmed';
  return {
    id: row.id,
    status: row.status,
    mode: row.mode,
    party: row.party,
    priceFen: row.price_fen,
    kitchen: {title: row.title, slug: row.slug},
    slot: {date: row.date, minute: row.start_minute},
    reviewed: !!row.reviewed,
    canCancel: active,
    canReview: row.status === 'completed' && !row.reviewed,
  };
}