import {useLoaderData} from 'react-router';
import type {Route} from './+types/products.$handle';
import {
  getSelectedProductOptions,
  Analytics,
  getProductOptions,
  getSeoMeta,
} from '@shopify/hydrogen';
import {HERO_STRIP_IMAGE_SRCSET} from '~/components/product/ProductHeroPhoto';
import {ProductPage} from '~/components/product/sections';
import {shopifyCdnUrl} from '~/lib/cartLineImage';
import {pageTitle} from '~/lib/constants';
import {
  useSeedVariantSearchParams,
  useVariantFromSearchParams,
} from '~/lib/productVariantParams';
import {redirectIfHandleIsLocalized} from '~/lib/redirect';
import {parseSecondaryImage} from '~/lib/secondaryImageMetafield';
import {
  seoDescription,
  seoFromMatches,
  seoMediaFromImage,
  twitterImageMeta,
} from '~/lib/seo';

export const meta: Route.MetaFunction = ({data, matches}) => {
  const image = data?.product?.selectedOrFirstAvailableVariant?.image;
  const tags: Route.MetaDescriptors = [
    ...(getSeoMeta(...seoFromMatches(matches)) ?? []),
    ...twitterImageMeta(image?.url),
  ];

  // Same strategy as the hero band (`eager` + `fetchpriority=high`). The strip
  // sits later in the HTML, so preload it in `<head>` at high too — `links()`
  // has no loader data in RR7. href matches Hydrogen `<Image>` `src`.
  const secondaryUrl = parseSecondaryImage(data?.product?.secondaryImage)?.url;
  if (secondaryUrl) {
    tags.push({
      tagName: 'link',
      rel: 'preload',
      as: 'image',
      href: shopifyCdnUrl(secondaryUrl, {
        width: HERO_STRIP_IMAGE_SRCSET.placeholderWidth,
      }),
      fetchpriority: 'high',
    });
  }

  return tags;
};

/**
 * Same-path search updates are variant switches — skip the product loader.
 * Selection is resolved client-side from adjacent / option variants.
 */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  formMethod,
  defaultShouldRevalidate,
}: Route.ShouldRevalidateArgs) {
  if (formMethod && formMethod !== 'GET') return true;
  if (currentUrl.pathname === nextUrl.pathname) return false;
  return defaultShouldRevalidate;
}

export async function loader(args: Route.LoaderArgs) {
  // Start fetching non-critical data without blocking time to first byte
  const deferredData = loadDeferredData(args);

  // Await the critical data required to render initial state of the page
  const criticalData = await loadCriticalData(args);

  return {...deferredData, ...criticalData};
}

/**
 * Load data necessary for rendering content above the fold. This is the critical data
 * needed to render the page. If it's unavailable, the whole page should 400 or 500 error.
 */
async function loadCriticalData({context, params, request}: Route.LoaderArgs) {
  const {handle} = params;
  const {storefront} = context;

  if (!handle) {
    throw new Error('Expected product handle to be defined');
  }

  const [{product}] = await Promise.all([
    storefront.query(PRODUCT_QUERY, {
      // Variant stock flags (currentlyNotInStock / availableForSale) drive the
      // Pre-order CTA and ETA, so this payload must not be long-cached.
      cache: storefront.CacheShort(),
      variables: {handle, selectedOptions: getSelectedProductOptions(request)},
    }),
    // Add other queries here, so that they are loaded in parallel
  ]);

  if (!product?.id) {
    throw new Response(null, {status: 404});
  }

  // The API handle might be localized, so redirect to the localized handle
  redirectIfHandleIsLocalized(request, {handle, data: product});

  const image = product.selectedOrFirstAvailableVariant?.image;
  const origin = new URL(request.url).origin;

  return {
    product,
    seo: {
      title: pageTitle(product.seo?.title || product.title),
      description: seoDescription(
        product.seo?.description || product.description,
      ),
      url: `${origin}/products/${product.handle}`,
      media: seoMediaFromImage(
        image
          ? {
              url: image.url,
              width: image.width,
              height: image.height,
              altText: image.altText || product.title,
            }
          : null,
      ),
    },
  };
}

/**
 * Load data for rendering content below the fold. This data is deferred and will be
 * fetched after the initial page load. If it's unavailable, the page should still 200.
 * Make sure to not throw any errors here, as it will cause the page to 500.
 */
function loadDeferredData({context, params}: Route.LoaderArgs) {
  // Put any API calls that is not critical to be available on first page render
  // For example: product reviews, product recommendations, social feeds.

  return {};
}

export default function Product() {
  const {product} = useLoaderData<typeof loader>();

  const selectedVariant = useVariantFromSearchParams(
    product,
    product.selectedOrFirstAvailableVariant,
  );
  useSeedVariantSearchParams(selectedVariant?.selectedOptions);

  const productOptions = getProductOptions({
    ...product,
    selectedOrFirstAvailableVariant: selectedVariant,
  });

  return (
    <>
      <ProductPage
        product={product}
        selectedVariant={selectedVariant}
        productOptions={productOptions}
      />
      <Analytics.ProductView
        data={{
          products: [
            {
              id: product.id,
              title: product.title,
              price: selectedVariant?.price.amount || '0',
              vendor: product.vendor,
              variantId: selectedVariant?.id || '',
              variantTitle: selectedVariant?.title || '',
              quantity: 1,
            },
          ],
        }}
      />
    </>
  );
}

const PRODUCT_VARIANT_FRAGMENT = `#graphql
  fragment ProductVariant on ProductVariant {
    availableForSale
    currentlyNotInStock
    compareAtPrice {
      amount
      currencyCode
    }
    id
    image {
      __typename
      id
      url
      altText
      width
      height
    }
    price {
      amount
      currencyCode
    }
    product {
      title
      handle
      # Needed on optimistic cart lines so "No." is present before the cart query returns.
      scentNumber: metafield(namespace: "custom", key: "scent_number") {
        value
      }
      preorderEta: metafield(namespace: "custom", key: "preorder_eta") {
        value
      }
    }
    selectedOptions {
      name
      value
    }
    sku
    title
    unitPrice {
      amount
      currencyCode
    }
  }
` as const;

const TAXONOMY_METAOBJECT_FRAGMENT = `#graphql
  fragment TaxonomyMetaobject on Metaobject {
    handle
    type
    fields {
      key
      value
    }
  }
` as const;

const PRODUCT_FRAGMENT = `#graphql
  fragment Product on Product {
    id
    title
    vendor
    handle
    descriptionHtml
    description
    encodedVariantExistence
    encodedVariantAvailability
    options {
      name
      optionValues {
        name
        firstSelectableVariant {
          ...ProductVariant
        }
        swatch {
          color
          image {
            previewImage {
              url
            }
          }
        }
      }
    }
    selectedOrFirstAvailableVariant(selectedOptions: $selectedOptions, ignoreUnknownOptions: true, caseInsensitiveMatch: true) {
      ...ProductVariant
    }
    adjacentVariants (selectedOptions: $selectedOptions) {
      ...ProductVariant
    }
    seo {
      description
      title
    }
    scentNumber: metafield(namespace: "custom", key: "scent_number") {
      type
      value
    }
    concentration: metafield(namespace: "custom", key: "concentration") {
      type
      value
    }
    scentTagline: metafield(namespace: "custom", key: "scent_tagline") {
      type
      value
    }
    scentShortDescription: metafield(namespace: "custom", key: "scent_short_description") {
      type
      value
    }
    heroNotes: metafield(namespace: "custom", key: "hero_notes") {
      type
      value
    }
    topNotes: metafield(namespace: "custom", key: "top_notes") {
      type
      value
    }
    heartNotes: metafield(namespace: "custom", key: "heart_notes") {
      type
      value
    }
    baseNotes: metafield(namespace: "custom", key: "base_notes") {
      type
      value
    }
    ingredientList: metafield(namespace: "custom", key: "ingredient_list") {
      type
      value
    }
    olfactoryFamily: metafield(namespace: "custom", key: "olfactory_family") {
      type
      value
    }
    occasion: metafield(namespace: "shopify", key: "occasion") {
      type
      value
      references(first: 10) {
        nodes {
          ... on Metaobject {
            ...TaxonomyMetaobject
          }
        }
      }
    }
    season: metafield(namespace: "shopify", key: "season") {
      type
      value
      references(first: 10) {
        nodes {
          ... on Metaobject {
            ...TaxonomyMetaobject
          }
        }
      }
    }
    vhsImages: metafield(namespace: "custom", key: "vhs_images") {
      type
      references(first: 12) {
        nodes {
          ... on MediaImage {
            id
            image {
              url
              altText
              width
              height
            }
          }
        }
      }
    }
    secondaryImage: metafield(namespace: "custom", key: "secondary_image") {
      type
      reference {
        ... on MediaImage {
          id
          image {
            url
            altText
            width
            height
          }
        }
      }
    }
    headerImage: metafield(namespace: "custom", key: "header_image") {
      type
      reference {
        ... on MediaImage {
          id
          image {
            url
            altText
            width
            height
          }
        }
      }
    }
    preorderEta: metafield(namespace: "custom", key: "preorder_eta") {
      type
      value
    }
  }
  ${TAXONOMY_METAOBJECT_FRAGMENT}
  ${PRODUCT_VARIANT_FRAGMENT}
` as const;

const PRODUCT_QUERY = `#graphql
  query Product(
    $country: CountryCode
    $handle: String!
    $language: LanguageCode
    $selectedOptions: [SelectedOptionInput!]!
  ) @inContext(country: $country, language: $language) {
    product(handle: $handle) {
      ...Product
    }
  }
  ${PRODUCT_FRAGMENT}
` as const;
