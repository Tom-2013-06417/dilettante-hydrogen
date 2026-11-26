/**
 * Product metafield custom.header_image — file_reference (image).
 *
 * Page hero band only. Featured / primary media stays free for Meta ads,
 * SEO, cart thumbnails, and collection cards.
 *
 * Admin: Settings → Custom data → Products → add `header_image`
 * (File → One file / Image). Store the current header art here before
 * swapping the product’s primary media to bottle shots.
 */

import {
  parseSecondaryImage,
  type SecondaryImage,
  type StorefrontSecondaryImageMetafield,
} from '~/lib/secondaryImageMetafield';

export type HeaderImage = SecondaryImage;

/** Storefront shape from aliased `headerImage: metafield(...)`. */
export type StorefrontHeaderImageMetafield = StorefrontSecondaryImageMetafield;

/** Map custom.header_image into a usable image, or null if unset. */
export function parseHeaderImage(
  metafield: StorefrontHeaderImageMetafield | undefined,
): HeaderImage | null {
  return parseSecondaryImage(metafield);
}
