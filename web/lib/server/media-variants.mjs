import {createHash} from 'node:crypto';
import sharp from 'sharp';

export const mediaWidths = Object.freeze([480, 960, 1600]);
// Keep aligned with the visitor photo categories in lib/experience.ts, plus cover.
export const mediaRoles = Object.freeze(['cover', 'kitchen', 'surroundings', 'ingredients', 'cooking', 'dish']);

const sourceFormats = new Map([
  ['jpeg', {extension: 'jpg', contentType: 'image/jpeg'}],
  ['png', {extension: 'png', contentType: 'image/png'}],
  ['webp', {extension: 'webp', contentType: 'image/webp'}]
]);
const sharpOptions = {limitInputPixels: 32_000_000, failOn: 'warning'};
const maxSourceBytes = 16 * 1024 * 1024;
const contentHash = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * Prepares a photo in memory. The caller must keep the source in private storage,
 * and must not expose this server-only result (which includes object key material).
 */
export async function prepareMediaVariants(input, {id, role} = {}) {
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(id)) throw new TypeError('Invalid media identifier.');
  if (!mediaRoles.includes(role)) throw new TypeError('Unknown photo role.');
  if (!(input instanceof Uint8Array) || !input.byteLength || input.byteLength > maxSourceBytes) {
    throw new TypeError('Invalid photo size: expected 1 byte to 16 MiB.');
  }
  // Snapshot bytes so asynchronous processing and content addressing see the same source.
  const bytes = Buffer.from(input);
  try {
    const metadata = await sharp(bytes, sharpOptions).metadata();
    const format = sourceFormats.get(metadata.format);
    if (!format || !metadata.width || !metadata.height || metadata.pages > 1) throw new Error('Unsupported photo format.');
    const orientedWidth = metadata.orientation >= 5 && metadata.orientation <= 8 ? metadata.height : metadata.width;
    const widths = [...new Set(mediaWidths.map((target) => Math.min(target, orientedWidth)))];
    const variants = [];
    for (const width of widths) {
      // WebP output drops all metadata by default in Sharp. Rotate before resize so
      // photos still render correctly after the embedded orientation tag is removed.
      const {data, info} = await sharp(bytes, sharpOptions).autoOrient()
        .resize({width, withoutEnlargement: true})
        .webp({quality: 82}).toBuffer({resolveWithObject: true});
      variants.push({width: info.width, height: info.height, contentType: 'image/webp', body: data});
    }
    return {id, role, original: {...format, hash: contentHash(bytes)}, variants};
  } catch (error) {
    throw new Error('Unable to process photo. Expected a valid, single-frame JPEG, PNG or WebP within the pixel limit.', {cause: error});
  }
}

/**
 * Private originals/drafts and public derivatives use different namespaces. This
 * is only a plan: an adapter must enforce private buckets/permissions, and only
 * publish after checking the actual listing's status and operator authorization.
 */
export function buildMediaDeliveryPlan(media) {
  const {id, role, original, variants} = media;
  return {
    id,
    role,
    privateOriginalKey: `private/originals/${id}/${original.hash}.${original.extension}`,
    originalContentType: original.contentType,
    publications: variants.map(({width, height, contentType, body}) => {
      const file = `${id}/${contentHash(body)}-${width}.webp`;
      return {
        width, height, contentType,
        draftKey: `private/variants/${file}`,
        publishedKey: `published/variants/${file}`
      };
    })
  };
}
