"use client";
import { T } from "@/components/ui/T";

import { CartControl } from "@/components/cart/CartControl";
import { FavoriteButton } from "@/components/favorites/FavoriteButton";
import Image from "next/image";
import Link from "@/components/ui/LocaleLink";

import { productPath, type Product } from "@/domain/catalog";
import { availabilityNote, compatibilityNote } from "@/lib/product-notes";
import { usePrice } from "@/components/layout/LocaleProvider";
import { useLocale } from "@/components/ui/LocaleLink";

type ProductCardProps = {
  product: Product;
  discount?: boolean;
  className?: string;
  /** Доноры выбранной машины: по ним видно, снята ли деталь с такой же машины. */
  carDonorIds?: string[];
  /** П31: первые карточки сетки видны на первом экране — грузить сразу, без lazy. */
  priority?: boolean;
};

export function ProductCard({ carDonorIds, className = "", discount = false, priority = false, product }: ProductCardProps) {
  const price = usePrice();
  const lang = useLocale();
  product = { ...product, name: lang === "ro" ? product.nameRo || product.name : product.name };
  const compatibility = compatibilityNote(product, carDonorIds);
  const oldPrice = discount && product.priceMdl ? price(Math.round(product.priceMdl / 0.7)) : null;
  const isFixedPrice = product.priceMode === "fixed" && product.priceMdl;
  const images = product.images?.length ? product.images : [product.image];
  // П31: в списке — превью 400 px (product.image), а не оригинал до 2000 px: раньше 118 КБ на карточку.
  // Превью уже сжато при загрузке, поэтому отдаётся как есть, мимо оптимизатора: кэш не растёт на каждую ширину.
  const image = product.image.url ? product.image : images[0]!;
  const ownPhoto = image.url.startsWith("/uploads/");
  // Картинки не из загрузок (стартовые товары, «нет фото») идут через оптимизатор: на телефоне — копия 384 px,
  // как превью загруженных фото, а не 640 px (карточка там шириной около 175 px).

  return (
    <article className={`flex h-full min-w-0 flex-col rounded-ui bg-white p-3 transition-shadow hover:shadow-card-hover ${className}`}>
      <div className="relative aspect-square min-w-0">
        <Link aria-label={product.name} className="absolute inset-0" href={productPath(product)}>
          <Image alt={image.alt} className="object-contain" fill priority={priority} sizes={ownPhoto ? "(min-width: 1200px) 16.666vw, (min-width: 768px) 33.333vw, 50vw" : "(min-width: 1200px) 16.666vw, (min-width: 768px) 33.333vw, 128px"} src={image.url} unoptimized={ownPhoto} />
        </Link>
        <FavoriteButton className="absolute -right-2 -top-2 h-11 w-11" id={product.id} name={product.name} />
        {discount ? <span className="absolute bottom-0 left-0 rounded-badge bg-accent px-1.5 text-badge font-bold text-white">-9%</span> : null}
        {images.length > 1 ? <div aria-label={`Фотография 1 из ${images.length}`} className="absolute bottom-0 left-1/2 flex -translate-x-1/2 gap-1"><span className="h-1 w-1 rounded-full bg-accent" />{images.slice(1).map((entry) => <span className="h-1 w-1 rounded-full bg-line" key={entry.url} />)}</div> : null}
      </div>
      <p className={`mt-2 whitespace-nowrap text-price font-bold ${discount && isFixedPrice ? "text-accent" : "text-ink"}`}>{price(isFixedPrice ? product.priceMdl : null)}{oldPrice ? <span className="ml-2 text-meta font-normal text-ink-3 line-through">{oldPrice}</span> : null}</p>
      {lang === "ro" && <p className="text-meta text-ink-2">Suma exactă o confirmă operatorul</p>}
      {/* Бренд — производитель, донор — машина, с которой снята деталь. У разных экземпляров
          с одним номером детали донор и есть то, чем предложения отличаются друг от друга. */}
      {/* П25: вместо внутреннего артикула NAA-… — складской код, его покупатель называет по телефону. */}
      <p className="mt-1 break-words text-meta text-ink-2" data-card-sku>{[product.brand, product.stockCode ? `Код: ${product.stockCode}` : ""].filter(Boolean).join(" · ")}</p>
      {product.donor ? <p className="truncate text-meta text-ink-2"><T text="С машины:" />{product.donor}</p> : null}
      {compatibility ? <p className={`text-meta ${compatibility.startsWith("Снята") ? "text-success" : "text-ink-2"}`}><T text={compatibility} /></p> : null}
      <p className="mt-1 line-clamp-2 min-h-10 text-nav font-bold text-ink">{product.name}</p>
      {product.reviewCount>0&&<p className="text-meta text-ink-2 mt-2">★ {product.rating.toFixed(1)} · {product.reviewCount} отзывов</p>}
      <div className="mt-auto pt-2">
        <CartControl className="w-full" product={product} />
      </div>
      <p className="mt-2 text-center text-meta text-ink-2"><T text={availabilityNote(product)} /></p>
    </article>
  );
}
