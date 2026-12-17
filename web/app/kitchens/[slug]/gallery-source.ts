import { photo } from '../../../lib/visitor';

// Only same-origin media routes and credited visitor assets are rendered here.
export function gallerySrc(source: string) {
  return /^\/api\/media\/[A-Za-z0-9_-]+$/.test(source) ? source : photo(source);
}
