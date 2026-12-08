import Image from "next/image";
import Link from "next/link";
import { productDateLabel } from "./lib/product-date-label";
import {
  getProductPath,
  getCheckoutPath,
  getWhatsAppHref,
  type ProductListing,
} from "./course-data";

export default function ProductCoverCard({
  course,
  priority = false,
}: {
  course: ProductListing;
  priority?: boolean;
}) {
  const poster = course.coverImage;
  const portrait = course.imageMode === "photo";
  const dateLabel = productDateLabel(course.statusLabel);
  const hasAction = Boolean(course.waitlistEnabled || course.checkoutEnabled || course.whatsappCta);
  const cardClass = `group relative block aspect-[3/5] overflow-hidden rounded-[32px] !text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cda45c] ${
    portrait && !poster ? "bg-[#6a6a70]" : "bg-[#3b0a15]"
  }`;

  return (
    <div className="relative">
      {course.whatsappOnly && course.checkoutEnabled !== true && !course.waitlistEnabled ? (
        <div aria-label={course.title} className={cardClass} role="group">
          <CardArtwork
            course={course}
            poster={poster}
            portrait={portrait}
            priority={priority}
            hasAction={hasAction}
            dateLabel={dateLabel}
          />
        </div>
      ) : (
        <Link
          aria-label={poster ? [dateLabel, course.title].filter(Boolean).join(". ") : undefined}
          className={cardClass}
          href={getProductPath(course)}
        >
          <CardArtwork
            course={course}
            poster={poster}
            portrait={portrait}
            priority={priority}
            hasAction={hasAction}
            dateLabel={dateLabel}
          />
        </Link>
      )}
      {course.waitlistEnabled ? (
        <Link
          className="absolute inset-x-4 bottom-4 z-[5] inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#cda45c] px-4 text-center text-[14px] font-semibold !text-[#2b160f] shadow-[0_8px_20px_rgba(0,0,0,0.28)] hover:bg-[#dab76e]"
          href={`${getProductPath(course)}/lista-de-espera`}
        >
          Entrar na lista de espera
        </Link>
      ) : course.checkoutEnabled ? (
        <Link
          className="absolute inset-x-4 bottom-4 z-[5] inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-[#cda45c] px-4 text-center text-[14px] font-semibold !text-[#2b160f] shadow-[0_8px_20px_rgba(0,0,0,0.28)] transition-colors hover:bg-[#dab76e] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          data-analytics-product={course.slug}
          href={getCheckoutPath(course)}
        >
          Pagar online
        </Link>
      ) : course.whatsappCta ? (
        <a
          className={`absolute inset-x-4 bottom-4 z-[5] inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-4 text-center text-[14px] font-semibold shadow-[0_8px_20px_rgba(0,0,0,0.28)] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            course.slug === "bussola-do-kitadi"
              ? "bg-[#cda45c] !text-[#2b160f] hover:bg-[#dab76e]"
              : "bg-[#25D366] !text-[#12321d] hover:bg-[#49df7d]"
          }`}
          data-analytics-product={course.slug}
          href={getWhatsAppHref(course)}
          rel="noopener noreferrer"
          target="_blank"
        >
          <WhatsAppIcon />
          {course.slug === "bussola-do-kitadi" ? "Fale connosco" : "Falar com o comercial"}
        </a>
      ) : null}
    </div>
  );
}

function CardArtwork({
  course,
  poster,
  portrait,
  priority,
  hasAction,
  dateLabel,
}: {
  course: ProductListing;
  poster?: string;
  portrait: boolean;
  priority: boolean;
  hasAction: boolean;
  dateLabel: string | null;
}) {
  return (
    <>
      {poster ? (
        <Image
          alt=""
          className="object-cover object-center"
          fill
          priority={priority}
          sizes="(min-width: 1024px) 360px, (min-width: 640px) 46vw, 86vw"
          src={poster}
        />
      ) : portrait ? (
        <Image
          alt=""
          className="object-cover object-[center_22%] grayscale contrast-[1.12]"
          fill
          priority={priority}
          sizes="(min-width: 1024px) 360px, (min-width: 640px) 46vw, 86vw"
          src="/neuza-pinto.jpg"
        />
      ) : (
        <div className={`absolute inset-x-4 top-6 ${hasAction ? "bottom-[50%]" : "bottom-[34%]"}`}>
          <Image
            alt={course.alt}
            className="object-contain object-center"
            fill
            priority={priority}
            sizes="(min-width: 1024px) 320px, 80vw"
            src={course.image}
          />
        </div>
      )}

      {poster ? null : (
        <div
          aria-hidden="true"
          className="absolute inset-0 z-[2] bg-[linear-gradient(to_top,rgba(18,18,20,0.78)_0%,rgba(18,18,20,0.22)_24%,transparent_46%)]"
        />
      )}

      {dateLabel ? (
        <p className="absolute left-[-48px] top-[30px] z-[4] w-[196px] -rotate-[40deg] bg-[#7c2434] py-1.5 text-center text-[9px] font-bold uppercase leading-none tracking-[0.06em] text-white shadow-[0_8px_16px_rgba(0,0,0,0.28)]">
          {dateLabel}
        </p>
      ) : null}

      {poster ? null : (
        <div className={`absolute inset-x-0 z-[3] px-5 text-white sm:px-6 ${hasAction ? "bottom-20" : "bottom-0 pb-5 sm:pb-6"}`}>
          <p className="text-[clamp(2.35rem,3.4vw,3.15rem)] font-bold leading-none tracking-[0.02em] text-white">
            {course.shortName}
          </p>
          <p className="mt-2 text-[12px] font-semibold uppercase leading-tight tracking-[0.14em] text-white sm:text-[13px]">
            {course.title}
          </p>
          <p className="mt-1.5 line-clamp-2 max-w-[15rem] text-[13px] italic leading-snug text-white/85">
            {course.tagline}
          </p>
          <span className="relative mt-4 block h-7 w-[92px]">
            <Image
              alt=""
              className="object-contain object-left"
              fill
              sizes="92px"
              src="/kitadi-logo.png"
            />
          </span>
        </div>
      )}
    </>
  );
}

function WhatsAppIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5 shrink-0"
      fill="none"
      viewBox="0 0 24 24"
    >
      <path
        d="M20 11.7a8.2 8.2 0 0 1-12.1 7.2L4 20l1.2-3.7A8.2 8.2 0 1 1 20 11.7Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
      />
      <path
        d="M9 8.5c.3-.4.6-.4.9-.1l1 1.4c.2.3.2.5 0 .8l-.5.6c.6 1.1 1.4 1.8 2.5 2.4l.6-.6c.2-.2.5-.2.8-.1l1.3.7c.4.2.5.5.3.9-.4.8-1 1.2-1.8 1.2-2.7-.2-5.8-3.1-6-5.6 0-.7.3-1.2.9-1.6Z"
        fill="currentColor"
      />
    </svg>
  );
}
