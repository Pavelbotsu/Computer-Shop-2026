import Image from "next/image";
import Link from "next/link";
import { formatPrice } from "@/lib/format";
import { productImageAlt } from "@/lib/products/images";
import { PRODUCT_TYPE_LABELS, type Product } from "@/lib/products/types";
import AddToCartButton from "@/components/cart/AddToCartButton";
import DescriptionToggle from "./DescriptionToggle";
import styles from "./products.module.css";

// Server Component: rendered to HTML on the server, ships no JavaScript of its own.
export default function ProductCard({ product }: { product: Product }) {
  const inStock = product.amount > 0;
  const category = PRODUCT_TYPE_LABELS[product.type];
  const headingId = `product-${product.id}`;

  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <Image
        src={product.image}
        alt={productImageAlt(product)}
        width={96}
        height={96}
        className={styles.image}
      />
      <div className={styles.body}>
        <h2 id={headingId} className={styles.name}>
          <Link href={`/product-list/${product.id}`}>{product.name}</Link>
        </h2>
        <dl className={styles.meta}>
          <div>
            <dt>Kategoria</dt>
            <dd>{category}</dd>
          </div>
          <div>
            <dt>Cena</dt>
            <dd className={styles.price}>{formatPrice(product.price)}</dd>
          </div>
          <div>
            <dt>Dostępność</dt>
            <dd className={inStock ? styles.inStock : styles.outOfStock}>
              {inStock ? `dostępny (${product.amount} szt.)` : "niedostępny"}
            </dd>
          </div>
        </dl>
        <DescriptionToggle description={product.description} />
        <AddToCartButton productId={product.id} available={inStock} returnTo={`/product-list/${product.id}`} />
      </div>
    </article>
  );
}
