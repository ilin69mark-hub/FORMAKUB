import type { Metadata } from "next";
import { Hero } from "@/components/site/Hero";
import { ValueMarquee } from "@/components/site/ValueMarquee";
import { CategoryGrid } from "@/components/site/CategoryGrid";
import { MiniConfigurator } from "@/components/site/MiniConfigurator";
import { Process } from "@/components/site/Process";
import { ProjectsShowcase } from "@/components/site/ProjectsShowcase";
import { Advantages } from "@/components/site/Advantages";
import { ReviewsSection } from "@/components/site/ReviewsSection";
import { PromotionsSection } from "@/components/site/PromotionsSection";
import { PaymentDelivery } from "@/components/site/PaymentDelivery";
import { Faq } from "@/components/site/Faq";
import { FinalCta } from "@/components/site/FinalCta";
import { FAQ_ITEMS } from "@/content/faq";
import { SITE } from "@/content/site";
import { getSitePromotions } from "@/lib/site/promotions";

// D-5: промоакции читаются из опубликованной PricingVersion при рендере;
// ISR-обновление, чтобы публикация/снятие промо в Admin отражалось на сайте
// без пересборки (см. src/lib/site/promotions.ts).
export const revalidate = 300;

export const metadata: Metadata = {
  title: "Кухни и корпусная мебель на заказ по индивидуальным размерам",
  description:
    "Соберите кухню или шкаф в 2D-конфигураторе FORMAKUB: размеры, фасады, наполнение и предварительная стоимость. Заявка без онлайн-оплаты.",
  alternates: { canonical: "/" },
};

const faqSchema = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "@id": `${SITE.url}/#faq`,
  mainEntity: FAQ_ITEMS.map((item) => ({
    "@type": "Question",
    name: item.q,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.a,
    },
  })),
};

export default async function HomePage() {
  // D-5: единственный источник показываемых промо — опубликованная
  // PricingVersion; нет опубликованной версии → секция не рендерится.
  const promos = await getSitePromotions();
  return (
    <>
      <Hero />
      <ValueMarquee />
      <CategoryGrid />
      <MiniConfigurator />
      <Process />
      <ProjectsShowcase />
      <Advantages />
      <ReviewsSection />
      <PromotionsSection promos={promos} />
      <PaymentDelivery />
      <Faq />
      <FinalCta />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
    </>
  );
}
