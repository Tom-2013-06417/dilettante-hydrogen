import type {MappedProductOptions} from '@shopify/hydrogen';
import {useState} from 'react';
import {useLocation, useRouteLoaderData} from 'react-router';
import type {
  ProductFragment,
  ProductVariantFragment,
} from 'storefrontapi.generated';
import wordmarkInkwell from '~/assets/design/wordmark-inkwell.png';
import {BlueprintRule} from '~/components/product/BlueprintRule';
import {ProductPurchaseButton} from '~/components/product/ProductPurchaseButton';
import {IntroFade} from '~/components/product/IntroFade';
import {IntroTitleSlide} from '~/components/product/IntroTitleSlide';
import {
  HERO_BAND_IMAGE_SIZES,
  ProductHeroPhoto,
  type ProductHeroPhotoImage,
} from '~/components/product/ProductHeroPhoto';
import {ProductPrice} from '~/components/product/ProductPrice';
import {PreorderCallout} from '~/components/shared';
import {ScentFormatLine} from '~/components/shared/ScentFormatLine';
import {isStackEnterState} from '~/lib/constants';
import {shopifyCdnUrl, CART_LINE_IMAGE_SIZE} from '~/lib/cartLineImage';
import {getPreorderBandMessage, parsePreorderEta} from '~/lib/preorder';
import {preordersEnabledFromRootData} from '~/lib/preordersEnabled';
import type {ScentProfile} from '~/lib/scentProfile';
import {formatVolumeSuffix} from '~/lib/scentVolume';
import type {SecondaryImage} from '~/lib/secondaryImageMetafield';
import type {loader as rootLoader} from '~/root';
import {ProductBottleBand} from './ProductBottleBand';
import {ProductTitle} from './ProductTitle';

type ProductHeroProps = {
  title: string;
  /** Optional parenthetical under the title (Forever only today). */
  titleSubtitle?: string;
  /** Hero band — custom.header_image when set, else variant/featured image. */
  image: ProductHeroPhotoImage | null | undefined;
  /** custom.secondary_image for the strip beside the short description. */
  secondaryImage?: SecondaryImage | null;
  price?: ProductVariantFragment['price'];
  compareAtPrice: ProductVariantFragment['compareAtPrice'];
  selectedVariant: ProductFragment['selectedOrFirstAvailableVariant'];
  productOptions?: MappedProductOptions[];
  scentProfile: ScentProfile;
  preorderEta?: ProductFragment['preorderEta'];
};

/** Prefer a multi-value option whose names look like volumes (e.g. "30 mL"). */
function findVolumeOption(
  productOptions: MappedProductOptions[] | undefined,
): MappedProductOptions | null {
  if (!productOptions?.length) return null;
  const multi = productOptions.filter(
    (option) => option.optionValues.length > 1,
  );
  if (!multi.length) return null;
  return (
    multi.find((option) =>
      option.optionValues.some((value) => formatVolumeSuffix(value.name)),
    ) ?? multi[0]
  );
}

export function ProductHero({
  title,
  titleSubtitle,
  image,
  secondaryImage = null,
  price,
  compareAtPrice,
  selectedVariant,
  productOptions,
  scentProfile,
  preorderEta,
}: ProductHeroProps) {
  const {state} = useLocation();
  const rootData = useRouteLoaderData<typeof rootLoader>('root');
  const preordersEnabled = preordersEnabledFromRootData(rootData);
  const preorderMessage = getPreorderBandMessage(
    selectedVariant ?? null,
    parsePreorderEta(preorderEta ?? null),
    preordersEnabled,
  );
  // Stack push already animates the page in — skip nested hero intros.
  const instantIntro = isStackEnterState(state);
  // Noise SVG enabled after title intro (keeps SSR/hydrate markup aligned).
  const [titleNoise, setTitleNoise] = useState(false);
  const volumeOption = findVolumeOption(productOptions);

  return (
    <div className="design-content-shell relative z-1 flex min-h-0 w-full flex-1 flex-col text-inkwell-700">
      {/*
        Desktop only: right edge of the hero image, from under the stack
        HeaderBar down to ProductBottleBand's bottom rule (above SCENT ANATOMY).
      */}
      <BlueprintRule
        orientation="v"
        className="pointer-events-none absolute inset-y-0 right-0 z-10 hidden text-inkwell-700/35 md:block"
      />

      {/* Warm the retina cart thumbnail for Purchase → drawer. Use prefetch
            (not preload): imagesrcset is preload-only, and an unused preload
            triggers Chrome's "preloaded but not used" warning. Prefer the
            variant/primary image — hero band may be custom.header_image. */}
      {selectedVariant?.image?.url ? (
        <link
          rel="prefetch"
          as="image"
          href={shopifyCdnUrl(selectedVariant.image.url, {
            width: CART_LINE_IMAGE_SIZE * 2,
            height: CART_LINE_IMAGE_SIZE * 2,
            crop: 'center',
          })}
        />
      ) : null}

      {/* Title leads; rest of the page fades in shortly after */}
      <div className="relative shrink-0">
        <IntroFade instant={instantIntro}>
          <BlueprintRule
            orientation="v"
            className="pointer-events-none absolute inset-y-0 left-4 z-20 text-inkwell-700/35 sm:left-8"
          />

          <div className="relative flex product-hero-title-band w-full overflow-hidden">
            <div className="w-4 shrink-0 sm:w-8" aria-hidden />
            <div
              className="relative flex shrink-0 items-center px-2 sm:px-4"
              aria-hidden
            >
              <img
                className="invisible h-6 w-auto sm:h-9"
                src={wordmarkInkwell}
                alt=""
              />
            </div>
            <div className="relative min-w-0 flex-1 overflow-hidden bg-vellum-100">
              {image ? (
                <ProductHeroPhoto
                  image={image}
                  alt={image.altText || title}
                  className="h-full w-full object-cover"
                  sizes={HERO_BAND_IMAGE_SIZES}
                  fetchPriority="high"
                />
              ) : (
                <div className="h-full w-full bg-inkwell-700/15" />
              )}
            </div>
          </div>
        </IntroFade>

        {/* Title slides in first (overlaid on hero band) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 product-hero-title-band">
          <IntroTitleSlide
            instant={instantIntro}
            className="absolute inset-y-0 left-5 flex items-center justify-start overflow-visible sm:left-9"
            onAnimationComplete={() => setTitleNoise(true)}
          >
            <div className="translate-y-[-0.35rem]">
              <ProductTitle
                number={scentProfile.number}
                title={title}
                subtitle={titleSubtitle}
                enableNoise={titleNoise}
              />
            </div>
          </IntroTitleSlide>
        </div>
      </div>

      <IntroFade instant={instantIntro}>
        <div className="relative flex min-h-20 w-full shrink-0 overflow-visible">
          {/* Starts at the left V rule (continued from the navbar), not the shell edge. */}
          <BlueprintRule
            orientation="h"
            className="absolute top-0 right-0 left-4 text-inkwell-700/35 sm:left-8"
          />
          <BlueprintRule
            orientation="h"
            className="absolute bottom-0 left-4 right-[40%] text-inkwell-700/35 sm:left-8"
          />

          <div className="relative flex w-[60%] flex-col items-start justify-center px-6 sm:px-10">
            <BlueprintRule
              orientation="v"
              className="absolute inset-y-0 right-0 text-inkwell-700/35"
            />
            <div className="product-hero-price font-['config-mono-vf'] text-[18px] tracking-[0.04em] text-inkwell-700 sm:text-[22px] [&_.product-price-on-sale_s]:text-inkwell-700/45">
              <ProductPrice price={price} compareAtPrice={compareAtPrice} />
            </div>
            <ScentFormatLine
              className="whitespace-nowrap font-['trust-3a'] text-[11px] leading-none tracking-[0.02em] text-inkwell-700/70 lg:text-[13px]"
              concentration={scentProfile.concentration}
              variantTitle={selectedVariant?.title}
              variantOption={volumeOption}
            />
          </div>

          <div className="relative flex w-[40%] flex-col items-center justify-center overflow-visible">
            <ProductPurchaseButton
              selectedVariant={selectedVariant}
              scentNumber={scentProfile.number}
              preorderEta={preorderEta}
            />
            {preorderMessage ? (
              <PreorderCallout content={preorderMessage} />
            ) : (
              <BlueprintRule
                orientation="h"
                className="absolute inset-x-0 bottom-0 text-inkwell-700/35"
              />
            )}
          </div>
        </div>
      </IntroFade>

      <IntroFade
        instant={instantIntro}
        className="flex min-h-0 flex-1 flex-col"
      >
        <ProductBottleBand
          title={title}
          image={secondaryImage}
          scentProfile={scentProfile}
        />
      </IntroFade>
    </div>
  );
}
